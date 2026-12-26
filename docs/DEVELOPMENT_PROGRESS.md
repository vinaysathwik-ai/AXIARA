# AXIARA — Development Progress

## Phase 1: Foundation & Core Application
- [x] Monorepo workspace structure (`apps/web`, `apps/api`, `packages/shared`, `infra/`, `docs/`)
- [x] Docker Compose local infrastructure (PostgreSQL 16, Redis 7, SeaweedFS S3-compatible storage)
- [x] Production API Dockerfile scaffold (`infra/Dockerfile.api`)
- [x] Shared Zod schemas & DTO contracts (`@axiara/shared`)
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
  - `axiara-postgres` (`postgres:16-alpine`) — healthy on host port `5433` (mapped off `5432` to avoid conflict with host/WSL Postgres relay)
  - `axiara-redis` (`redis:7-alpine`) — healthy on host port `6379`
  - `axiara-storage` (`chrislusf/seaweedfs:latest`) — healthy on host port `9000` (S3-compatible gateway)
- **Database Migration & Seed:** `20261225063443_init_phase1` applied cleanly; Prisma Client v6.19.3 generated; demo account `demo@axiara.local` seeded.
- **Typecheck (`npm run typecheck`):** Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web`.
- **Integration Tests (`npm run test`):** `apps/api/src/app.test.ts` — 4/4 passed against live PostgreSQL (`health`, `401` route protection, `argon2id` register/login/logout + `HttpOnly` cookie + profile/theme PATCH + dashboard/calendar + validation `422` + duplicate `409`, user isolation).
- **Production Build (`npm run build`):** Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web` (`vite build` succeeded in 5.87s).

## Phase 2: Document Management & AI Understanding
- [x] Shared Zod contracts & DTOs for documents, processing status, outline editing, and AI outline extraction (`packages/shared/src/schemas/documents.ts`)
- [x] S3-compatible storage adapter (`modules/storage`) with bucket auto-init, `%PDF-` magic-byte validation, SHA-256 checksums, non-guessable user-scoped keys, short-lived signed URLs (5 min), and deletion cleanup
- [x] Real Sarvam AI orchestration layer (`modules/ai`):
  - `sarvam.client.ts`: shared `api-subscription-key` auth, timeouts, explicit missing-key error
  - `sarvam-doc-ai.service.ts`: async `POST /doc-ai/v1/job/parse` (`Idempotency-Key`, `output_format: "md"`, `language`, `digital_text`), safe backoff polling on `/status`, `/results` JSON + `/download-url` ZIP unpacking via `fflate`
  - `sarvam-llm.service.ts`: `POST /v2/chat/completions` (`model: "sarvam-105b"`) with `response_format: json_schema` and strict Zod validation
  - `outline-extractor.service.ts`: untrusted-content prompt boundary, chunked two-pass map-reduce for large PDFs, page-number citation clamping
- [x] BullMQ + Redis queue (`modules/jobs/queues.ts`), PDF processing pipeline (`modules/pdf-processing`), and dedicated worker entrypoint (`src/worker.ts`)
- [x] Document & Outline REST APIs (`modules/documents`, `modules/chapters-topics`) with transactional topic-ID preservation across chapter moves
- [x] Frontend pages: My Library (`/library`), Document Detail & Processing Status (`/documents/:documentId`), Editable Outline Editor (`/documents/:documentId/outline`)
- [x] Multer upgraded to `^2.0.2` (addressing 1.x advisories)
- [x] Automated unit & live integration tests (`apps/api/src/phase2.test.ts` — 5/5 passed against live PostgreSQL + SeaweedFS S3)
- [ ] Live end-to-end Sarvam PDF parsing test (pending `SARVAM_API_KEY` in `.env`)

