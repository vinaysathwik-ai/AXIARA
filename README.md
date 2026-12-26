# AXIARA

**Personal Knowledge and Intelligent Learning Workspace**

AXIARA transforms educational PDFs into structured, source-grounded learning materials where AI explanations and learner-authored notes stay cleanly separated across the full learning lifecycle:

**Upload → Understand → Organize → Learn → Record → Track → Revise → Retain**

---

## Project Status

All **5 implementation phases** are complete:

- **Phase 1 — Foundation & Core Application:** Monorepo, Docker stack, 15-model Prisma schema, `argon2id` + PostgreSQL session auth, Light/Dark/System themes, Dashboard, Settings
- **Phase 2 — Document Management & AI Understanding:** Private S3-compatible PDF upload, BullMQ worker, **Sarvam Document AI** (`/doc-ai/v1/job/parse`), **Sarvam 105B** outline extraction, editable outline approval
- **Phase 3 — Learning Workspace & AI Tutor:** Lazy versioned lessons, grounded page retrieval, contextual tutor (`DOCUMENT_ONLY` vs. `EXPANDED`), learner notes & Mermaid diagrams, constructive AI feedback, progress rollups
- **Phase 4 — Revision, Knowledge Retention & Export:** Immutable **Quick** & **Detailed** revision packets, **Playwright headless Chromium** A4 PDF export, revision scheduling synced to Study Calendar, optional **Sarvam Bulbul** TTS playback
- **Phase 5 — Integration, Security, Testing & Deployment:** API/AI rate limiting, `/api/ready` checks, React ErrorBoundary, bundle splitting, Debian/Chromium production Dockerfiles, Render + Vercel deployment blueprints, security & E2E test suite

See [docs/DEVELOPMENT_PROGRESS.md](docs/DEVELOPMENT_PROGRESS.md) for the live verification log.

## Sarvam AI Products Integrated

| Product | Endpoint | Purpose |
| --- | --- | --- |
| **Document AI** *(Sarvam Vision)* | `POST /doc-ai/v1/job/parse` | Async PDF layout/OCR extraction preserving page numbers |
| **Sarvam 105B** | `POST /v2/chat/completions` | Outlines, adaptive lessons, contextual Q&A, feedback, Quick & Detailed revisions |
| **Bulbul** *(optional TTS)* | `POST /text-to-speech` | Optional lesson & revision audio playback (`bulbul:v3`) |

All API keys remain strictly server-side (`SARVAM_API_KEY`). If unset, AI endpoints fail transparently with `503` — never returning fabricated AI outputs.

## Architecture Overview

```text
apps/
  web/         React 19, TypeScript, Vite, Tailwind CSS v4, Router, TanStack Query, Mermaid
  api/         Express 5, TypeScript, Prisma ORM, PostgreSQL 16, Redis/BullMQ, S3 SDK, Playwright
packages/
  shared/      Shared Zod schemas & TypeScript DTO contracts
infra/
  docker-compose.yml   Local PostgreSQL 16 (:5433), Redis 7 (:6379), SeaweedFS S3 (:9000)
  Dockerfile.api       Debian bookworm-slim image (API + Worker + Playwright Chromium)
  Dockerfile.web       Nginx SPA production image
render.yaml            Render Blueprint (API, Worker, Postgres, Redis)
docs/                  Architecture, API, Database, Environment, Deployment, Demo Guide, Progress
```

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 22`
- Docker Desktop (running)

### Steps
```powershell
# 1. Configure environment
Copy-Item .env.example .env
# Optional: set SARVAM_API_KEY in .env for live AI calls

# 2. Start PostgreSQL (5433), Redis (6379), and SeaweedFS S3 (9000)
npm run infra:up

# 3. Install dependencies & build shared package
npm install
npm run build --workspace=@axiara/shared

# 4. Run Prisma migrations & optional demo account seed
npm run db:generate
npm run db:migrate
npm run db:seed
# Demo account: demo@axiara.local / AXIARA2026!

# 5. Start Web (:5173) + API (:4000)
npm run dev

# 6. In a second terminal, start BullMQ Worker (for async PDF & revision jobs)
npm run dev:worker
```

### Verification Commands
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
- [Cloud Deployment Guide](docs/DEPLOYMENT.md)
- [End-to-End Demo Guide](docs/DEMO_GUIDE.md)
- [Development Progress](docs/DEVELOPMENT_PROGRESS.md)
