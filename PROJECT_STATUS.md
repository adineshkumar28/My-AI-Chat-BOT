# Dinesh AI – Project Status

Last updated: 2026-12-30

## Environment Summary

| Component | Detected Version | Notes |
| --- | --- | --- |
| OS | Windows (PowerShell 5.1) | ExecutionPolicy is `Undefined` (use `npm.cmd` / `npx.cmd` in PS) |
| Node.js | `v26.15.1` | Ready |
| npm | `11.21.3` (`npm.cmd`) | Ready |
| Python | `3.15.3` | Ready (note: verify wheel compatibility during backend install) |
| pip | `26.3` | Ready |
| SQLite | `3.53.4` | Ready |
| Git | `2.56.1.windows.2` | Ready |

## Phase Tracker

| Phase | Description | Status | Verification |
| --- | --- | --- | --- |
| Phase 1 | Project architecture and setup | Completed | 5/5 structure tests passed |
| Phase 2 | Frontend dashboard and responsive UI | Completed (Build Verified) | `tsc --noEmit` & `vite build` passed; secret scan clean; browser visual check blocked by subagent quota |
| Phase 3 | FastAPI backend | Completed | 14/14 pytest passed (0 warnings), live uvicorn `/health` smoke test passed, all 9 ORM tables verified |
| Phase 4 | Anthropic Claude API integration | Completed | 21/21 pytest passed (0 warnings) — non-streaming, SSE streaming, model switching, regenerate, budget guard, error/secret scrubbing |
| Phase 5 | Chat interface and conversation history | Completed | `tsc --noEmit` & `vite build` passed; 22/22 pytest passed (0 warnings); secret scan clean |
| Phase 6 | AI modes (9 modes + prompts + trackers) | Completed | `tsc --noEmit` & `vite build` passed; 24/24 pytest passed (0 warnings) |
| Phase 7 | Token usage and cost management | Completed | 25/25 pytest passed (0 warnings), `tsc --noEmit` & `vite build` passed |
| Phase 8 | Authentication and security | Completed | 31/31 pytest passed (0 warnings), `tsc --noEmit` & `vite build` passed, secret audit clean |
| Phase 9 | File upload and document analysis | Completed | 33/33 pytest passed (0 warnings), `tsc --noEmit` & `vite build` passed |
| Phase 10 | External image and video provider integrations | Completed | 35/35 pytest passed (0 warnings), `tsc --noEmit` & `vite build` passed |
| Phase 11 | Testing and bug fixing | Completed | 35/35 pytest passed (0 warnings), `tsc --noEmit` & chunked `vite build` passed (0 chunk warnings), secret audit clean |
| Phase 12 | Final deployment documentation | Completed | `README.md`, `docs/DEPLOYMENT.md`, and `PROJECT_STATUS.md` finalized |

## Phase 1 Checklist

- [x] Inspect workspace and development environment
- [x] Create `.gitignore` protecting secrets, DBs, uploads, build outputs
- [x] Create backend `.env.example` (no secrets, no invented model IDs, configurable pricing & budgets)
- [x] Create `frontend/.env.example` (non-secret vars only)
- [x] Create `docs/ARCHITECTURE.md`
- [x] Create `README.md` and `PROJECT_STATUS.md`
- [x] Scaffold `backend/` directory layout, `pyproject.toml`, `requirements.txt`, `requirements-dev.txt`, and Phase 1 structure test
- [x] Scaffold `frontend/` directory layout
- [x] Run Phase 1 verification (`unittest`: 5/5 passed, no leaked secrets, no invented model IDs)

## Phase 2 Checklist