### Phase 2 Verification Log (2026-12-25)
- `npm run typecheck` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web`.
- `npm run test` — **9/9 passed** (`app.test.ts`: 4/4, `phase2.test.ts`: 5/5) against live PostgreSQL + SeaweedFS S3.
- `npm run build` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web` (`vite build` succeeded in 3.34s).
- `SARVAM_API_KEY` is currently empty in `.env`; live Sarvam API calls fail transparently with a configuration error rather than returning fake outputs.

## Phase 3: Learning Workspace & AI Tutor
- [x] Shared Zod contracts & DTOs (`packages/shared/src/schemas/learning.ts`) for adaptive AI lessons, tutor Q&A, feedback, notes, diagrams, progress rollups, and library overview
- [x] Page-level retrieval & citation clamping (`apps/api/src/modules/ai/retrieval.service.ts`) — prioritizes explicit page mentions, topic `sourcePages`, neighbors, and keyword scoring without dumping entire PDFs
- [x] Sarvam 105B AI services: `lesson-generator.service.ts` (`STANDARD` / `SIMPLER` / `DEEPER`), `tutor.service.ts` (`DOCUMENT_ONLY` vs. `EXPANDED`), `feedback.service.ts` (constructive feedback, never overwrites learner answers)
- [x] Backend routes & services: `/api/topics/*`, `/api/notes/*`, `/api/diagrams/*`, `/api/documents/:documentId/progress`, `/api/ai/ask`, `/api/ai/evaluate`, `/api/library/overview`
- [x] Frontend Learning Workspace (`apps/web/src/features/workspace/`): chapter/topic sidebar with progress bars, resume-last-topic entry route, adaptive AI lesson view with version selector & Simpler/Deeper/Regenerate, safe Mermaid renderer (`securityLevel: "strict"`), My Knowledge panel (My Definition/Explanation/Examples/Notes with autosave + Save + AI Feedback + My Diagram), Contextual AI Tutor drawer
- [x] Wired real backend data to Library tabs (*Learning Sessions*, *Notes*, *Completed Topics*), Dashboard Pending/Recent links, and Document/Outline **Start / Continue Studying** actions
- [x] Added `apps/api/src/phase3.test.ts` (unit tests + live DB integration tests gated on Docker Postgres availability)
- [ ] Run live PostgreSQL integration tests (Phase 1–3) once Docker Desktop is started
- [ ] Run live Sarvam 105B end-to-end test once `SARVAM_API_KEY` is added to `.env`

### Phase 3 Verification Log (2026-12-25)
- `npm run typecheck` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web`.
- `npm run test --workspace=@axiara/api -- src/phase3.test.ts` — **3/3 unit tests passed** (retrieval page ranking, citation clamping, Zod lesson/tutor/feedback contracts). The 1 DB integration test was cleanly skipped because Docker Desktop is currently stopped.
- `npm run build` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web` (`vite build` succeeded in 12.31s with lazy-split Mermaid diagram chunks).

## Phase 4: Revision, Knowledge Retention & Export
- [x] Shared Zod contracts & DTOs (`packages/shared/src/schemas/revisions.ts`) for Quick & Detailed revisions, version history, PDF exports, revision schedules, and Bulbul TTS
- [x] Sarvam 105B revision generator (`apps/api/src/modules/ai/revision-generator.service.ts`) combining source PDF pages and personal notes (preserving learner notes separately & clamping citations)
- [x] Optional Sarvam Bulbul TTS service (`apps/api/src/modules/ai/tts.service.ts` — `POST /text-to-speech`, `bulbul:v3`, `<= 2,500` chars) & `POST /api/ai/tts` endpoint
- [x] Headless Chromium PDF export (`apps/api/src/modules/revisions/pdf-export.service.ts`) using Playwright with strict HTML escaping, disabled JS, blocked external requests, page-numbered A4 print layout, and private S3 signed URLs
- [x] BullMQ `revision-generation` queue & worker wired in `src/modules/jobs/queues.ts` and `src/worker.ts`
- [x] REST APIs: `/api/revisions/*`, `/api/revision-schedules/*`, plus `revisions` added to `/api/library/overview`
- [x] Frontend pages: Revision Center (`/revisions`), Revision Detail (`/revisions/:revisionId` with Quick/Detailed views, Mermaid diagrams, version switcher, Export PDF, Schedule, and optional Listen audio), Study Calendar & Scheduling (`/calendar`), live *Revision Materials* Library tab, and Document/Workspace quick actions
- [x] Removed obsolete Phase 4 placeholder page (`PhasePages.tsx`)
- [x] Automated unit & live integration tests (`apps/api/src/phase4.test.ts` — 4/4 passed including real Playwright Chromium `%PDF-` generation, S3 signed download URL, version history, schedule/calendar sync, cross-user isolation)
- [x] Previously skipped Phase 3 DB integration test re-verified against live PostgreSQL (**17/17 total tests passing**)
- [ ] Run live Sarvam API test (Doc AI, 105B, Bulbul) once `SARVAM_API_KEY` is added to `.env`

