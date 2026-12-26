# AXIARA — API Reference (Phase 1)

All responses use a consistent JSON envelope:

Success:
```json
{
  "success": true,
  "data": { ... },
  "meta": { "requestId": "..." }
}
```

Error:
```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "...", "details": { ... } },
  "meta": { "requestId": "..." }
}
```

## Health & Readiness
- `GET /api/health` — Public. Returns API and PostgreSQL connectivity status.
- `GET /api/ready` — Public. Returns database, Redis, and boolean `sarvamConfigured` readiness checks (no secrets exposed).

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Public (rate-limited). Body: `{ name, email, password }`. Creates user with `argon2id` hash and sets `HttpOnly` session cookie. Returns `201`.
- `POST /api/auth/login` — Public (rate-limited). Body: `{ email, password }`. Verifies password, creates session, sets cookie. Returns `200`.
- `POST /api/auth/logout` — Revokes session in PostgreSQL and clears cookie. Returns `200`.
- `GET /api/auth/me` — Protected. Returns the authenticated user's profile (`UserDTO`).

## Users (`/api/users`)
- `PATCH /api/users/me` — Protected. Body: `{ name?, themePreference?: "LIGHT" | "DARK" | "SYSTEM" }`. Persists profile updates.

## Dashboard & Calendar
- `GET /api/dashboard/summary` — Protected. Returns personalized greeting, learning quote, live workspace stats, pending approved topics, upcoming revision reminders, and recent lessons from PostgreSQL.
- `GET /api/calendar?month=YYYY-MM` — Protected. Returns real lessons studied and revisions scheduled/completed grouped by UTC date (`YYYY-MM-DD`).

## Documents & Outlines (Phase 2)
All endpoints require authentication and strictly enforce `document.userId === req.authUser.id`.

- `POST /api/documents` — Multipart upload (`file` PDF ≤ 50 MB, optional `title`). Validates MIME, `%PDF-` magic header, size, computes SHA-256, stores in private S3-compatible bucket. Returns `201`.
- `GET /api/documents?page=1&pageSize=20&search=&status=` — Paginated library listing with chapter/topic counts and progress percent.
- `GET /api/documents/:documentId` — Returns document detail, low-quality OCR page list, latest job status, and a short-lived signed `GetObject` URL (5 min).
- `PATCH /api/documents/:documentId` — Body: `{ title }`. Renames document.
- `DELETE /api/documents/:documentId` — Deletes document record (cascades children) and cleans up S3 source PDF & exported revision PDFs.
- `POST /api/documents/:documentId/process` — Body: `{ language?, digitalText?, force? }`. Enqueues BullMQ job to parse via Sarvam Document AI (`/doc-ai/v1/job/parse`) and organize outline via Sarvam 105B (`/v2/chat/completions`). Returns `202`.
- `GET /api/documents/:documentId/processing-status` — Returns stage, attempt count, error message, and low-quality pages.
- `GET /api/documents/:documentId/outline` — Fetches chapters, topics, and verified source page numbers.
- `PATCH /api/documents/:documentId/outline` — Transactional save supporting rename, add, remove, reorder, moving topics between chapters (preserving topic IDs), and `approve: true`.

## Learning Workspace, Notes, Diagrams & Progress (Phase 3)
All endpoints require authentication and strictly enforce resource ownership.

