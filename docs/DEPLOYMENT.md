# AXIARA — Cloud Deployment Guide

AXIARA deploys cleanly as a modular monolith with **4 runtime pieces**:
1. **Frontend SPA (`apps/web`)** — Static site on **Vercel** (using `apps/web/vercel.json`) or **Nginx Docker** (`infra/Dockerfile.web`).
2. **Backend API (`apps/api/dist/server.js`)** — Docker container built from `infra/Dockerfile.api` (includes Debian `node:22-bookworm-slim` + Playwright Chromium for Phase 4 PDF exports).
3. **BullMQ Worker (`apps/api/dist/worker.js`)** — Same Docker image, overridden command `node apps/api/dist/worker.js`.
4. **Managed Infrastructure** — **PostgreSQL 16**, **Redis 7** (`maxmemory-policy noeviction` for BullMQ), and **S3-Compatible Object Storage** (Cloudflare R2, AWS S3, or Backblaze B2).

---

## Option A: Render Blueprint + Vercel (Recommended for Fast Public Launch)

### 1. Object Storage (Supabase Storage S3 — Card-Free, or Cloudflare R2)
**Option 1A: Supabase Storage (S3)**
1. Create a project at [supabase.com](https://supabase.com) (choose region close to India, e.g., **Mumbai `ap-south-1`**).
2. Go to **Storage → New bucket**: name it `axiara-documents`, leave **Public bucket OFF**.
3. Go to **Storage → S3 Access Keys → New access key** and copy **Access Key ID**, **Secret Access Key**, **Endpoint**, and **Region**.
4. Use these env vars in Render (`S3_FORCE_PATH_STYLE=true` is already set in `render.yaml`):
   - `S3_ENDPOINT=https://<PROJECT_REF>.supabase.co/storage/v1/s3`
   - `S3_REGION=<your-region>` (e.g., `ap-south-1`)
   - `S3_BUCKET=axiara-documents`
   - `S3_ACCESS_KEY_ID=<key>`
   - `S3_SECRET_ACCESS_KEY=<secret>`
   - `S3_FORCE_PATH_STYLE=true`

**Option 1B: Cloudflare R2**
1. Create a **private** bucket named `axiara-documents` and an R2 API token with Object Read & Write.
2. Set `S3_REGION=auto` and `S3_FORCE_PATH_STYLE=false`.

### 2. Backend, Worker, PostgreSQL & Redis (Render)
1. Push this repository to GitHub.
2. In Render Dashboard → **New → Blueprint**, select the repo (`render.yaml` is auto-detected).
3. Fill in the prompted `sync: false` secrets:
   - `WEB_ORIGIN` — your deployed frontend URL (e.g., `https://axiara.vercel.app`)
   - `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
   - `SARVAM_API_KEY` — from your Sarvam AI dashboard
4. Deploy. `axiara-api` automatically runs `prisma migrate deploy` before starting on port `4000`, and Render checks `/api/health`.

### 3. Frontend (Vercel)
1. Import the same GitHub repository in Vercel and set **Root Directory** to `apps/web`.
2. Add environment variable:
   - `VITE_API_URL=https://<your-axiara-api>.onrender.com/api`
3. Deploy. Cross-origin `HttpOnly` session cookies work via `SESSION_COOKIE_SAMESITE=none` + `Secure` in production.

---

## Option B: Self-Hosted Docker Images

```powershell
# Build API/Worker image (includes Playwright Chromium)
docker build -f infra/Dockerfile.api -t axiara-api:latest .

# Build Frontend Nginx image
docker build -f infra/Dockerfile.web -t axiara-web:latest --build-arg VITE_API_URL=https://api.yourdomain.com/api .
```

## Post-Deploy Verification Checklist
1. `GET https://<api>/api/health` → `200 { database: "ok" }`
2. `GET https://<api>/api/ready` → `200 { database: "ok", redis: "ok", sarvamConfigured: true }`
3. Register a new account → upload a PDF → process via Sarvam → approve outline → generate lesson → write notes → complete topic → generate revision → export PDF → log out & log back in.
