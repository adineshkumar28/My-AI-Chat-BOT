"""Anthropic Claude Messages API integration service.

Design guarantees:
- API key is read strictly from backend environment settings.
- Model IDs are never invented; unconfigured tiers raise ProviderNotConfiguredError.
- Budget limit is enforced before every outbound Claude API call.
- Actual API `usage.input_tokens` and `usage.output_tokens` are captured and logged.
- Separate input/output token pricing in USD is converted to INR via configurable FX.
- All errors are translated safely with secret scrubbing.
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from typing import Any

import anthropic
from fastapi import status
from sqlalchemy.orm import Session

from app.core.config import ModelTier, get_settings
from app.core.errors import AppError, BudgetExceededError, ProviderNotConfiguredError
from app.core.security import scrub_secrets
from app.models.chat import AIModel, Message, UsageLog
from app.models.user import UserSettings
from app.services.usage_service import calculate_cost_usd_inr, get_usage_summary


@dataclass(frozen=True)
class ResolvedModel:
    tier: ModelTier
    model_id: str
    display_name: str
    input_price_per_m_usd: float
    output_price_per_m_usd: float
    max_output_tokens: int


@dataclass(frozen=True)
class ClaudeCallResult:
    text: str
    model_id: str
    model_tier: ModelTier
    input_tokens: int
    output_tokens: int
    stop_reason: str | None
    estimated_cost_usd: float
    estimated_cost_inr: float


def resolve_model_for_chat(db: Session, tier: ModelTier) -> ResolvedModel:
    """Resolve an active, explicitly configured Anthropic model tier."""
    settings = get_settings()
    if not settings.is_anthropic_configured:
        raise ProviderNotConfiguredError(
            "ANTHROPIC_API_KEY is not configured in backend environment variables."
        )

    row = db.query(AIModel).filter(AIModel.tier == tier).first()
    env_cfg = settings.get_model_env_config(tier)
    model_id = (row.model_id if row and row.model_id else None) or env_cfg["model_id"]
    if not model_id or not str(model_id).strip():
        raise ProviderNotConfiguredError(
            f"Model tier '{tier}' has no configured model ID. "
            f"Set ANTHROPIC_{tier.upper()}_MODEL_ID in backend .env."
        )

    in_price = (
        row.input_price_per_m_usd
        if row is not None
        else float(env_cfg["input_price_per_m_usd"])
    )
    out_price = (
        row.output_price_per_m_usd
        if row is not None
        else float(env_cfg["output_price_per_m_usd"])
    )
    max_tokens = row.max_output_tokens if row is not None else settings.default_max_output_tokens
    display_name = row.display_name if row is not None else str(env_cfg["display_name"])

    return ResolvedModel(
        tier=tier,
        model_id=str(model_id).strip(),
        display_name=display_name,
        input_price_per_m_usd=float(in_price),
        output_price_per_m_usd=float(out_price),
        max_output_tokens=int(max_tokens),
    )


def enforce_budget_guard(
    db: Session, user_id: str, user_settings: UserSettings
) -> None:
    """Block outbound Claude calls when the monthly INR budget is reached."""
    summary = get_usage_summary(db, user_id, user_settings)
    if summary.calls_blocked:
        raise BudgetExceededError(
            f"Monthly spending limit reached "
            f"(₹{summary.monthly_cost_inr:.2f} / ₹{summary.monthly_budget_inr:.2f}). "
            "Adjust your budget or disable hard blocking in Settings to continue."
        )


def build_anthropic_messages(
    history: list[Message],
    max_messages: int = 24,
) -> list[dict[str, str]]:
    """Convert stored ORM messages into valid alternating user/assistant turns."""
    relevant = [
        m for m in history if m.role in ("user", "assistant") and m.content and m.content.strip()
    ]
    if max_messages > 0 and len(relevant) > max_messages:
        relevant = relevant[-max_messages:]

    # Anthropic Messages API requires the first turn to be 'user'
    while relevant and relevant[0].role != "user":
        relevant = relevant[1:]

    normalized: list[dict[str, str]] = []
    for msg in relevant:
        if normalized and normalized[-1]["role"] == msg.role:
            normalized[-1]["content"] = f"{normalized[-1]['content']}\n\n{msg.content}"
        else:
            normalized.append({"role": msg.role, "content": msg.content})
    return normalized


def extract_text_from_response(response: Any) -> str:
    """Extract concatenated text from Anthropic Message content blocks."""
    parts: list[str] = []
    for block in getattr(response, "content", []) or []:
        if getattr(block, "type", None) == "text":
            text = getattr(block, "text", "")
            if text:
                parts.append(text)
    return "".join(parts)


def translate_anthropic_error(exc: Exception) -> AppError:
    """Map Anthropic SDK errors to safe AppError responses with scrubbed text."""
    if isinstance(exc, AppError):
        return exc

    if isinstance(exc, anthropic.AuthenticationError):
        return AppError(
            "Anthropic API authentication failed. Verify ANTHROPIC_API_KEY on the backend.",
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="anthropic_auth_error",
        )
    if isinstance(exc, anthropic.PermissionDeniedError):
        return AppError(
            "Anthropic API denied permission for this request or model.",
            status_code=status.HTTP_403_FORBIDDEN,
            error_code="anthropic_permission_denied",
        )
    if isinstance(exc, anthropic.RateLimitError):
        return AppError(
            "Anthropic API rate limit reached. Please retry shortly.",
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            error_code="anthropic_rate_limit",
        )
    if isinstance(exc, anthropic.APITimeoutError):
        return AppError(
            "Anthropic API request timed out. Please try again.",
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            error_code="anthropic_timeout",
        )
    if isinstance(exc, anthropic.APIConnectionError):
        return AppError(
            "Could not connect to the Anthropic API. Check network connectivity.",
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="anthropic_connection_error",
        )
    if isinstance(exc, anthropic.NotFoundError):
        return AppError(
            "Configured Anthropic model ID was not found by the API. Check backend .env.",
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="anthropic_model_not_found",
        )
    if isinstance(exc, anthropic.BadRequestError):
        return AppError(
            scrub_secrets(f"Invalid request sent to Anthropic API: {exc}"),
            status_code=status.HTTP_400_BAD_REQUEST,
            error_code="anthropic_bad_request",
        )
    if isinstance(exc, anthropic.APIStatusError):
        if getattr(exc, "status_code", 500) in (503, 529):
            return AppError(
                "Anthropic API is temporarily overloaded or unavailable. Retry shortly.",
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                error_code="anthropic_overloaded",
            )
        return AppError(
            scrub_secrets(f"Anthropic API error (HTTP {getattr(exc, 'status_code', 'error')})."),
            status_code=status.HTTP_502_BAD_GATEWAY,
            error_code="anthropic_api_error",
        )
    return AppError(
        "Unexpected error while communicating with Anthropic API.",
        status_code=status.HTTP_502_BAD_GATEWAY,
        error_code="anthropic_unexpected_error",
    )


def record_usage_log(
    db: Session,
    *,
    user_id: str,
    conversation_id: str | None,
    message_id: str | None,
    model: ResolvedModel,
    input_tokens: int,
    output_tokens: int,
    status_label: str = "success",
    error_code: str | None = None,
) -> UsageLog:
    settings = get_settings()
    cost_usd, cost_inr = calculate_cost_usd_inr(
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        input_price_per_m_usd=model.input_price_per_m_usd,
        output_price_per_m_usd=model.output_price_per_m_usd,
        usd_to_inr_rate=settings.usd_to_inr_rate,
    )
    entry = UsageLog(
        user_id=user_id,
        conversation_id=conversation_id,
        message_id=message_id,
        model_tier=model.tier,
        model_name=model.model_id,
        input_tokens=max(0, input_tokens),
        output_tokens=max(0, output_tokens),
        input_price_per_m_usd=model.input_price_per_m_usd,
        output_price_per_m_usd=model.output_price_per_m_usd,
        usd_to_inr_rate=settings.usd_to_inr_rate,
        estimated_cost_usd=cost_usd,
        estimated_cost_inr=cost_inr,
        status=status_label,
        error_code=error_code,
    )
    db.add(entry)
    return entry


class AnthropicService:
    """Thin, testable wrapper around Anthropic sync and async Messages clients."""

    def __init__(
        self,
        sync_client_factory: Callable[..., Any] | None = None,
        async_client_factory: Callable[..., Any] | None = None,
    ) -> None:
        self._sync_factory = sync_client_factory or anthropic.Anthropic
        self._async_factory = async_client_factory or anthropic.AsyncAnthropic

    def _build_sync_client(self) -> Any:
        settings = get_settings()
        return self._sync_factory(
            api_key=settings.anthropic_api_key,
            timeout=settings.anthropic_timeout_seconds,
            max_retries=settings.anthropic_max_retries,
        )

    def _build_async_client(self) -> Any:
        settings = get_settings()
        return self._async_factory(
            api_key=settings.anthropic_api_key,
            timeout=settings.anthropic_timeout_seconds,
            max_retries=settings.anthropic_max_retries,
        )

    def create_message(
        self,
        *,
        model: ResolvedModel,
        system_prompt: str,
        messages: list[dict[str, str]],
        max_tokens: int,
        temperature: float,
    ) -> ClaudeCallResult:
        settings = get_settings()
        client = self._build_sync_client()
        try:
            response = client.messages.create(
                model=model.model_id,
                max_tokens=max_tokens,
                temperature=temperature,
                system=system_prompt,
                messages=messages,
            )
        except Exception as exc:
            raise translate_anthropic_error(exc) from exc

        usage = getattr(response, "usage", None)
        input_tokens = int(getattr(usage, "input_tokens", 0) or 0)
        output_tokens = int(getattr(usage, "output_tokens", 0) or 0)
        cost_usd, cost_inr = calculate_cost_usd_inr(
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            input_price_per_m_usd=model.input_price_per_m_usd,
            output_price_per_m_usd=model.output_price_per_m_usd,
            usd_to_inr_rate=settings.usd_to_inr_rate,
        )

        return ClaudeCallResult(
            text=extract_text_from_response(response),
            model_id=getattr(response, "model", None) or model.model_id,
            model_tier=model.tier,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            stop_reason=getattr(response, "stop_reason", None),
            estimated_cost_usd=cost_usd,
            estimated_cost_inr=cost_inr,
        )

    async def stream_message(
        self,
        *,
        model: ResolvedModel,
        system_prompt: str,
        messages: list[dict[str, str]],
        max_tokens: int,
        temperature: float,
    ) -> AsyncIterator[tuple[str, Any]]:
        """Yield ('delta', text) chunks and finally ('final', ClaudeCallResult)."""
        settings = get_settings()
        client = self._build_async_client()
        chunks: list[str] = []
        try:
            async with client.messages.stream(
                model=model.model_id,
                max_tokens=max_tokens,
                temperature=temperature,
                system=system_prompt,
                messages=messages,
            ) as stream:
                async for text_chunk in stream.text_stream:
                    if text_chunk:
                        chunks.append(text_chunk)
                        yield ("delta", text_chunk)
                final_msg = await stream.get_final_message()
        except Exception as exc:
            raise translate_anthropic_error(exc) from exc

        usage = getattr(final_msg, "usage", None)
        input_tokens = int(getattr(usage, "input_tokens", 0) or 0)
        output_tokens = int(getattr(usage, "output_tokens", 0) or 0)
        cost_usd, cost_inr = calculate_cost_usd_inr(
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            input_price_per_m_usd=model.input_price_per_m_usd,
            output_price_per_m_usd=model.output_price_per_m_usd,
            usd_to_inr_rate=settings.usd_to_inr_rate,
        )
        final_text = "".join(chunks) or extract_text_from_response(final_msg)
        yield (
            "final",
            ClaudeCallResult(
                text=final_text,
                model_id=getattr(final_msg, "model", None) or model.model_id,
                model_tier=model.tier,
                input_tokens=input_tokens,
                output_tokens=output_tokens,
                stop_reason=getattr(final_msg, "stop_reason", None),
                estimated_cost_usd=cost_usd,
                estimated_cost_inr=cost_inr,
            ),
        )


_default_anthropic_service = AnthropicService()


def get_anthropic_service() -> AnthropicService:
    """FastAPI dependency returning the Anthropic service (easily overridden in tests)."""
    return _default_anthropic_service
