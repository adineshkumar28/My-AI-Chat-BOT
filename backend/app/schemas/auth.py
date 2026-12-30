"""Authentication and user DTO schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

ModelTierSchema = Literal["haiku", "sonnet", "opus"]
ThemeSchema = Literal["light", "dark", "system"]


def _validate_strong_password(value: str) -> str:
    if not any(ch.isalpha() for ch in value):
        raise ValueError("Password must include at least one letter.")
    if not any(ch.isdigit() for ch in value):
        raise ValueError("Password must include at least one number.")
    return value


class UserRegisterRequest(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def check_password_strength(cls, value: str) -> str:
        return _validate_strong_password(value)


class UserLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)

    @field_validator("new_password")
    @classmethod
    def check_new_password_strength(cls, value: str) -> str:
        return _validate_strong_password(value)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: EmailStr
    full_name: str
    is_active: bool
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserResponse


class UserSettingsResponse(BaseModel):
    default_model_tier: ModelTierSchema
    theme: ThemeSchema
    monthly_budget_inr: float
    block_on_budget_reached: bool
    max_output_tokens: int
    temperature: float
    stream_responses: bool
    anthropic_api_configured: bool
    usd_to_inr_rate: float
    warn_threshold_1: float
    warn_threshold_2: float
    hard_limit_threshold: float
    updated_at: datetime


class UserSettingsUpdate(BaseModel):
    default_model_tier: ModelTierSchema | None = None
    theme: ThemeSchema | None = None
    monthly_budget_inr: float | None = Field(default=None, ge=0, le=10_000_000)
    block_on_budget_reached: bool | None = None
    max_output_tokens: int | None = Field(default=None, ge=64, le=16384)
    temperature: float | None = Field(default=None, ge=0.0, le=1.0)
    stream_responses: bool | None = None
