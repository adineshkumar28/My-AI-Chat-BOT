"""Application configuration loaded strictly from environment variables.

Secrets (such as ANTHROPIC_API_KEY and JWT_SECRET_KEY) are never hardcoded
and are never returned by public API endpoints.
Model IDs for Haiku, Sonnet, and Opus are left blank until explicitly configured.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
ROOT_DIR = BACKEND_DIR.parent

ModelTier = Literal["haiku", "sonnet", "opus"]
AIModeKey = Literal[
    "general",
    "coding",
    "job_search",
    "linkedin",
    "learning",
    "image_generation",
    "video_generation",
    "video_editing",
    "animation",
]


class Settings(BaseSettings):
    """Central typed settings for the Dinesh AI backend."""

    model_config = SettingsConfigDict(
        env_file=(str(BACKEND_DIR / ".env"), str(ROOT_DIR / ".env")),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "Dinesh AI"
    app_env: Literal["development", "staging", "production", "test"] = "development"
    app_debug: bool = True
    app_host: str = "127.0.0.1"
    app_port: int = 8000
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Database
    database_url: str = "sqlite:///./data/dinesh_ai.db"

    # Security / JWT
    jwt_secret_key: str = Field(default="dev-only-insecure-change-me-in-env")
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = Field(default=1440, ge=5, le=43200)

    # Rate Limiting
    rate_limit_requests_per_minute: int = Field(default=60, ge=1)
    auth_rate_limit_requests_per_minute: int = Field(default=15, ge=1)

    # Anthropic Claude API (BACKEND ONLY)
    anthropic_api_key: str = ""
    anthropic_timeout_seconds: float = Field(default=60.0, gt=0)
    anthropic_max_retries: int = Field(default=2, ge=0, le=5)
    default_max_output_tokens: int = Field(default=2048, ge=64, le=16384)

    # Configurable Claude Model IDs (never invent IDs)
    anthropic_haiku_model_id: str = ""
    anthropic_sonnet_model_id: str = ""
    anthropic_opus_model_id: str = ""
    default_model_tier: ModelTier = "sonnet"

    # Configurable Pricing (USD per 1M tokens) & FX
    usd_to_inr_rate: float = Field(default=85.0, gt=0)
    haiku_input_price_per_m_usd: float = Field(default=0.0, ge=0)
    haiku_output_price_per_m_usd: float = Field(default=0.0, ge=0)
    sonnet_input_price_per_m_usd: float = Field(default=0.0, ge=0)
    sonnet_output_price_per_m_usd: float = Field(default=0.0, ge=0)
    opus_input_price_per_m_usd: float = Field(default=0.0, ge=0)
    opus_output_price_per_m_usd: float = Field(default=0.0, ge=0)

    # Cost Management / Budget (INR)
    default_monthly_budget_inr: float = Field(default=1000.0, ge=0)
    budget_warn_threshold_1: float = Field(default=0.70, gt=0, le=1.0)
    budget_warn_threshold_2: float = Field(default=0.90, gt=0, le=1.0)
    budget_hard_limit_threshold: float = Field(default=1.00, gt=0, le=2.0)
    block_calls_on_budget_reached: bool = True

    # File Uploads
    upload_dir: str = "./uploads"
    max_upload_size_mb: int = Field(default=10, ge=1, le=50)
    allowed_upload_extensions: str = (
        ".txt,.md,.py,.js,.ts,.tsx,.jsx,.php,.json,.csv,.pdf,.html,.css,.sql,.yaml,.yml"
    )

    # External Providers (Phase 10)
    web_search_provider: str = "none"
    web_search_api_key: str = ""
    image_gen_provider: str = "none"
    image_gen_api_key: str = ""
    image_gen_base_url: str = ""
    runway_api_key: str = ""
    runway_base_url: str = ""
    kling_api_key: str = ""
    kling_base_url: str = ""

    @field_validator("anthropic_haiku_model_id", "anthropic_sonnet_model_id", "anthropic_opus_model_id")
    @classmethod
    def strip_model_id(cls, value: str) -> str:
        return value.strip()

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def allowed_extension_list(self) -> list[str]:
        return [
            ext.strip().lower()
            for ext in self.allowed_upload_extensions.split(",")
            if ext.strip()
        ]

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative SQLite paths cleanly against backend/."""
        prefix = "sqlite:///"
        if self.database_url.startswith(prefix) and not self.database_url.startswith("sqlite:///:memory:"):
            raw_path = self.database_url[len(prefix) :]
            db_path = Path(raw_path)
            if not db_path.is_absolute():
                db_path = (BACKEND_DIR / db_path).resolve()
            db_path.parent.mkdir(parents=True, exist_ok=True)
            return f"sqlite:///{db_path.as_posix()}"
        return self.database_url

    @property
    def resolved_upload_dir(self) -> Path:
        up_path = Path(self.upload_dir)
        if not up_path.is_absolute():
            up_path = (BACKEND_DIR / up_path).resolve()
        up_path.mkdir(parents=True, exist_ok=True)
        return up_path

    @property
    def is_anthropic_configured(self) -> bool:
        return bool(self.anthropic_api_key.strip())

    def get_model_env_config(self, tier: ModelTier) -> dict[str, object]:
        mapping: dict[ModelTier, dict[str, object]] = {
            "haiku": {
                "model_id": self.anthropic_haiku_model_id or None,
                "display_name": "Claude Haiku",
                "description": "Fast & economical tier for quick tasks, drafting, and prompt helpers.",
                "input_price_per_m_usd": self.haiku_input_price_per_m_usd,
                "output_price_per_m_usd": self.haiku_output_price_per_m_usd,
            },
            "sonnet": {
                "model_id": self.anthropic_sonnet_model_id or None,
                "display_name": "Claude Sonnet",
                "description": "Balanced default tier for coding, analysis, learning, and everyday work.",
                "input_price_per_m_usd": self.sonnet_input_price_per_m_usd,
                "output_price_per_m_usd": self.sonnet_output_price_per_m_usd,
            },
            "opus": {
                "model_id": self.anthropic_opus_model_id or None,
                "display_name": "Claude Opus",
                "description": "Deep reasoning tier for complex architecture, debugging, and synthesis.",
                "input_price_per_m_usd": self.opus_input_price_per_m_usd,
                "output_price_per_m_usd": self.opus_output_price_per_m_usd,
            },
        }
        return mapping[tier]

    def sensitive_values(self) -> list[str]:
        """Return non-empty secrets to ensure they are scrubbed from error responses."""
        candidates = [
            self.anthropic_api_key,
            self.jwt_secret_key,
            self.web_search_api_key,
            self.image_gen_api_key,
            self.runway_api_key,
            self.kling_api_key,
        ]
        return [c for c in candidates if c and len(c) >= 6]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
