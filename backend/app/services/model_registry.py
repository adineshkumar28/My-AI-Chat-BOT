"""Model registry helpers reading strictly from DB synced with environment config."""

from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.config import ModelTier, get_settings
from app.models.chat import AIModel
from app.schemas.chat import AIModelResponse

TIER_ORDER: dict[str, int] = {"haiku": 0, "sonnet": 1, "opus": 2}


def list_models(db: Session) -> list[AIModelResponse]:
    settings = get_settings()
    rows = db.query(AIModel).all()
    rows.sort(key=lambda r: TIER_ORDER.get(r.tier, 99))
    return [
        AIModelResponse(
            id=row.id,
            tier=row.tier,  # type: ignore[arg-type]
            model_id=row.model_id,
            display_name=row.display_name,
            description=row.description,
            input_price_per_m_usd=row.input_price_per_m_usd,
            output_price_per_m_usd=row.output_price_per_m_usd,
            max_output_tokens=row.max_output_tokens,
            is_enabled=row.is_enabled,
            configured=bool(row.model_id) and settings.is_anthropic_configured,
        )
        for row in rows
    ]


def get_model_by_tier(db: Session, tier: ModelTier) -> AIModel | None:
    return db.query(AIModel).filter(AIModel.tier == tier).first()
