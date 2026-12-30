# Dinesh AI – System Architecture

## 1. High-Level Overview

Dinesh AI is a full-stack, multi-model personal AI assistant powered by the Anthropic Claude Messages API. All AI calls, API credentials, token accounting, cost calculation, and budget enforcement happen strictly on the backend.

```text
+-----------------------------------+
|  Frontend (React + TS + Vite)     |
|  Tailwind CSS + Lucide Icons      |
|  No API keys / No direct AI calls |
+-----------------+-----------------+
                  | HTTP / JSON & SSE Streaming
                  | Authorization: Bearer <JWT>
                  v
+-----------------------------------+
|  Backend (FastAPI + Python)       |
|  - Auth & JWT Middleware          |
|  - Rate Limiting & Validation     |
|  - Mode Prompt Router             |
|  - Configurable Model Registry    |
|  - Cost & Budget Guard            |
|  - File Upload Service            |
+--------+-----------------+--------+
         |                 |
         v                 v
+-----------------+  +------------------------------+
| SQLite Database |  | External Providers           |
| via SQLAlchemy  |  | - Anthropic Claude API       |
| (Postgres-ready)|  | - Web Search (optional)      |
+-----------------+  | - Image Gen (optional)       |
                     | - Runway / Kling (optional)  |
                     +------------------------------+
```

## 2. Folder Structure

```text
e:\My AI Chat BOT/
├── .env.example                 # Backend environment template (no secrets)
├── .gitignore                   # Protects secrets, DBs, uploads, build outputs
├── PROJECT_STATUS.md            # Sequential phase tracker
├── README.md                    # Setup and run instructions
├── docs/
│   └── ARCHITECTURE.md          # This document
├── backend/
│   ├── pyproject.toml           # Tooling and pytest config
│   ├── requirements.txt         # Runtime Python dependencies
│   ├── requirements-dev.txt     # Test/dev dependencies
│   ├── data/                    # SQLite database directory (gitignored)
│   ├── uploads/                 # Uploaded file storage (gitignored)
│   ├── app/
│   │   ├── main.py              # FastAPI app entrypoint & middleware
│   │   ├── core/                # Settings, security (JWT/hashing), rate limit, errors
│   │   ├── db/                  # SQLAlchemy engine, SessionLocal, Base, init
│   │   ├── models/              # ORM models (User, Conversation, Message, etc.)
│   │   ├── schemas/             # Pydantic request/response DTOs
│   │   ├── api/                 # API router aggregation & dependencies
│   │   │   └── routes/          # auth, chat, conversations, models, usage, settings, files, jobs, learning, media
│   │   ├── services/            # anthropic_service, model_registry, cost_service, file_service, providers/*
│   │   └── prompts/             # System prompts & templates for all 9 AI modes
│   └── tests/                   # Unit and integration tests
└── frontend/
    ├── .env.example             # Non-secret frontend env template
    ├── index.html
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── main.tsx
        ├── index.css
        ├── App.tsx
        ├── types/               # API & domain TypeScript interfaces
        ├── config/              # Mode configs, sidebar nav, theme defaults
        ├── lib/                 # Fetch/SSE API client, formatters, helpers
        ├── context/             # Theme, Auth, Chat state providers
        ├── hooks/               # Reusable hooks
        ├── components/          # Sidebar, Header, Chat, Modals, Common UI
        └── pages/               # Dashboard, Chat, Usage, Settings, Jobs, Learning, Media, Auth
```

## 3. Database Schema (SQLAlchemy – Implemented in Phase 3)