- [x] Configure React 18, TypeScript, Vite 6, Tailwind CSS 3, Lucide React, `react-markdown`, `remark-gfm`, `rehype-highlight`, `highlight.js`
- [x] Implement dark / light / system theme switching via CSS variables and `ThemeContext`
- [x] Build responsive Sidebar (New Chat, Search Chats, all 9 AI modes, Chat History, Monthly Budget bar, Settings, theme toggle)
- [x] Build Header with mobile drawer trigger, backend reachability indicator, and Model Selector (no invented model IDs)
- [x] Build DashboardHome with welcome header, capability pills, large ChatComposer, 4 Suggested Tasks cards per mode, Recent Conversations, and external-provider notices
- [x] Build ChatMessageBubble with Markdown rendering, syntax-highlighted code blocks, Copy button, Regenerate action, attachment chips, and token/cost badge slot
- [x] Build ChatHistoryPage (search + mode filter), UsagePage (KPIs, 70%/90%/100% budget bar, model-wise breakdown table), and SettingsPage (API security notice, model tier selector, INR budget & hard block, theme, chat preferences)
- [x] Run `tsc --noEmit` and `vite build` (0 errors; note Vite >500 kB chunk warning from `highlight.js` languages — queued for Phase 11 optimization)
- [x] Scan `frontend/src` and `frontend/dist` for leaked secrets (clean)
- [ ] Visual browser QA (blocked: browser subagent `flash` model hit `429 RESOURCE_EXHAUSTED` quota)

## Phase 3 Checklist

- [x] Create `backend/.venv` and install all dependencies on Python 3.15.3 (native wheels succeeded: FastAPI 0.170.4, Anthropic 2.25.0, SQLAlchemy 2.1.10, Pydantic 2.14.4, PyJWT 2.15.1, Argon2-cffi 25.1.0, pypdf 7.4.2, pytest 9.2.0)
- [x] Implement `app/core/config.py` (env-only secrets, blank model IDs, configurable pricing/FX/budget thresholds), `app/core/security.py` (Argon2 + JWT + secret scrubber), `app/core/errors.py` (safe JSON error handlers)
- [x] Implement SQLAlchemy 2.0 DB layer with SQLite `PRAGMA foreign_keys=ON` and all 9 ORM models (`User`, `UserSettings`, `AIModel`, `Conversation`, `Message`, `UsageLog`, `UploadedFile`, `JobApplication`, `LearningProgress`)
- [x] Seed `AIModel` tiers (`haiku`, `sonnet`, `opus`) strictly from env vars without inventing model IDs
- [x] Build Pydantic v2 schemas, `model_registry.py`, and `usage_service.py` (separate input/output pricing + 70%/90%/100% budget thresholds + auto-block flag)
- [x] Build FastAPI app (`app/main.py`) with CORS, lifespan DB init, and routes: `/health`, `/api/v1/auth/*`, `/api/v1/models`, `/api/v1/modes`, `/api/v1/settings`, `/api/v1/conversations/*`, `/api/v1/usage/*`, `/api/v1/jobs/*`, `/api/v1/learning/*`, `/api/v1/files`
- [x] Write and run `tests/test_backend_api.py` (14/14 passed, 29 subtests, 0 warnings)
- [x] Verify live `uvicorn` startup (`/health` 200 OK, SQLite DB created, `/api/v1/modes` returned 9 modes) and secret scan (clean)

## Phase 4 Checklist

- [x] Inspect installed `anthropic` SDK (`2.25.0`) signatures and exception hierarchy
- [x] Implement `app/services/anthropic_service.py` (env-only API key, zero invented model IDs, role-coalescing context builder, pre-flight budget guard, sync + async streaming Messages API, separate input/output cost math, `UsageLog` recording, secret-scrubbed error mapping)
- [x] Add baseline system prompts for all 9 AI modes in `app/prompts/modes.py` (honest rules: no fabricated vacancies, no pretending Claude renders images/video)
- [x] Add `ChatSendRequest` and `ChatSendResponse` schemas in `app/schemas/chat.py`
- [x] Build `POST /api/v1/chat` and `POST /api/v1/chat/stream` (SSE: `meta`, `delta`, `done`, `error`) with `regenerate` support and pre-flight validation/budget checks
- [x] Write and run `tests/test_claude_integration.py` (21/21 total tests passed, 29 subtests, 0 warnings)

## Phase 5 Checklist