- `GET /api/topics/:topicId` — Returns topic metadata, chapter/topic sidebar navigation, current AI lesson, version metadata, learner notes, learner diagrams, and progress status. Updates `Document.lastTopicId` to preserve reading position.
- `PATCH /api/topics/:topicId` — Body: `{ title }`. Renames topic.
- `GET /api/topics/:topicId/content` — Lists all versioned AI lessons (`TopicContent`) for the topic.
- `POST /api/topics/:topicId/generate-lesson` — Body: `{ depth?: "STANDARD" | "SIMPLER" | "DEEPER" }`. Generates and persists a new versioned lesson via Sarvam 105B grounded in retrieved `DocumentPage` excerpts. Never overwrites learner notes or diagrams. Returns `503` if `SARVAM_API_KEY` is missing.
- `GET /api/topics/:topicId/notes` — Lists learner notes for a topic.
- `POST /api/topics/:topicId/notes` — Body: `{ kind: "DEFINITION" | "EXPLANATION" | "EXAMPLE" | "GENERAL", content }`.
- `PATCH /api/notes/:noteId` — Updates a learner note (used by autosave + explicit Save).
- `DELETE /api/notes/:noteId` — Deletes a learner note.
- `POST /api/topics/:topicId/diagrams` — Body: `{ title, format?: "MERMAID" | "SVG" | "IMAGE", sourceData }`.
- `PATCH /api/diagrams/:diagramId` / `DELETE /api/diagrams/:diagramId` — Updates/deletes learner diagram.
- `PATCH /api/topics/:topicId/progress` — Body: `{ status: "NOT_STARTED" | "LEARNING" | "COMPLETED" | "NEEDS_REVISION" }`.
- `GET /api/documents/:documentId/progress` — Returns topic, chapter, and document progress rollups plus `lastTopicId`.
- `GET /api/library/overview` — Real backend data for Library tabs (*Learning Sessions*, *Notes*, *Completed Topics*).

## Contextual AI Tutor & Feedback (Phase 3)
- `POST /api/ai/ask` — Body: `{ documentId, topicId?, question, mode: "DOCUMENT_ONLY" | "EXPANDED" }`. Uses page-level retrieval from `DocumentPage`; separates `source_based_information` from `supplementary_information` and clamps page citations.
- `POST /api/ai/evaluate` — Body: `{ topicId, kind, userAnswer }`. Evaluates learner's own definition/explanation against retrieved source pages and returns constructive diagnostic feedback without overwriting the learner's original answer.

## Revisions, PDF Export & Scheduling (Phase 4)
All endpoints require authentication and strictly enforce resource ownership.

- `POST /api/revisions` — Body: `{ documentId, scope: "DOCUMENT" | "CHAPTER" | "TOPIC", scopeId?, mode: "QUICK" | "DETAILED", async?: true }`. Creates a new immutable version (`v1`, `v2`, …) combining source PDF pages and personal notes; enqueues BullMQ job by default. Returns `503` if `SARVAM_API_KEY` is missing.
- `GET /api/revisions?documentId=&scope=&mode=` — Lists user's revision packets with version, mode, status, PDF flag, and included-notes count.
- `GET /api/revisions/:revisionId` — Returns full revision content, sibling version history, and a 5-minute signed PDF URL when exported.
- `POST /api/revisions/:revisionId/export` — Renders an XSS-safe print HTML document via headless Chromium (**Playwright**, JS disabled & outbound requests blocked), uploads PDF to private S3 storage, and returns a 5-minute signed download URL.
- `GET /api/revision-schedules?status=&documentId=` — Lists user's revision schedules.
- `POST /api/revision-schedules` — Body: `{ documentId, topicId?, revisionId?, scheduledFor, notes? }`. Syncs immediately with Dashboard *Revision Reminders* and *Study Calendar*.
- `PATCH /api/revision-schedules/:scheduleId` — Updates `scheduledFor` (reschedule), `status` (`COMPLETED` auto-sets `completedAt`), or `notes`.
- `DELETE /api/revision-schedules/:scheduleId` — Deletes a scheduled revision.

## Optional Voice (Phase 4)
- `POST /api/ai/tts` — Body: `{ text (<= 2500 chars), languageCode?: "en-IN" | ..., speaker? }`. Calls Sarvam Bulbul (`POST /text-to-speech`, `bulbul:v3`) and returns base64 WAV audio. Returns `503` if `SARVAM_API_KEY` is missing.
