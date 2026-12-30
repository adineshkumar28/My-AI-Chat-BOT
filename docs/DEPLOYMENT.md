# Dinesh AI – Production Deployment Guide

## 1. Pre-Deployment Checklist

The backend enforces strict startup checks when `APP_ENV=production` (`backend/app/core/security_headers.py`):

- `APP_ENV=production`
- `APP_DEBUG=false`
- `JWT_SECRET_KEY` must be at least 32 characters and not contain default/placeholder strings.
- `CORS_ORIGINS` must list explicit HTTPS origin(s) (wildcard `*` is rejected).
- `ANTHROPIC_API_KEY` and active `ANTHROPIC_*_MODEL_ID` values must be set in backend environment variables (never in `frontend/.env`).

## 2. Database (SQLite → PostgreSQL)

Dinesh AI uses SQLAlchemy 2.0 ORM (`backend/app/models/`):
- **Single-user / local:** SQLite (`DATABASE_URL=sqlite:///./data/dinesh_ai.db`) with `PRAGMA foreign_keys=ON`.
- **Production / multi-worker:** Install `psycopg[binary]` and set `DATABASE_URL=postgresql+psycopg://user:password@host:5432/dinesh_ai`. Tables are created on startup via `Base.metadata.create_all`.

## 3. Backend Process

Run Uvicorn/Gunicorn behind a reverse proxy (Nginx, Caddy, or cloud load balancer):

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers 2
```

> **Note:** The built-in `SlidingWindowRateLimiter` is in-memory per process. For multi-worker or multi-instance deployments, replace it with a Redis-backed limiter or enforce rate limits at the reverse proxy.

## 4. Frontend Build & Hosting

```bash
cd frontend
npm.cmd ci
npm.cmd run build
```

Serve `frontend/dist/` as static files behind your reverse proxy or CDN, and set `VITE_API_BASE_URL=https://api.yourdomain.com/api/v1` at build time.

## 5. Reverse Proxy & SSE Streaming

For `/api/v1/chat/stream` (Server-Sent Events), disable proxy buffering in Nginx:

```nginx
location /api/v1/chat/stream {
    proxy_pass http://127.0.0.1:8000;
    proxy_http_version 1.1;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 120s;
}
```

## 6. Cost & Security Operations

- Monitor `GET /api/v1/usage/summary` and export monthly CSV ledgers via `GET /api/v1/usage/export`.
- Update `*_INPUT_PRICE_PER_M_USD`, `*_OUTPUT_PRICE_PER_M_USD`, and `USD_TO_INR_RATE` in backend env whenever Anthropic pricing or FX rates change.
- Back up `backend/data/` (SQLite) and `backend/uploads/` regularly.
