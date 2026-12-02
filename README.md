# Querio

Querio is a SQL interview and online-assessment practice platform. The initial application uses a Next.js frontend and a Go API. SQL practice will run in the user's browser against the bundled SQLite dataset; the API is for application features such as accounts, published problem content, and optional progress sync.

## Repository layout

```text
frontend/   Next.js app (TypeScript, App Router)
backend/    Go API service
datasets/   Imported practice data and reference question bank
docs/       Requirements, high-level design, and low-level design
```

## Prerequisites

- Node.js 20.9 or newer and npm
- Go 1.23 or newer

## Run locally

In one terminal:

```powershell
cd frontend
npm install
npm run dev
```

In another terminal, create a MongoDB Atlas cluster (or run MongoDB locally), then set the backend environment. Keep the connection URI in the ignored `backend/.env` file or shell environment; never commit it.

```powershell
cd backend
$env:MONGODB_URI = "mongodb+srv://<username>:<url-encoded-password>@<cluster-host>/?retryWrites=true&w=majority"
$env:MONGODB_DATABASE = "querio"
$env:API_ALLOWED_ORIGIN = "http://localhost:3000"
$env:SESSION_COOKIE_SECURE = "false"
go run ./cmd/api
```

On startup the API connects to MongoDB and creates required indexes for unique emails, unique problem/topic slugs, and automatic expired-session cleanup. It does not import existing MySQL records. The frontend is available at `http://localhost:3000`. API liveness and database readiness are available at `http://localhost:8080/healthz` and `http://localhost:8080/readyz`. Set `API_ADDR` to customize the listen address. `backend/.env.example` documents the supported configuration; it is a template and is not loaded automatically.

The initial account API provides `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, and `GET /api/v1/users/me`. Sessions use HttpOnly cookies and Argon2id password hashes. The API stores account/session data only; local practice progress is not uploaded.

To create the first administrator, set `MONGODB_URI`, `MONGODB_DATABASE`, `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_DISPLAY_NAME`, and `ADMIN_BOOTSTRAP_PASSWORD` in your local shell, then run `cd backend; go run ./cmd/bootstrap-admin`. The command creates a new admin account and refuses to modify an existing email. Clear the `ADMIN_BOOTSTRAP_*` values after it succeeds. Admin handlers should be wrapped with `authHandler.RequireRole("admin", handler)`; authorization is checked against the server-side session on each request.

The frontend reads `NEXT_PUBLIC_API_BASE_URL` to find the account API and defaults to `http://localhost:8080`. Copy `frontend/.env.example` to `frontend/.env.local` when using a different API address. Registration and sign-in create a browser session cookie; signing out revokes it. Account UI is available at `/register` and `/login`.

Optional product analytics uses PostHog when configured. Analytics starts by default without a prompt, and the app does not currently expose a user-facing opt-out control. Configure the public frontend project token and private API reporting credentials as described in [docs/analytics-setup.md](docs/analytics-setup.md). Administrators can open `/admin/analytics` after signing in.

Starting the frontend in development or building it prepares the versioned dataset, question bank, source license, and manifest under `frontend/public/datasets/`, and the pinned sql.js WebAssembly engine and license under `frontend/public/wasm/`. These public assets are generated from the canonical dataset files and installed package.

## Current state

The browser practice flow, topic question browser, local progress dashboard, admin analytics overview, and Go account/session API are available for local development. Admin content tools and opt-in cloud progress sync remain follow-up work. See [docs/project-plan.md](docs/project-plan.md) for the delivery plan.
