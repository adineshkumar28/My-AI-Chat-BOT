"""Database table initialization and configurable model tier seeding."""

from __future__ import annotations

from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session

import app.models  # noqa: F401  Ensure all 9 ORM tables are registered
from app.core.config import ModelTier, get_settings
from app.db.base import Base
from app.models.chat import AIModel

TIERS: tuple[ModelTier, ...] = ("haiku", "sonnet", "opus")


def create_tables(target_engine: Engine) -> None:
    """Create all database tables if they do not yet exist."""
    Base.metadata.create_all(bind=target_engine)


def sync_ai_models_from_env(db: Session) -> None:
    """Seed or update the 3 Claude model tiers strictly from env variables.

    Never invents Anthropic model IDs. Empty env vars remain None / disabled.
    """
    settings = get_settings()
    for tier in TIERS:
        cfg = settings.get_model_env_config(tier)
        model_id = cfg["model_id"]
        existing = db.query(AIModel).filter(AIModel.tier == tier).first()
        if existing is None:
            db.add(
                AIModel(
                    tier=tier,
                    model_id=str(model_id) if model_id else None,
                    display_name=str(cfg["display_name"]),
                    description=str(cfg["description"]),
                    input_price_per_m_usd=float(cfg["input_price_per_m_usd"]),
                    output_price_per_m_usd=float(cfg["output_price_per_m_usd"]),
                    max_output_tokens=settings.default_max_output_tokens,
                    is_enabled=bool(model_id),
                )
            )
        else:
            existing.model_id = str(model_id) if model_id else None
            existing.display_name = str(cfg["display_name"])
            existing.description = str(cfg["description"])
            existing.input_price_per_m_usd = float(cfg["input_price_per_m_usd"])
            existing.output_price_per_m_usd = float(cfg["output_price_per_m_usd"])
            existing.is_enabled = bool(model_id)
    db.commit()


def init_database(target_engine: Engine, db: Session) -> None:
    create_tables(target_engine)
    sync_ai_models_from_env(db)
