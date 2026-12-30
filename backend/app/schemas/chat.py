"""AI models, conversations, messages, and usage schemas."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.core.config import AIModeKey, ModelTier


class AIModelResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    tier: ModelTier
    model_id: str | None
    display_name: str
    description: str
    input_price_per_m_usd: float
    output_price_per_m_usd: float
    max_output_tokens: int
    is_enabled: bool
    configured: bool


class ConversationCreate(BaseModel):
    title: str = Field(default="New Chat", min_length=1, max_length=200)
    mode: AIModeKey = "general"
    model_tier: ModelTier | None = None


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    mode: AIModeKey | None = None
    model_tier: ModelTier | None = None
    is_archived: bool | None = None


class MessageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str
    role: Literal["user", "assistant", "system"]
    content: str
    model_tier: str | None
    model_id: str | None
    input_tokens: int
    output_tokens: int
    estimated_cost_usd: float
    estimated_cost_inr: float
    created_at: datetime


class ConversationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    mode: str
    model_tier: str
    is_archived: bool
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class ConversationDetailResponse(ConversationResponse):
    messages: list[MessageResponse] = []


class ModelUsageBreakdown(BaseModel):
    tier: str
    model_name: str | None
    requests: int
    input_tokens: int
    output_tokens: int
    cost_usd: float
    cost_inr: float


class DailyUsagePoint(BaseModel):
    date: str
    requests: int
    input_tokens: int
    output_tokens: int
    cost_usd: float
    cost_inr: float


class UsageSummaryResponse(BaseModel):
    month_label: str
    daily_input_tokens: int
    daily_output_tokens: int
    daily_tokens: int
    daily_cost_inr: float
    monthly_input_tokens: int
    monthly_output_tokens: int
    monthly_tokens: int
    monthly_cost_usd: float
    monthly_cost_inr: float
    all_time_requests: int = 0
    all_time_tokens: int = 0
    all_time_cost_usd: float = 0.0
    all_time_cost_inr: float = 0.0
    monthly_budget_inr: float
    usd_to_inr_rate: float
    budget_percent: float
    alert_level: Literal["ok", "warn_70", "warn_90", "limit_100"]
    calls_blocked: bool
    block_on_budget_reached: bool
    model_breakdown: list[ModelUsageBreakdown]


class UsageLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str | None
    message_id: str | None
    model_tier: str
    model_name: str
    input_tokens: int
    output_tokens: int
    input_price_per_m_usd: float
    output_price_per_m_usd: float
    usd_to_inr_rate: float
    estimated_cost_usd: float
    estimated_cost_inr: float
    status: str
    error_code: str | None
    created_at: datetime


class ChatSendRequest(BaseModel):
    conversation_id: str | None = None
    message: str | None = Field(default=None, max_length=32000)
    mode: AIModeKey | None = None
    model_tier: ModelTier | None = None
    max_output_tokens: int | None = Field(default=None, ge=64, le=16384)
    temperature: float | None = Field(default=None, ge=0.0, le=1.0)
    file_ids: list[str] | None = Field(default=None, max_length=5)
    regenerate: bool = False


class ChatSendResponse(BaseModel):
    conversation: ConversationResponse
    user_message: MessageResponse
    assistant_message: MessageResponse
    usage_summary: UsageSummaryResponse
    stop_reason: str | None = None
