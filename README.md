# Dinesh AI – Personal Multi-Model AI Assistant

A full-stack, multi-model personal AI assistant built with **React, TypeScript, Vite, Tailwind CSS** on the frontend and **Python, FastAPI, SQLAlchemy, SQLite, Anthropic Claude API** on the backend.

## Features

- **9 Specialized AI Modes:** My AI Assistant (General), Coding, Job Search, LinkedIn, Learning, Image Generation, Video Generation, Video Editing, and Animation.
- **Multi-Model Claude Support:** Configurable `haiku`, `sonnet`, and `opus` tiers via environment variables (no hardcoded/invented model IDs), with SSE streaming, Stop generation, Regenerate, and Markdown + syntax-highlighted code blocks.
- **Cost Management & Budget Guards:** Captures actual Anthropic `usage.input_tokens` and `usage.output_tokens`, prices input and output tokens separately in USD, converts to INR, shows daily/monthly/all-time analytics + CSV export, and enforces 70% / 90% / 100% budget alerts with optional hard blocking.
- **Security:** Backend-only API keys, Argon2 password hashing, JWT authentication, sliding-window rate limiting, HTTP security headers, secret-scrubbing log filter, and strict file upload validation.
- **Trackers & Uploads:** SQLite-backed Job Applications Tracker, Learning Progress Tracker, multipart file/PDF upload (`pypdf`) with document context injection, and configurable external Image/Runway/Kling provider adapters.

## Project Structure

- `backend/` — FastAPI application, SQLAlchemy ORM models, services, and `pytest` suite
- `frontend/` — React + TypeScript + Vite + Tailwind CSS application
- `docs/ARCHITECTURE.md` — System architecture, 9-table schema, and design decisions
- `docs/DEPLOYMENT.md` — Production deployment, security, and PostgreSQL migration guide
- `PROJECT_STATUS.md` — Phase-by-phase completion and verification log

## Quick Start (Local Development)

### 1. Configure Environment Variables

Copy the templates (never commit `.env` files):

```powershell
Copy-Item .env.example backend\.env
Copy-Item frontend\.env.example frontend\.env
```

In `backend/.env`, set at minimum:
- `JWT_SECRET_KEY` (generate with `python -c "import secrets; print(secrets.token_urlsafe(64))"`)
- `ANTHROPIC_API_KEY`
- `ANTHROPIC_HAIKU_MODEL_ID`, `ANTHROPIC_SONNET_MODEL_ID`, `ANTHROPIC_OPUS_MODEL_ID` (exact IDs from Anthropic Console)
- Token pricing (`*_INPUT_PRICE_PER_M_USD`, `*_OUTPUT_PRICE_PER_M_USD`) and `USD_TO_INR_RATE`

### 2. Start the Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Verify health at `http://127.0.0.1:8000/health`.

### 3. Start the Frontend (Vite)

> On Windows PowerShell where `npm.ps1` is blocked by execution policy, use `npm.cmd`.

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open `http://127.0.0.1:5173/`, create your account, and start chatting.

## Running Tests

```powershell
# Backend (35 tests, 29 subtests)
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend type-check & production build
cd frontend
npm.cmd run typecheck
npm.cmd run build
```
