# RecallX

**Personal Knowledge and Intelligent Learning Workspace**

RecallX transforms educational PDFs into structured, source-grounded learning materials where AI explanations and learner-authored notes live side by side across the full learning lifecycle:

**Upload → Understand → Organize → Learn → Record → Track → Revise → Retain**

---

## Project Status

- **Phase 1 — Foundation & Core Application:** Complete (pending final verification updates)
- **Phase 2 — Document Management & AI Understanding:** Planned
- **Phase 3 — Learning Workspace & AI Tutor:** Planned
- **Phase 4 — Revision, Knowledge Retention & Export:** Planned
- **Phase 5 — Integration, Security, Testing & Deployment:** Planned

See [docs/DEVELOPMENT_PROGRESS.md](docs/DEVELOPMENT_PROGRESS.md) for the live tracker.

## Architecture Overview

RecallX is structured as an npm-workspaces modular monolith:

- `apps/web` — React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query
- `apps/api` — Node.js, Express 5, TypeScript, Prisma ORM, PostgreSQL, Redis/BullMQ
- `packages/shared` — Shared Zod validation schemas and API DTOs
- `infra/` — Docker Compose (PostgreSQL 16, Redis 7, SeaweedFS S3-compatible storage) and production API Dockerfile
- `docs/` — Architecture, API, Database, Environment, and Progress documentation

## Local Development

### Prerequisites
- Node.js `>= 22`
- Docker Desktop (running)

### Setup
1. Copy environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
2. Start local infrastructure (PostgreSQL, Redis, S3-compatible SeaweedFS):
   ```powershell
   npm run infra:up
   ```
3. Install dependencies and build shared package:
   ```powershell
   npm install
   npm run build --workspace=@recallx/shared
   ```
4. Generate Prisma client, apply migrations, and optionally seed a demo account:
   ```powershell
   npm run db:generate
   npm run db:migrate
   npm run db:seed
   ```
   Optional demo account created by `seed.ts`: `demo@recallx.local` / `RecallX2026!`
5. Start both API (`http://localhost:4000`) and Web (`http://localhost:5173`):
   ```powershell
   npm run dev
   ```

### Tests & Verification
```powershell
npm run typecheck
npm run test
npm run build
```

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Database Schema](docs/DATABASE.md)
- [Environment Configuration](docs/ENVIRONMENT.md)
- [Development Progress](docs/DEVELOPMENT_PROGRESS.md)
