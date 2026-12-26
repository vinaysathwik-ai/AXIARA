# AXIARA — End-to-End Demo Walkthrough

Use this sequence to demonstrate the full AXIARA learning lifecycle live:

**Upload → Understand → Organize → Learn → Record → Track → Revise → Retain**

## Prerequisites
- Docker services running (`npm run infra:up`): PostgreSQL (`5433`), Redis (`6379`), SeaweedFS S3 (`9000`)
- `SARVAM_API_KEY` set in `.env` (for live Document AI, Sarvam 105B, and Bulbul TTS)
- Terminals running:
  1. `npm run dev` (API on `:4000`, Web on `:5173`)
  2. `npm run dev:worker` (BullMQ async worker for PDF parsing & revisions)

## 5-Minute Walkthrough Script
1. **Authentication & Private Workspace (`/register` → `/`):**
   - Register a new learner account (`argon2id` + PostgreSQL-backed `HttpOnly` cookie).
   - Land on the **Dashboard** showing a personalized greeting, learning quote (stable across navigation within the visit), real stats, Pending Topics, Revision Reminders, Recent Lessons, and interactive Study Calendar.
   - Toggle **Light / Dark** theme in the sidebar; preference persists to PostgreSQL.
2. **Upload & AI Understanding (`/library` → `/documents/:id`):**
   - Drop a textbook or lecture PDF (e.g., *Data Structures — Searching & Arrays*).
   - Point out magic-byte validation, private S3 storage, and short-lived signed PDF preview URL.
   - Click **Start AI Processing** — watch the 5-stage stepper advance as the BullMQ worker calls **Sarvam Document AI** (`/doc-ai/v1/job/parse`) and **Sarvam 105B** (`/v2/chat/completions`).
3. **Human-in-the-Loop Outline (`/documents/:id/outline`):**
   - Rename a chapter, add/reorder a topic, or move a topic between chapters.
   - Click **Approve Outline** — approved topics immediately populate the Dashboard.
4. **Learning Workspace & AI Tutor (`/documents/:id/learn`):**
   - Click **Generate Lesson** (lazy on-demand generation via **Sarvam 105B**) showing Simple Explanation, Formal Definition, Examples, Key Points, Complexities, Mermaid Diagram, and clamped Source Page citations.
   - Click **Listen** (optional **Sarvam Bulbul** TTS audio playback).
   - Open **Ask Assistant** — compare **Document only** vs. **Expanded** mode (strict separation of source facts vs. supplementary info).
   - Write in **My Definition** / **My Explanation** (debounced autosave + explicit Save), then click **AI Feedback** to show diagnostic feedback that leaves the learner's text untouched.
   - Add a personal Mermaid diagram in **My Diagram**.
   - Switch status to **Completed** — progress bars update across topic, chapter, document, and Dashboard.
5. **Revision, PDF Export & Retention (`/revisions` → `/calendar`):**
   - Generate a **Quick** or **Detailed** revision packet combining the PDF and personal notes.
   - Click **Export PDF** — downloads a clean, page-numbered A4 PDF rendered by headless Chromium (Playwright) and stored privately in S3.
   - Click **Schedule** → add a revision date → show it appearing immediately in **Study Calendar** and Dashboard **Revision Reminders**.
6. **Persistence Check:**
   - Log out and log back in — all documents, outlines, lessons, personal notes, progress, revisions, and schedules remain intact.
