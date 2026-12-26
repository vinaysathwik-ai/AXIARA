# AXIARA — Architecture

## System Style
AXIARA is built as a **modular monolith** with a separate background worker process planned for Phase 2+. This avoids unnecessary microservice complexity while preserving clean module boundaries.

```text
React SPA (apps/web)
  │  HTTPS REST + HttpOnly Session Cookie (proxied via /api in dev)
  ▼
Express 5 REST API (apps/api)
  ├── Middleware: Request ID, Helmet, CORS, Rate Limiting, Auth, Zod Validation, Error Handler
  ├── Modules: auth, users, dashboard, (Phase 2+: documents, pdf-processing, chapters-topics,
  │            learning-content, notes-diagrams, progress, revisions, revision-schedules, ai, storage, jobs)
  ├── Prisma ORM ──► PostgreSQL 16 (Sessions + All Domain Data)
  ├── BullMQ Producer ──► Redis 7 (Phase 2+ Async Jobs)
  └── S3 Adapter ──► SeaweedFS locally / S3 or R2 in production (Signed URLs)
```

## Key Architectural Decisions
1. **PostgreSQL-backed opaque sessions (`argon2id` + SHA-256 token hash):** Raw session tokens live only in an `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie. PostgreSQL stores only `tokenHash`, so database exposure cannot hijack active sessions.
2. **Strict AI vs. User Content Separation:** AI-generated lessons live in versioned `TopicContent` rows. Learner-created `Note` and `Diagram` records are stored independently so AI regeneration can never overwrite personal work.
3. **Human-in-the-Loop Outlines:** Extracted chapters and topics start in `DRAFT` status until the learner edits and approves them.
4. **Lazy Per-Topic Lesson Generation:** Lessons are generated on demand when a learner opens a topic and cached persistently in PostgreSQL.
5. **Verified Sarvam AI Integrations (Phase 2–4):**
   - Document AI: `POST https://api.sarvam.ai/doc-ai/v1/job/parse` (async job lifecycle; legacy `/doc-digitization/job/v1` is avoided).
   - LLM: `POST https://api.sarvam.ai/v2/chat/completions` with `model: "sarvam-105b"` and strict Zod output validation.
   - Optional voice: Bulbul (`bulbul:v4-flash` / `bulbul:v3`) and Saaras (`saaras:v4`).
6. **PDF Export Strategy (Phase 4 — Implemented):** Static XSS-safe HTML print template rendered via headless Chromium (Playwright) with disabled JS and aborted outbound network requests, stored privately in S3 and served via 5-minute signed URLs. Production image (`infra/Dockerfile.api`) uses `node:22-bookworm-slim` with Playwright Chromium & dependencies preinstalled.
7. **Local S3 Storage Note:** `infra/docker-compose.yml` uses `chrislusf/seaweedfs:latest` (exposing its S3-compatible gateway on host port `9000`) because public MinIO container images on Docker Hub and Quay now require registry authentication.
8. **Security & Hardening (Phase 5):** Helmet headers, strict CORS allowlist, general API rate limiter (`400 req / 15m`), dedicated AI route rate limiter (`60 req / 15m`), auth rate limiter (`25 req / 15m`), configurable `SESSION_COOKIE_SAMESITE`, graceful BullMQ queue shutdown, and React `ErrorBoundary`.
