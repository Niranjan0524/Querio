# SQL Practice Platform — Requirements

**Status:** Draft for architecture review  
**Release focus:** Initial platform for roughly 10–50 early users

## 1. Product goal

Provide a focused platform for people preparing for technical interviews and online assessments that include SQL. Users browse original practice problems, write queries, run them immediately, and track their learning. The first release uses one curated relational dataset and a browser-based SQLite engine.

## 2. Scope and assumptions

- The initial audience is candidates preparing for technical interviews and OAs where SQL is tested.
- The first release targets a small early cohort (approximately 10–50 users); it is not a scale target or concurrency guarantee.
- We will curate approximately 60–100 original problems, tagged by topic and difficulty.
- An imported reference set of 156 SQL Practice Lab questions is available in `datasets/sql-practice-lab/reference-questions.json`. Treat it as source material for review; validate compatibility with the augmented dataset and browser SQLite engine before publication. It has topic labels but no difficulty labels.
- The first imported candidate is the SQL Practice Lab sample data at source revision `304c63a372bba32cf10de63c43771263443a3773`, extracted to a SQLite file. Its source repository provides an MIT license; preserve the license with the imported artifact.
- The imported file has 15 tables in two logical table groups (banking/finance and employee/orders). Confirm which group(s) form the product's first coherent practice dataset before authoring the question bank.
- SQL runs in the user's browser. No SQL query is sent to a server for execution.
- MongoDB Atlas is the application database for account, admin, problem metadata, and explicitly synced progress data. It is not the query execution engine.
- The browser is the default store for editor state and practice progress. Syncing progress to the account database is opt-in.
- Company-tagged problems and a second practice dataset are future scope.

## 3. Functional requirements

### Accounts and access

- **FR-01 — Registration and login:** A user can create an account, sign in, sign out, and view basic account details.
- **FR-02 — Roles:** The system distinguishes regular users from administrators. Admin routes and actions require the admin role.
- **FR-03 — Guest practice:** Browsing and local SQL practice do not require an account.

### Problem discovery and content

- **FR-04 — Problem catalogue:** A user can browse published platform-authored problems.
- **FR-05 — Filters:** A user can filter by topic and difficulty and open a problem detail page.
- **FR-06 — Problem content:** A problem includes a title, prompt, difficulty, topic tags, dataset/schema context, optional hints, expected output guidance, and an explanation/solution.
- **FR-07 — Admin authoring:** An administrator can create, edit, publish, unpublish, and delete or archive problems and manage topic tags.
- **FR-08 — Dataset management:** Admins can associate problems with the active dataset version. The first release uses one dataset; support for a second is later scope.
- **FR-09 — Company tags:** Not required for the first release. The content model should leave room for future company tags without exposing them in initial user flows.

### Browser practice

- **FR-10 — SQL editor:** The user can enter and edit SQL in an in-browser editor.
- **FR-11 — Run query:** The user can run a query against the problem's dataset in a browser worker and see tabular results, errors, and a useful execution-limit message.
- **FR-12 — Check answer:** The user can compare their result to the problem's expected result and receive a correct/not-yet result.
- **FR-13 — Hints and solution:** The user can reveal available hints and the reference solution.
- **FR-14 — Fresh state:** A run must not leave mutations that affect the next run or another question. The execution database is reset or recreated from the versioned baseline as needed.
- **FR-15 — Supported dialect disclosure:** The UI identifies the engine as SQLite-based SQL practice. Questions use only syntax and behavior supported by the shipped engine and question set.

### Progress and dashboard

- **FR-16 — Local-first progress:** Without an explicit sync choice, attempted/solved state and editor drafts remain in browser storage and are not sent to the API.
- **FR-17 — Optional persistence:** A signed-in user can explicitly enable progress sync. The API then stores per-problem status, attempt count, and activity timestamps for that account.
- **FR-18 — Opt-out:** A user can turn off progress sync. Proposed behavior: stop future sync and offer a clear action to delete already-synced progress; local browser state remains available.
- **FR-19 — Dashboard:** The dashboard shows solved/attempted totals, topic/difficulty breakdowns, and recent activity from local progress or synced progress, depending on the user's choice.
- **FR-20 — Query privacy:** SQL text, query outputs, and detailed run logs are not synced by default. They remain local unless a separate, explicit product decision adds that storage.

## 4. Non-functional requirements

- **NFR-01 — Small-scale operation:** The initial design should be understandable and deployable for a 10–50-user early cohort without queues, Redis, Kubernetes, or distributed workers.
- **NFR-02 — Responsive practice:** Query execution must not freeze the page UI. Run the SQLite engine in a Web Worker and terminate/recreate the worker when a configured time budget is exceeded.
- **NFR-03 — Bounded output:** Cap displayed rows and result size; show truncation clearly.
- **NFR-04 — Privacy by default:** Do not transmit query text, results, or progress until the user has enabled progress sync. Account data needed for authentication is stored independently of this preference.
- **NFR-05 — Browser compatibility:** Support current evergreen desktop browsers; degrade with a clear message if WebAssembly or required browser storage is unavailable.
- **NFR-06 — Content correctness:** Every published question and reference answer must run against the exact versioned SQLite dataset and engine build selected for release.
- **NFR-07 — Maintainability:** Keep UI, browser SQL engine, problem content, API, and persistence concerns in separate modules even though the backend is a modular monolith.
- **NFR-08 — Security:** Hash passwords with Argon2id; use secure HttpOnly session cookies, CSRF defenses for cookie-authenticated writes, role checks, validation, and secret management. Never expose admin credentials or session secrets in client assets.
- **NFR-09 — Data rights:** Record dataset source, license, attribution obligations, version, and transformation notes before publishing the dataset or derived problem content.
- **NFR-10 — Accessibility:** Keyboard operation, visible focus, readable result tables, and editor controls must be usable without a mouse.

## 5. Out of scope for first release

- Server-side SQL execution, hidden test cases, or authoritative grading.
- Company-specific tagging and company problem collections.
- A second SQL dataset or a second database dialect.
- Contests, leaderboards, social features, and multi-user groups.
- Queue-based asynchronous workers, Redis, Kubernetes, multi-region deployment, and autoscaling.
- Persisting every query draft, result set, or execution log in the account database.

## 6. Acceptance outline

The first release is ready for a small cohort when a guest can browse and practice; an account holder can authenticate; an admin can manage published content; problems run and grade in the browser against the selected dataset; progress stays local unless sync is enabled; and synced progress appears only for the owning account. The engine/dataset compatibility and license review must be complete before public launch.

## 7. Decisions still to confirm

- Whether to use the complete imported dataset or one logical table group for the first product release.
- Exact browser packaging and delivery format for the imported SQLite file.
- Which topics and difficulty distribution make up the first 60–100 problems.
- Whether opting out after syncing should immediately delete cloud progress (recommended) or only stop future sync.
- Hosting provider and whether the first public deployment is a demo or a production-intended service.
- Exact supported browser list and target query-time/result-size limits.