- [x] Build typed API client + `fetch`/`ReadableStream` SSE streamer with `AbortController` support in `frontend/src/lib/api.ts`
- [x] Create `AuthContext` and `AuthScreen` (JWT sign-in / create account, Argon2 backend, backend status badge)
- [x] Upgrade `Sidebar` (signed-in account + sign out, inline rename, delete, live server search, live budget bar) and `Header` (live Claude readiness + budget warning pill)
- [x] Upgrade `ChatMessageBubble` (streaming cursor, real `modelId`, token/cost badges, error code badges) and `ChatHistoryPage` (inline rename, message counts)
- [x] Upgrade `SettingsPage` (live `PATCH /api/v1/settings` with save indicator + server API status) and `UsagePage` (real backend `usage` log notice)
- [x] Wire `App.tsx` end-to-end: SSE streaming chat, non-streaming fallback, Stop generation, Regenerate, Rename, Delete, debounced search, budget-blocked banner
- [x] Enhance backend conversation search (`GET /api/v1/conversations?search=...`) to match both titles and message contents via SQLAlchemy `EXISTS`
- [x] Verify frontend `tsc --noEmit` + `vite build` (0 errors) and backend `pytest` (22/22 passed, 29 subtests, 0 warnings)

## Phase 6 Checklist

- [x] Upgrade specialized system prompts and capability lists for all 9 AI modes in `backend/app/prompts/modes.py` (with explicit honesty rules for Job Search and Runway/Kling/Image modes)
- [x] Add configurable web search boundary `backend/app/services/providers/web_search.py` and `GET /api/v1/jobs/search` (returns `503` when unconfigured; never fabricates vacancies)
- [x] Enrich `GET /api/v1/modes` with `capabilities`, `web_search_configured`, `image_provider_configured`, and `video_providers` booleans (zero secrets exposed)
- [x] Add typed Jobs & Learning CRUD API helpers in `frontend/src/lib/api.ts` and types in `frontend/src/types/index.ts`
- [x] Build `frontend/src/components/ModeToolsPanel.tsx` workbench: real SQLite Job Applications Tracker + Live Search trigger, real SQLite Learning Progress Tracker + Quiz shortcut, and structured prompt builders for Coding, LinkedIn, Image Gen, Video Gen (Runway/Kling), Video Editing, Animation, and General
- [x] Integrate `ModeToolsPanel` into `DashboardHome.tsx`
- [x] Add `backend/tests/test_phase6_modes.py` and verify: **24/24 pytest passed (29 subtests, 0 warnings)** + frontend `tsc --noEmit` and `vite build` passed (0 errors)

## Phase 7 Checklist

- [x] Add `month` (`YYYY-MM`) query filtering and `all_time_*` KPI fields to `GET /api/v1/usage/summary`
- [x] Add `GET /api/v1/usage/daily?month=YYYY-MM` day-by-day input/output token and USD/INR series endpoint
- [x] Add `GET /api/v1/usage/export?month=YYYY-MM` CSV download endpoint with user isolation and formula-injection neutralization
- [x] Upgrade `UsagePage.tsx` with month picker, Refresh, CSV download, 5 KPI cards (incl. Today & All-Time), 70%/90%/100% budget bar, daily stacked input/output bar chart, model-wise breakdown table, and filterable request ledger table
- [x] Add `backend/tests/test_phase7_usage.py` verifying month isolation, `warn_90` threshold, daily aggregation, invalid month `400`, CSV formula escaping, and cross-user isolation
- [x] Verify **25/25 pytest passed (29 subtests, 0 warnings)** + frontend `tsc --noEmit` & `vite build` passed (0 errors)

## Phase 8 Checklist

