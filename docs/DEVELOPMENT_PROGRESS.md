# RecallX — Development Progress

## Phase 1: Foundation & Core Application
- [x] Monorepo workspace structure (`apps/web`, `apps/api`, `packages/shared`, `infra/`, `docs/`)
- [x] Docker Compose local infrastructure (PostgreSQL 16, Redis 7, SeaweedFS S3-compatible storage)
- [x] Production API Dockerfile scaffold (`infra/Dockerfile.api`)
- [x] Shared Zod schemas & DTO contracts (`@recallx/shared`)
- [x] Full normalized Prisma schema (15 models) covering Phases 1–4
- [x] Express 5 backend core: Zod env validation, Pino redacted logger, Request ID, Helmet, CORS, centralized error handler, health check
- [x] Secure authentication: `argon2id` hashing, SHA-256 hashed PostgreSQL sessions, `HttpOnly` cookie, rate limiting
- [x] User profile update API (`PATCH /api/users/me`) with persisted theme preference
- [x] Dashboard summary & Study Calendar APIs reading real PostgreSQL records
- [x] React 19 + Vite + Tailwind CSS v4 shell with restrained neutral Light / Dark / System themes
- [x] Auth pages (Login & Register), ProtectedRoute, responsive sidebar layout
- [x] Dashboard (refreshable-per-visit greeting/quote, live stats, pending topics, reminders, recent lessons, interactive Study Calendar)
- [x] Settings page (display name & persisted theme preference)
- [x] Core documentation (`README.md`, `ARCHITECTURE.md`, `API.md`, `DATABASE.md`, `ENVIRONMENT.md`)
- [x] Run initial Prisma migration, seed, typecheck, automated tests, and build verification

### Verification Log (2026-12-25)
- **Docker Compose (`infra/docker-compose.yml`):**
  - `recallx-postgres` (`postgres:16-alpine`) — healthy on host port `5433` (mapped off `5432` to avoid conflict with host/WSL Postgres relay)
  - `recallx-redis` (`redis:7-alpine`) — healthy on host port `6379`
  - `recallx-storage` (`chrislusf/seaweedfs:latest`) — healthy on host port `9000` (S3-compatible gateway)
- **Database Migration & Seed:** `20261225063443_init_phase1` applied cleanly; Prisma Client v6.19.3 generated; demo account `demo@recallx.local` seeded.
- **Typecheck (`npm run typecheck`):** Passed across `@recallx/shared`, `@recallx/api`, and `@recallx/web`.
- **Integration Tests (`npm run test`):** `apps/api/src/app.test.ts` — 4/4 passed against live PostgreSQL (`health`, `401` route protection, `argon2id` register/login/logout + `HttpOnly` cookie + profile/theme PATCH + dashboard/calendar + validation `422` + duplicate `409`, user isolation).
- **Production Build (`npm run build`):** Passed across `@recallx/shared`, `@recallx/api`, and `@recallx/web` (`vite build` succeeded in 5.87s).

## Upcoming Phases
- **Phase 2:** Document Management & AI Understanding (S3 signed URLs, PDF upload, BullMQ worker, Sarvam Document AI `/doc-ai/v1`, Sarvam 105B outline extraction, editable outline approval)
- **Phase 3:** Learning Workspace & AI Tutor
- **Phase 4:** Revision Center, Headless Chromium PDF Export & Scheduling
- **Phase 5:** End-to-End Integration, Security Testing & Cloud Deployment
