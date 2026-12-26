# AXIARA — Environment Configuration

Copy `.env.example` to `.env` for local development. Never commit `.env` or real secrets.

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| `NODE_ENV` | No | `development` | `development`, `test`, or `production` |
| `PORT` | No | `4000` | Express API port |
| `WEB_ORIGIN` | No | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `LOG_LEVEL` | No | `info` | Pino log level |
| `DATABASE_URL` | **Yes** | Local Docker PG URL (`localhost:5433`) | PostgreSQL connection string |
| `REDIS_URL` | No | `redis://localhost:6379` | Redis connection for BullMQ (Phase 2+) |
| `SESSION_COOKIE_NAME` | No | `axiara_session` | Name of the `HttpOnly` session cookie |
| `SESSION_COOKIE_SAMESITE` | No | `lax` | Cookie `SameSite` policy (`lax`, `strict`, or `none` for cross-domain HTTPS prod) |
| `SESSION_TTL_DAYS` | No | `7` | Session expiration window in days |
| `TRUST_PROXY` | No | `0` | Proxy hop count in production deployments |
| `S3_ENDPOINT` | Phase 2 | `http://localhost:9000` | S3-compatible endpoint (SeaweedFS / R2 / S3) |
| `S3_REGION` | Phase 2 | `us-east-1` | Bucket region |
| `S3_BUCKET` | Phase 2 | `axiara-documents` | Private object storage bucket |
| `S3_ACCESS_KEY_ID` | Phase 2 | `axiara_minio` | Storage access key |
| `S3_SECRET_ACCESS_KEY` | Phase 2 | `axiara_minio_secret` | Storage secret key |
| `S3_FORCE_PATH_STYLE` | Phase 2 | `true` | Path-style URLs for local S3 emulators |
| `MAX_PDF_UPLOAD_MB` | Phase 2 | `50` | Maximum PDF file upload size |
| `SARVAM_API_KEY` | Phase 2+ | *(empty)* | Server-side Sarvam API subscription key |
| `SARVAM_API_BASE_URL` | Phase 2+ | `https://api.sarvam.ai` | Sarvam API base URL |
| `SARVAM_CHAT_MODEL` | Phase 2+ | `sarvam-105b` | Sarvam LLM identifier |
| `VITE_API_URL` | No | `/api` | Frontend API base URL (public; no secrets) |
