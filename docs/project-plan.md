# SQL Practice Platform — Project Plan

**Status:** Architecture and requirements draft  
**Product focus:** SQL interview and online-assessment preparation for technical roles  
**Initial cohort:** Approximately 10–50 early users

## Product direction

Build an approachable platform where candidates browse topic- and difficulty-tagged SQL problems, write queries, run them quickly, and see whether their results match. The first version uses one licensed practice dataset, a curated original bank of approximately 60–100 problems, and SQLite running in the browser through WebAssembly.

The app database supports account/authentication, admin-managed content, and progress only when the user chooses cloud persistence. Without that choice, progress and drafts stay in browser storage. User SQL is not submitted to the API for execution. An imported reference bank of 156 questions from SQL Practice Lab is available for review; the initial 60–100 question bank is still intended to be curated for this platform.

## Current technology direction

| Area | Direction |
| --- | --- |
| Frontend | Next.js + TypeScript |
| UI | Tailwind CSS + shadcn/ui |
| SQL editor | Monaco Editor (confirm bundle cost and accessibility during UI work) |
| Browser query engine | sql.js: SQLite compiled to WebAssembly, run inside a Web Worker |
| Backend | Go REST API, modular monolith |
| Application database | MongoDB Atlas for users, sessions, problem content/topics, dataset metadata, and opted-in progress |
| Execution database | None in the first release; a versioned SQLite database asset is loaded in the browser |
| Authentication | Server-side sessions, secure HttpOnly cookies, Argon2id password hashes |
| Deployment | Provider not selected; Vercel/Render/Oracle options remain under discussion |

The practice experience must be described as SQLite-based SQL practice. Compatibility helpers may be added for a narrow, tested feature set, but the app must not claim full MySQL compatibility.

## First-release scope

### Included

- Registration, login/logout, account settings, and regular/admin roles.
- Public problem catalogue with topic and difficulty filters.
- Admin CRUD and publish/unpublish controls for problems and topic tags.
- SQL Practice Lab's sample data extracted into `datasets/sql-practice-lab/practice.sqlite`; source license and revision recorded. Select the table group(s) for the product's first dataset version.
- SQL Practice Lab's 156 source questions imported into `datasets/sql-practice-lab/reference-questions.json` for review and curation. Validate each question against the modified dataset and shipped SQLite engine before publication; the source provides no difficulty labels.
- Original prompts, hints, reference answers, and explanations for approximately 60–100 problems.
- In-browser query editor, execution, results, error feedback, and answer checking.
- Browser-local progress and editor drafts by default.
- Optional account-based progress sync, enabled only by explicit user choice.
- Dashboard based on local or opted-in synced progress.

### Later

- Company tags and curated company-specific collections.
- A second dataset and support for multiple practice dataset versions.
- Server-side execution/hidden tests if authoritative assessment or answer secrecy becomes a product requirement.
- Infrastructure scaling driven by measured use.

### Excluded from initial build

- A separate SQL execution server, execution worker pool, or message queue.
- Redis, Kubernetes, load balancers, and microservices.
- Persisting SQL query text and result rows to the account database by default.
- Contests, leaderboards, and social features.

## Delivery roadmap

| Phase | Work | Deliverable |
| --- | --- | --- |
| 0. Decisions | Confirm audience/topic mix, initial table group(s), dialect boundary, deployment, and progress opt-out semantics | Reviewed requirements and architecture |
| 1. Browser slice | Load versioned SQLite asset in a Web Worker; run and display one sample problem | Working local practice loop |
| 2. Content foundation | Define problem/evaluation format, data dictionary, topic taxonomy, and question-writing standards | Reusable content format and validated starter set |
| 3. App foundation | Go API, MongoDB collections and indexes, session auth, role middleware, configuration | Account and API foundation |
| 4. Problem/admin flows | Catalogue filters, problem detail, admin authoring/publishing | Manageable published problem bank |
| 5. Progress | Local dashboard and explicit opt-in cloud progress sync | User progress with privacy choice |
| 6. Release preparation | Hosting, HTTPS, backups, content/license review, limits, and operational notes | Small-cohort release |

## Key product and engineering constraints

- Answers and practice data delivered to a browser are inspectable. Client-side checking is educational feedback, not tamper-proof grading.
- Every question must run against the exact SQLite engine/dataset version shipped to users.
- Query execution belongs in a Web Worker with a time budget and row/result limits so one query cannot freeze the interface.
- The app database must never be exposed to user SQL.
- Auth/account records are stored to support accounts. Practice progress, query drafts, and results are local by default; only explicitly selected progress fields are synced.
- A 10–50-user cohort is a sizing goal, not a concurrency promise. Revisit hosting and resource limits based on measured usage.

## Open decisions

1. Decide whether to use both logical table groups in the imported SQL Practice Lab database or start with one group; check the asset size against the chosen browser delivery path.
2. What topic/difficulty distribution should the starter 60–100 questions use?
3. Should disabling cloud sync delete existing synced progress immediately? The current proposal says yes after confirmation.
4. Is the first hosted version a public demo or a production-intended launch, and which provider fits that goal?
5. Which SQLite version/features are supported, and what query timeout/result caps are acceptable?

## Related documents

- [Requirements analysis](requirements.md)
- [High-level design](hld.md)
- [Low-level design](lld.md)
