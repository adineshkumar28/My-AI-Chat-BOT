"""Model registry and user settings routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_or_create_user_settings
from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User, UserSettings
from app.prompts.modes import AI_MODES, MODE_CAPABILITIES, MODE_LABELS
from app.schemas.auth import UserSettingsResponse, UserSettingsUpdate
from app.schemas.chat import AIModelResponse
from app.services.model_registry import list_models
from app.services.providers.web_search import is_web_search_configured

router = APIRouter(tags=["models & settings"])


@router.get("/models", response_model=list[AIModelResponse])
def get_available_models(
    _current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AIModelResponse]:
    return list_models(db)


@router.get("/modes")
def get_ai_modes() -> list[dict[str, object]]:
    settings = get_settings()
    image_ready = (
        settings.image_gen_provider.strip().lower() != "none"
        and bool(settings.image_gen_api_key.strip())
    )
    runway_ready = bool(settings.runway_api_key.strip())
    kling_ready = bool(settings.kling_api_key.strip())
    web_search_ready = is_web_search_configured()

    items: list[dict[str, object]] = []
    for key in AI_MODES:
        entry: dict[str, object] = {
            "key": key,
            "label": MODE_LABELS[key],
            "capabilities": MODE_CAPABILITIES.get(key, []),
        }
        if key == "job_search":
            entry["web_search_configured"] = web_search_ready
        elif key == "image_generation":
            entry["image_provider_configured"] = image_ready
            entry["image_provider"] = settings.image_gen_provider
        elif key == "video_generation":
            entry["video_providers"] = {
                "runway_configured": runway_ready,
                "kling_configured": kling_ready,
            }
        items.append(entry)
    return items


def _serialize_settings(row: UserSettings) -> UserSettingsResponse:
    app_settings = get_settings()
    return UserSettingsResponse(
        default_model_tier=row.default_model_tier,  # type: ignore[arg-type]
        theme=row.theme,  # type: ignore[arg-type]
        monthly_budget_inr=row.monthly_budget_inr,
        block_on_budget_reached=row.block_on_budget_reached,
        max_output_tokens=row.max_output_tokens,
        temperature=row.temperature,
        stream_responses=row.stream_responses,
        anthropic_api_configured=app_settings.is_anthropic_configured,
        usd_to_inr_rate=app_settings.usd_to_inr_rate,
        warn_threshold_1=app_settings.budget_warn_threshold_1,
        warn_threshold_2=app_settings.budget_warn_threshold_2,
        hard_limit_threshold=app_settings.budget_hard_limit_threshold,
        updated_at=row.updated_at,
    )


@router.get("/settings", response_model=UserSettingsResponse)
def read_user_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSettingsResponse:
    row = get_or_create_user_settings(db, current_user)
    return _serialize_settings(row)


@router.patch("/settings", response_model=UserSettingsResponse)
def update_user_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserSettingsResponse:
    row = get_or_create_user_settings(db, current_user)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        setattr(row, field, value)
    db.commit()
    db.refresh(row)
    return _serialize_settings(row)
