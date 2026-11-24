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

In another terminal:

```powershell
cd backend
go run ./cmd/api
```

The frontend is available at `http://localhost:3000`. The API health endpoint is `http://localhost:8080/healthz`. Set the `API_ADDR` environment variable before starting the API to customize its listening address; `backend/.env.example` documents the default.

Starting the frontend in development or building it prepares the versioned dataset, question bank, source license, and manifest under `frontend/public/datasets/`, and the pinned sql.js WebAssembly engine and license under `frontend/public/wasm/`. These public assets are generated from the canonical dataset files and installed package.

## Current state

The apps are scaffolds for local development. The database browser, question catalogue, browser SQL execution, authentication, and persistence are planned follow-up tasks. See [docs/project-plan.md](docs/project-plan.md) for the delivery plan.