1. `User`: `id`, `email`, `full_name`, `hashed_password`, `is_active`, `created_at`, `updated_at`
2. `UserSettings`: `id`, `user_id` (FK), `default_model_tier`, `theme`, `monthly_budget_inr`, `block_on_budget_reached`, `max_output_tokens`, `temperature`, `stream_responses`, `updated_at`
3. `AIModel`: `id`, `tier` (`haiku`|`sonnet`|`opus`), `model_id` (from env/config), `display_name`, `description`, `input_price_per_m_usd`, `output_price_per_m_usd`, `max_output_tokens`, `is_enabled`, `updated_at`
4. `Conversation`: `id`, `user_id` (FK), `title`, `mode`, `model_tier`, `is_archived`, `created_at`, `updated_at`
5. `Message`: `id`, `conversation_id` (FK), `role` (`user`|`assistant`|`system`), `content`, `model_id`, `input_tokens`, `output_tokens`, `estimated_cost_usd`, `estimated_cost_inr`, `created_at`
6. `UsageLog`: `id`, `user_id` (FK), `conversation_id` (FK, nullable), `message_id` (FK, nullable), `model_tier`, `model_id`, `input_tokens`, `output_tokens`, `input_price_per_m_usd`, `output_price_per_m_usd`, `usd_to_inr_rate`, `estimated_cost_usd`, `estimated_cost_inr`, `status`, `error_code`, `created_at`
7. `UploadedFile`: `id`, `user_id` (FK), `conversation_id` (FK, nullable), `original_filename`, `stored_filename`, `mime_type`, `size_bytes`, `extracted_text_preview`, `created_at`
8. `JobApplication`: `id`, `user_id` (FK), `company`, `role`, `location`, `job_url`, `salary_range`, `status`, `match_score`, `notes`, `applied_at`, `created_at`, `updated_at`
9. `LearningProgress`: `id`, `user_id` (FK), `topic`, `category`, `difficulty`, `status`, `progress_percent`, `quiz_score`, `notes`, `last_studied_at`, `created_at`, `updated_at`

## 4. AI Modes (9 Modes)

| Mode Key | Sidebar Label | Purpose |
| --- | --- | --- |
| `general` | My AI Assistant | General doubts, research, productivity, planning, writing, translation |
| `coding` | Coding | PHP, Laravel, Python, FastAPI, JS, React, Flutter, HTML/CSS, MySQL, REST APIs, debugging |
| `job_search` | Job Search | JD/resume analysis, skill gaps, interview prep, job tracking, live web search when configured |
| `linkedin` | LinkedIn | Profile optimization, headlines, about section, posts, calendars, outreach messages |
| `learning` | Learning | Daily plans, beginner lessons, exercises, challenges, quizzes, progress tracking |
| `image_generation` | Image Generation | Prompt engineering + configurable external image generation provider |
| `video_generation` | Video Generation | Prompt engineering + provider architecture for Runway & Kling (never pretends Claude renders video) |
| `video_editing` | Video Editing | Workflows, captions, transitions, storyboards, scripts, editing prompts |
| `animation` | Animation | Concepts, storyboards, scene descriptions, scripts, Blender workflows |

## 5. Model Registry & Cost Management Rules

- **No invented model IDs**: `ANTHROPIC_HAIKU_MODEL_ID`, `ANTHROPIC_SONNET_MODEL_ID`, and `ANTHROPIC_OPUS_MODEL_ID` are read from backend environment variables (or explicitly updated via authenticated backend Settings).
- **Separate token pricing**: Input and output tokens are priced independently per model tier in USD per 1M tokens, then converted to INR using configurable `USD_TO_INR_RATE`.
- **Actual API usage**: Token counts are captured from Anthropic API `usage.input_tokens` and `usage.output_tokens` on every response (including streaming final events).
- **Budget thresholds**: Warnings trigger at 70%, 90%, and 100% of the monthly INR budget. When `BLOCK_CALLS_ON_BUDGET_REACHED` is enabled and usage hits 100%, further API calls are blocked server-side.
- **No auto-reload control**: The application never triggers or manages billing auto-reload.

## 6. Security Design

- `ANTHROPIC_API_KEY` and all provider keys live strictly in backend env vars (never sent to frontend, never logged).
- JWT authentication (`Authorization: Bearer <token>`) protects all private routes.
- Password hashing via secure salted algorithm (`argon2` / `bcrypt`).
- Strict Pydantic validation, upload extension/size allowlists, sanitized filenames, path traversal protection.
- In-memory sliding-window rate limiting (replaceable by Redis later).
- Structured error handling that strips sensitive details and secrets from client responses.