- [x] Implement thread-safe sliding-window `RateLimitMiddleware` (`backend/app/core/rate_limit.py`) with separate `/api/v1/auth/*` and `/api/*` buckets returning HTTP `429` + `Retry-After`
- [x] Implement `SecurityHeadersMiddleware`, `SecretScrubbingLogFilter`, and `validate_production_security` fail-fast guard (`backend/app/core/security_headers.py`)
- [x] Enforce stronger password policy (≥8 chars, letter + digit) and add `POST /api/v1/auth/change-password` and `POST /api/v1/auth/logout`
- [x] Add Change Password card in `frontend/src/pages/SettingsPage.tsx` + `changePasswordApi` helper
- [x] Add `backend/tests/conftest.py` (resets rate limiter per test) and `backend/tests/test_phase8_security.py`
- [x] Verify **31/31 pytest passed (0 warnings on re-run)**, frontend `tsc --noEmit` & `vite build` passed (0 errors), and secret audit clean across `backend/app`, `frontend/src`, and `frontend/dist`

## Phase 9 Checklist

- [x] Implement `backend/app/services/file_service.py` (extension allowlist, max upload size, path traversal sanitization, UUID storage, binary null-byte rejection, encrypted/invalid PDF handling, `pypdf` extraction, and `<attached_document>` context wrapping)
- [x] Add `POST /api/v1/files/upload`, `GET /api/v1/files/{file_id}`, and `DELETE /api/v1/files/{file_id}` in `backend/app/api/routes/workspace.py`
- [x] Inject attached document context into `POST /api/v1/chat` and `POST /api/v1/chat/stream` via `file_ids` and conversation-linked files
- [x] Wire live multipart upload & delete into `ChatComposer.tsx`, `api.ts`, and `App.tsx`
- [x] Add `backend/tests/test_phase9_files.py` and verify **33/33 pytest passed (29 subtests, 0 warnings)** + frontend `tsc --noEmit` & `vite build` passed (0 errors)

## Phase 10 Checklist

- [x] Implement `backend/app/services/providers/media_providers.py` (configurable external image API + Runway & Kling video provider adapters, honest `503` when unconfigured, secret-scrubbed HTTP error mapping)
- [x] Create `backend/app/api/routes/media.py` (`GET /api/v1/media/providers`, `POST /api/v1/media/image`, `POST /api/v1/media/video`) and register in `router.py`
- [x] Wire `generateImageApi` and `generateVideoApi` into `frontend/src/lib/api.ts` and `ModeToolsPanel.tsx`
- [x] Add `backend/tests/test_phase10_media.py` and verify **35/35 pytest passed (29 subtests, 0 warnings)** + frontend `tsc --noEmit` & `vite build` passed (0 errors)

## Phase 11 Checklist

- [x] Configure `build.rollupOptions.output.manualChunks` in `frontend/vite.config.ts` (`react_vendor`, `markdown_vendor`, `icons_vendor`), eliminating the >500 kB chunk warning (`index` 131.87 kB)
- [x] Run full frontend `tsc --noEmit` + `vite build` (0 errors, 0 warnings)
- [x] Run full backend `pytest` suite (**35/35 passed, 29 subtests, 0 warnings**)
- [x] Run full secret audit across `backend/app`, `frontend/src`, and `frontend/dist` (clean)

## Phase 12 Checklist

- [x] Update `README.md` with complete local setup, configuration, run, and test instructions
- [x] Create `docs/DEPLOYMENT.md` covering production guards, SQLite-to-PostgreSQL migration, reverse proxy/SSE buffering, and cost/security operations
- [x] Finalize `PROJECT_STATUS.md` with all 12 phases completed

## Key Architectural Decisions

1. **Zero invented model IDs:** All Anthropic model IDs (`haiku`, `sonnet`, `opus`) are configured strictly via environment variables / backend settings.
2. **Backend-only secrets:** Frontend never receives `ANTHROPIC_API_KEY` or external provider API keys.
3. **Configurable token pricing:** Input and output prices per 1M tokens are tracked separately per model tier in USD and converted to INR using configurable `USD_TO_INR_RATE`.
4. **Sequential phase delivery:** Each phase is built, tested, and verified before starting the next.
5. **No fake media generation:** Video/Image generation modes craft prompts and integrate with configurable external providers (Runway, Kling, configurable image API); Claude is never misrepresented as generating video/images directly.
