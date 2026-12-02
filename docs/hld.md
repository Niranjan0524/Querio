# SQL Practice Platform — High-Level Design

**Status:** Draft for architecture review  
**Scope:** First release for approximately 10–50 early users

## 1. Purpose

This document describes the main components, boundaries, and data flow for the initial SQL interview/OA practice platform. Queries execute locally in a browser-based SQLite engine. The backend supports accounts, admin content, and optional progress sync; it does not execute user SQL.

## 2. Architecture decisions

| Concern | First-release decision |
| --- | --- |
| Web UI | Next.js + TypeScript |
| SQL editor | Monaco Editor, subject to bundle-size and usability review |
| Browser query engine | sql.js (SQLite compiled to WebAssembly) in a Web Worker |
| API | Go REST API, modular monolith |
| Application database | MongoDB Atlas for accounts, sessions, problem metadata, topics, and opt-in progress |
| Practice data | One versioned SQLite dataset asset loaded by the browser |
| Query execution | Browser only; no execution database service |
| Progress | Browser storage by default; account database only after explicit opt-in |
| Deployment | Not selected yet; frontend/API/database hosting remains a deployment decision |

The product must call this **SQLite-based SQL practice**. A compatibility shim can provide selected conveniences, but must not be presented as a full MySQL engine.

The imported [`SQL Practice Lab artifacts`](../datasets/sql-practice-lab/README.md) include a SQLite sample database and a separate reference file with 156 source questions, extracted from revision `304c63a372bba32cf10de63c43771263443a3773`. It contains 15 tables across two logical domains in one SQLite file. Review question compatibility and select the initial domain scope before publishing imported questions or writing the original question bank.

## 3. System context and components

```mermaid
flowchart LR
    U[User]
    A[Admin]
    subgraph Browser[User browser]
        UI[Next.js UI]
        ED[SQL editor]
        W[SQL Web Worker]
        WASM[sql.js / SQLite WASM]
        AS[(IndexedDB / localStorage)]
        DB[(Versioned SQLite dataset in memory)]
        UI --> ED
        ED --> W
        W --> WASM
        WASM --> DB
        UI <--> AS
    end
    subgraph Server[Application services]
        API[Go REST API]
        APPDB[(MongoDB Atlas application database)]
        API --> APPDB
    end
    AS -->|Only when user enables sync| API
    UI -->|Auth, problem catalogue, admin API| API
    U --> UI
    A --> UI
```

### Browser responsibilities

- Render catalogue, problem statement, editor, results, hints, and dashboard.
- Download public problem content and the selected versioned SQLite dataset.
- Run the candidate query and reference query locally in an isolated worker.
- Keep drafts and progress in browser storage by default.
- Send only the selected progress fields to the API after a signed-in user enables sync.

### API and application database responsibilities

- Register/authenticate users and maintain secure sessions.
- Enforce user/admin authorization.
- Serve published problem metadata and dataset version references.
- Provide admin CRUD for questions, tags, and publication state.
- Store user progress only when the user has opted into cloud sync.
- Never accept user SQL for execution and never connect to the browser practice dataset as a query service.

## 4. Main data flows

### Practice and answer checking

```mermaid
sequenceDiagram
    actor User
    participant UI as Browser UI
    participant Worker as SQL Web Worker
    participant Engine as SQLite WASM
    participant Base as Versioned dataset asset
    User->>UI: Open a problem
    UI->>Worker: Initialize engine for dataset version
    Worker->>Base: Load SQLite dataset bytes
    Base-->>Worker: Dataset snapshot
    Worker->>Engine: Create in-memory database
    User->>UI: Run or check SQL
    UI->>Worker: Candidate SQL + problem evaluation policy
    Worker->>Engine: Execute candidate query
    Engine-->>Worker: Rows / error / duration
    Worker->>Engine: Execute reference query on clean baseline
    Engine-->>Worker: Expected rows
    Worker-->>UI: Result + local correctness verdict
    UI-->>User: Display results and feedback
```

### Progress persistence

```mermaid
sequenceDiagram
    actor User
    participant UI as Browser UI
    participant Local as Browser storage
    participant API as Go API
    participant DB as MongoDB Atlas application DB
    UI->>Local: Save editor draft and progress locally
    alt User has explicitly enabled progress sync
        UI->>API: Send progress summary (not SQL text/results)
        API->>API: Authenticate owner and validate allowed fields
        API->>DB: Upsert user/problem progress
        DB-->>API: Saved
        API-->>UI: Sync status
    else Sync is off
        Note over UI,DB: No progress write is sent to the server
    end
```

## 5. Trust boundaries and important limitations

- The browser is an untrusted client. Problem prompts, datasets, reference queries, and any expected outputs sent to it can be inspected. Do not store secrets or hidden test cases in the client bundle/API response.
- Local correctness is useful for learning feedback, but is not authoritative proof. A user can alter client code or local progress. Synced progress is a personal dashboard record, not a tamper-proof assessment credential.
- SQL execution is isolated from application data because it occurs only in the browser's local SQLite instance. A Web Worker time budget and output caps protect responsiveness, not answer secrecy.
- Browser data is device-specific and can be cleared. Cloud sync is optional and requires an authenticated account.
- One dataset and one engine are in scope. Company tags and another dataset can be added later through versioned content records.

## 6. Deployment view

The logical system can be deployed as:

```mermaid
flowchart TB
    CDN[Static frontend hosting / CDN]
    APIHOST[Go API service]
    MONGO[MongoDB Atlas application database]
    BROWSER[User browser: WASM engine + local dataset]
    CDN --> BROWSER
    BROWSER -->|HTTPS REST| APIHOST
    APIHOST -->|TLS MongoDB connection| MONGO
```

The exact hosting provider is intentionally undecided. GitHub Pages can host a static proof of concept, but the complete application also needs the Go API and MongoDB for auth/admin/cloud sync. Hosting decisions should preserve HTTPS, secret isolation, MongoDB backups, and a secure API-to-database path.

## 7. Future evolution

1. Add company tags and a second dataset as content/schema changes.
2. Add another browser engine or a server-side engine only if product requirements demand exact server-engine behavior or hidden tests.
3. Move to paid/managed infrastructure based on availability or measured resource needs.
4. Add queues or distributed workers only if execution moves server-side and observed load justifies them.
