# SQL Practice Platform — Low-Level Design

**Status:** Draft for implementation planning  
**Parent design:** [High-Level Design](hld.md) and [Requirements](requirements.md)

## 1. Repository and module layout

```text
frontend/
  app/                         Next.js routes and layouts
  components/                  Shared UI and editor/results components
  features/
    auth/                       Sign-in and account settings
    problems/                   Catalogue, filters, problem detail
    practice/                   Editor, worker client, result evaluator
    progress/                   Local progress and optional sync
    admin/                      Protected authoring UI
  workers/sql.worker.ts         sql.js lifecycle and query execution
  lib/api.ts                    Typed REST client
  lib/local-store.ts            IndexedDB adapter
  public/wasm/                  Pinned sql.js WebAssembly asset
  public/datasets/v1/           Versioned SQLite dataset file

backend/
  cmd/api/main.go
  internal/
    auth/                       Registration, sessions, password hashing
    user/                       Account and preferences
    problem/                    Catalogue and admin content services
    topic/                      Topic tag management
    progress/                   Opt-in sync and dashboard queries
    middleware/                 Session, role, CSRF, request limits
    database/                   MongoDB client, collections, and index setup
  config/
```

This is a target layout, not a requirement to create all folders before the first feature. Keep the Go backend as one deployable service with internal module boundaries.

## 2. Browser practice design

### Dataset and engine initialization

1. The frontend obtains a published problem payload containing a dataset version.
2. It downloads the matching `.sqlite` dataset asset (or a generated static asset) over HTTPS.
3. It starts a dedicated Web Worker and transfers the dataset bytes to it.
4. The worker initializes the pinned sql.js build and creates an in-memory SQLite database from the bytes.
5. The worker reports ready state; the UI enables Run/Check.
6. If the worker crashes, times out, or is reset, recreate it from the same immutable dataset version.