### Phase 4 Verification Log (2026-12-25)
- `npm run typecheck` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web`.
- `npm run test` — **17/17 passed** (`app.test.ts`: 4/4, `phase2.test.ts`: 5/5, `phase3.test.ts`: 4/4, `phase4.test.ts`: 4/4) against live PostgreSQL, SeaweedFS S3, and headless Chromium (Playwright).
- `npm run build` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web` (`vite build` succeeded in 15.05s).

## Phase 5: Integration, Security, Testing & Deployment
- [x] Added general API rate limiter (`400 / 15m`) and dedicated AI route limiter (`60 / 15m`) in `apps/api/src/middleware/rateLimit.ts`
- [x] Added `GET /api/ready` readiness check verifying PostgreSQL, Redis ping, and boolean `sarvamConfigured` (never leaks API keys)
- [x] Added configurable `SESSION_COOKIE_SAMESITE` (`lax` | `strict` | `none`) for cross-domain HTTPS deployments
- [x] Wired graceful BullMQ queue shutdown (`closeQueues()`) in `apps/api/src/server.ts`
- [x] Upgraded `infra/Dockerfile.api` to `node:22-bookworm-slim` with Playwright Chromium + system deps so Phase 4 PDF export runs identically in production (serves both API & Worker)
- [x] Added `infra/Dockerfile.web`, `infra/nginx.conf`, `.dockerignore`, `render.yaml` (Render Blueprint), and `apps/web/vercel.json`
- [x] Added React `ErrorBoundary` (`apps/web/src/components/ErrorBoundary.tsx`) and Vite `manualChunks` splitting (`react-vendor`, `query-vendor`, `icons`)
- [x] Added comprehensive `apps/api/src/phase5.test.ts` (security headers, CORS allowlist, malformed JSON handling, 22-route `401` auth sweep, SHA-256 session token hash check, rate-limit headers, readiness check, and complete E2E journey across logout/re-login)
- [x] Finalized docs: `README.md`, `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/ENVIRONMENT.md`, `docs/DEPLOYMENT.md`, `docs/DEMO_GUIDE.md`
- [ ] Manual external step: add `SARVAM_API_KEY` to `.env` / cloud secrets for live Sarvam API calls
- [ ] Manual external step: push repository to GitHub and deploy via `render.yaml` + Vercel (`apps/web/vercel.json`)

### Final Verification Log — All 5 Phases (2026-12-26)
- `npm run typecheck` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web`.
- `npm run test` — **5/5 suites, 25/25 tests passed** in 5.88s against live PostgreSQL, Redis, SeaweedFS S3, and headless Chromium (Playwright):
  - `src/app.test.ts` — 4/4
  - `src/phase2.test.ts` — 5/5
  - `src/phase3.test.ts` — 4/4
  - `src/phase4.test.ts` — 4/4
  - `src/phase5.test.ts` — 8/8
- `npm run build` — Passed across `@axiara/shared`, `@axiara/api`, and `@axiara/web` (`vite build` succeeded in 12.84s).
