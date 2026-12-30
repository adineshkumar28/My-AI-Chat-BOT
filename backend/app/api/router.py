"""Aggregate versioned API v1 routers."""

from fastapi import APIRouter

from app.api.routes.auth import router as auth_router
from app.api.routes.chat import router as chat_router
from app.api.routes.conversations import router as conversations_router
from app.api.routes.health import router as health_router
from app.api.routes.media import router as media_router
from app.api.routes.settings import router as settings_router
from app.api.routes.usage import router as usage_router
from app.api.routes.workspace import files_router, jobs_router, learning_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(settings_router)
api_router.include_router(chat_router)
api_router.include_router(conversations_router)
api_router.include_router(usage_router)
api_router.include_router(jobs_router)
api_router.include_router(learning_router)
api_router.include_router(files_router)
api_router.include_router(media_router)