Host a pinned sql.js build and its WASM file with the frontend rather than depending on a third-party CDN at runtime. `sql.js` runs SQLite in browser memory; changes do not persist unless the app explicitly exports or saves them. For this platform, treat the dataset as immutable baseline data and store user state separately. [sql.js API](https://sql.js.org/documentation/index.html)

### Query execution and evaluation

- The UI sends `{problemId, sql, mode}` to the worker; the worker never sends SQL to the Go API.
- Run against a fresh database instance/snapshot so user work cannot mutate the baseline for another attempt.
- For Check, run candidate SQL and the question's reference query on separate fresh copies of the same dataset version.
- Return rows, column metadata, elapsed time, and structured error text. Cap result rows and serialized response size.
- Use a per-run time budget. On timeout, terminate the worker and recreate it from the dataset asset; never block the main UI thread.
- Evaluation policy is part of problem content: expected columns/column order, whether row order matters, duplicate-row behavior, NULL handling, and numeric tolerance.
- Normalize values without dropping duplicate rows. Ignore row order only for problems that explicitly allow unordered results.
- Display the product dialect as SQLite. Any MySQL-like helpers must have an explicit, versioned allowlist and tests against every question that uses them.
- The reference query/answer is client-visible. Hiding the solution behind a button is a UI affordance, not a security boundary.

### Browser storage and optional sync

Use IndexedDB for the structured, larger local state; localStorage may hold small preferences only.

Suggested local records:

```text
local_settings: { progressSyncEnabled, datasetVersion }
local_problem_state: { problemId, status, attempts, solvedAt, lastActivityAt }
local_drafts: { problemId, sql, updatedAt }
local_sync_queue: { eventId, problemId, status, attempts, occurredAt }
```

Progress state and drafts are written locally first. With sync disabled, no progress payload is sent. When the user enables sync while signed in, send only the agreed progress fields; do not include SQL drafts or result rows. Use authenticated ownership on the server, idempotent upserts, and retryable sync events. Proposed opt-out behavior: stop sync and delete the account's synced progress on explicit confirmation while retaining local browser records.

## 3. Backend API design

All endpoints use HTTPS, JSON, version prefix `/api/v1`, secure session cookies, and consistent error responses.

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Create account |
| `POST` | `/auth/login` | Public | Start session |
| `POST` | `/auth/logout` | Signed in | End current session |
| `GET` | `/users/me` | Signed in | Read account and sync preference |
| `GET` | `/problems` | Public | List published problems; filter by topic/difficulty |
| `GET` | `/problems/{slug}` | Public | Read public problem and dataset version |
| `GET` | `/topics` | Public | List published topic tags |
| `GET` | `/api/v1/topics` | Public | Implemented: list topics that have published problems |
| `GET` | `/api/v1/problems` | Public | Implemented: list published problems; accepts `topic`, `difficulty`, and `limit` filters |
| `GET` | `/api/v1/problems/{slug}` | Public | Implemented: retrieve a published problem with hints, reference answer, evaluation policy, and dataset version |
| `GET` | `/admin/problems` | Admin | List draft, published, and archived problems |
| `GET` | `/admin/problems/{id}` | Admin | Read any problem, including drafts |
| `PUT` | `/users/me/progress-sync` | Signed in | Enable/disable sync preference |
| `POST` | `/users/me/progress:sync` | Signed in + sync enabled | Idempotently sync per-problem progress |
| `GET` | `/users/me/progress` | Signed in + sync enabled | Read synced progress for dashboard |
| `DELETE` | `/users/me/progress` | Signed in | Delete synced progress |
| `POST` | `/admin/problems` | Admin | Create problem |
| `PATCH` | `/admin/problems/{id}` | Admin | Update problem |
| `DELETE` | `/admin/problems/{id}` | Admin | Archive problem (soft delete) |
| `POST` | `/admin/problems/{id}/publish` | Admin | Publish validated content |
| `POST` | `/admin/problems/{id}/unpublish` | Admin | Unpublish content |
| `POST` | `/admin/topics` | Admin | Create/manage topic tags |
| `PATCH` | `/admin/topics/{id}` | Admin | Rename or update a topic tag |

There is deliberately no query-execution endpoint and no endpoint that accepts arbitrary SQL.

MongoDB collections store dataset versions, topics, and problems. Problem documents embed their topic slugs and dataset publication state so public reads can filter published content without relational joins. The API creates unique indexes for identity/content slugs and a TTL index for expired sessions at startup. Public read handlers only return published problems whose dataset version is also published. Reference SQL is included in a published problem response because the client-side practice checker requires it; this is an educational check and is inspectable by users. Admin write endpoints are added in a subsequent content-management step.

## 4. Application data model

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : has
    USERS ||--o{ PROBLEMS : authors
    USERS ||--o{ USER_PROBLEM_PROGRESS : syncs
    PROBLEMS ||--o{ USER_PROBLEM_PROGRESS : tracks
    PROBLEMS }o--o{ TOPICS : tagged_with
    DATASET_VERSIONS ||--o{ PROBLEMS : used_by

    USERS {
        bigint id PK
        varchar email UK
        varchar display_name
        varchar password_hash
        varchar role
        boolean progress_sync_enabled
        timestamp created_at
    }
    SESSIONS {
        bigint id PK
        bigint user_id FK
        varchar token_hash UK
        timestamp expires_at
        timestamp created_at
    }
    DATASET_VERSIONS {
        bigint id PK
        varchar version UK
        varchar asset_path
        varchar source_name
        varchar license_id
        varchar checksum
        varchar status
    }
    PROBLEMS {
        bigint id PK
        varchar slug UK
        varchar title
        text statement_md
        varchar difficulty
        bigint dataset_version_id FK
        json hints
        text reference_sql
        json evaluation_policy
        text explanation_md
        varchar status
        bigint created_by FK
        timestamp updated_at
    }
    TOPICS {
        bigint id PK
        varchar slug UK
        varchar name
    }
    PROBLEM_TOPICS {
        bigint problem_id PK, FK
        bigint topic_id PK, FK
    }
    USER_PROBLEM_PROGRESS {
        bigint user_id PK, FK
        bigint problem_id PK, FK
        varchar status
        int attempts_count
        timestamp solved_at
        timestamp last_activity_at
    }
```

`USER_PROBLEM_PROGRESS` is created/updated only for users who enabled sync. Do not store query drafts or output rows in this table. Use `reference_sql` and evaluation policy in the public problem payload only because browser-side grading requires them; their presence is not secret.

## 5. Content publishing and dataset versioning

- The imported source artifacts are `datasets/sql-practice-lab/practice.sqlite` and `datasets/sql-practice-lab/reference-questions.json`; provenance and the MIT license are documented beside them. The reference file contains 156 source questions with prompts, hints, reference SQL, topic labels, and checking flags, but no difficulty labels. Treat both as source material until the product selects the initial group(s) and validates each question against the modified dataset and shipped SQLite engine. The original curated 60–100 question bank remains a separate content deliverable.
- Store dataset licensing/source metadata and an immutable version/checksum in `DATASET_VERSIONS`.
- Build the SQLite dataset artifact from the selected source data and publish it as a versioned static asset.
- A problem references one dataset version. Never silently replace the file behind an existing version; publish a new version and update problems deliberately.
- Admin preview must run the prompt/reference query against the selected dataset before publication.
- Do not publish a problem if the engine cannot execute its reference query or the expected result policy is missing.
- Seed the initial admin through a one-time setup command or environment-configured bootstrap. Do not ship a default admin password.

## 6. Authentication, authorization, and privacy

- Passwords: Argon2id hashes only.
- Session: opaque random token, store only a hash server-side; cookie flags `HttpOnly`, `Secure`, and `SameSite=Lax` or stricter.
- Writes using cookies: CSRF protection and origin checks.
- Admin actions: enforce role on the backend for every admin API, not only by hiding UI routes.
- Progress sync: explicit user setting, disabled by default; verify the setting for each write and bind all rows to the authenticated user ID.
- Data minimization: no SQL text/results uploaded by default; provide a delete-synced-progress path.

## 7. Error handling and observability

- Browser errors use stable categories: syntax error, unsupported feature, time limit, output limit, dataset load failure, and internal worker error.
- API errors return a request ID and safe user-facing message; never return stack traces or secrets.
- Log API request metadata and errors, but avoid logging password/session values or query contents.
- Product analytics is enabled by default when configured. Transmit only the documented allowlisted event metadata (question IDs, topic labels, outcomes, and timing); never send SQL text or query results. Keep the analytics disclosure aligned with the deployed privacy notice.

## 8. Implementation order

1. Confirm dataset source/license, supported SQLite version, and first problem taxonomy.
2. Build a browser-only vertical slice: dataset asset, worker, editor, result table, and one checked problem.
3. Add reusable evaluation policy and expand/validate the original question bank.
4. Add Go API, MongoDB persistence, auth, and admin content management.
5. Add browser-local progress and dashboard.
6. Add opt-in progress sync and account dashboard.
7. Choose hosting, configure secrets/backups/HTTPS, and prepare a small-cohort release.
