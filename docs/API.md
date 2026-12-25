# RecallX — API Reference (Phase 1)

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

## Health
- `GET /api/health` — Public. Returns API and PostgreSQL connectivity status.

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

## Planned Endpoints (Phases 2–4)
- Documents & outline editing (`/api/documents/*`)
- Topics, lessons & notes (`/api/topics/*`, `/api/notes/*`)
- Contextual AI & feedback (`/api/ai/*`)
- Revisions & PDF export (`/api/revisions/*`)
- Revision schedules (`/api/revision-schedules/*`)
