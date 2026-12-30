"""Anthropic Claude chat routes (non-streaming and SSE streaming)."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, status
from fastapi.responses import StreamingResponse
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_or_create_user_settings
from app.core.config import ModelTier
from app.core.errors import AppError, NotFoundError
from app.core.security import scrub_secrets
from app.db.base import utc_now
from app.db.session import get_db
from app.models.chat import Conversation, Message
from app.models.user import User, UserSettings
from app.models.workspace import UploadedFile
from app.prompts.modes import get_system_prompt
from app.schemas.chat import (
    ChatSendRequest,
    ChatSendResponse,
    ConversationResponse,
    MessageResponse,
)
from app.services.anthropic_service import (
    AnthropicService,
    ResolvedModel,
    build_anthropic_messages,
    enforce_budget_guard,
    get_anthropic_service,
    record_usage_log,
    resolve_model_for_chat,
)
from app.services.file_service import format_attached_files_context
from app.services.usage_service import get_usage_summary

router = APIRouter(prefix="/chat", tags=["chat"])


def _derive_title(text: str) -> str:
    cleaned = " ".join(text.strip().split())
    if not cleaned:
        return "New Chat"
    return f"{cleaned[:56]}…" if len(cleaned) > 56 else cleaned


def _format_sse(event: str, payload: dict[str, object]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, default=str)}\n\n"


def _serialize_conversation(db: Session, conv: Conversation) -> ConversationResponse:
    count = (
        db.query(func.count(Message.id))
        .filter(Message.conversation_id == conv.id)
        .scalar()
        or 0
    )
    return ConversationResponse(
        id=conv.id,
        title=conv.title,
        mode=conv.mode,
        model_tier=conv.model_tier,
        is_archived=conv.is_archived,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=int(count),
    )


def _prepare_chat_turn(
    db: Session,
    user: User,
    user_settings: UserSettings,
    payload: ChatSendRequest,
) -> tuple[Conversation, Message, ResolvedModel, list[dict[str, str]], int, float, str]:
    """Validate request, check budget & model config, persist/select user turn."""
    # Determine target tier before mutating DB so errors stay clean
    existing_conv: Conversation | None = None
    if payload.conversation_id:
        existing_conv = (
            db.query(Conversation)
            .filter(
                Conversation.id == payload.conversation_id,
                Conversation.user_id == user.id,
            )
            .first()
        )
        if existing_conv is None:
            raise NotFoundError("Conversation")

    if payload.regenerate:
        if existing_conv is None:
            raise AppError(
                "conversation_id is required to regenerate a response.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="invalid_regenerate",
            )
    else:
        if not payload.message or not payload.message.strip():
            raise AppError(
                "Message content cannot be empty.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="empty_message",
            )

    tier: ModelTier = (
        payload.model_tier
        or (existing_conv.model_tier if existing_conv else None)  # type: ignore[assignment]
        or user_settings.default_model_tier  # type: ignore[assignment]
    )

    # Validate attached file ownership BEFORE creating conversation/messages
    attached_files: list[UploadedFile] = []
    if payload.file_ids:
        unique_ids = list(dict.fromkeys(payload.file_ids))
        found = (
            db.query(UploadedFile)
            .filter(
                UploadedFile.id.in_(unique_ids),
                UploadedFile.user_id == user.id,
            )
            .all()
        )
        if len(found) != len(unique_ids):
            raise NotFoundError("Uploaded file")
        found_map = {f.id: f for f in found}
        attached_files = [found_map[fid] for fid in unique_ids]

    # Guardrails BEFORE calling Claude or creating new rows
    enforce_budget_guard(db, user.id, user_settings)
    resolved_model = resolve_model_for_chat(db, tier)

    # Create or update conversation
    if existing_conv is None:
        assert payload.message is not None
        conv = Conversation(
            user_id=user.id,
            title=_derive_title(payload.message),
            mode=payload.mode or "general",
            model_tier=resolved_model.tier,
        )
        db.add(conv)
        db.flush()
    else:
        conv = existing_conv
        conv.model_tier = resolved_model.tier
        if payload.mode:
            conv.mode = payload.mode
        conv.updated_at = utc_now()

    for f in attached_files:
        if not f.conversation_id:
            f.conversation_id = conv.id

    if payload.regenerate:
        ordered = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
            .all()
        )
        if ordered and ordered[-1].role == "assistant":
            db.delete(ordered[-1])
            db.flush()
            ordered = ordered[:-1]
        last_user = next((m for m in reversed(ordered) if m.role == "user"), None)
        if last_user is None:
            raise AppError(
                "No user message found to regenerate.",
                status_code=status.HTTP_400_BAD_REQUEST,
                error_code="no_user_message",
            )
        user_msg = last_user
        history = ordered
    else:
        assert payload.message is not None
        user_content = payload.message.strip()
        user_msg = Message(
            conversation_id=conv.id,
            role="user",
            content=user_content,
            model_tier=resolved_model.tier,
        )
        db.add(user_msg)
        db.flush()
        history = (
            db.query(Message)
            .filter(Message.conversation_id == conv.id)
            .order_by(Message.created_at.asc())
            .all()
        )

    db.commit()
    db.refresh(conv)
    db.refresh(user_msg)

    anthropic_messages = build_anthropic_messages(history)

    # Inject attached document context for this turn (and conversation-linked files on follow-up)
    context_files = attached_files
    if not context_files:
        context_files = (
            db.query(UploadedFile)
            .filter(
                UploadedFile.conversation_id == conv.id,
                UploadedFile.user_id == user.id,
            )
            .order_by(UploadedFile.created_at.asc())
            .all()
        )
    file_context_block = format_attached_files_context(context_files)
    if file_context_block and anthropic_messages and anthropic_messages[-1]["role"] == "user":
        anthropic_messages[-1] = {
            "role": "user",
            "content": f"{file_context_block}\n\nUser request:\n{anthropic_messages[-1]['content']}",
        }
    max_tokens = min(
        payload.max_output_tokens or user_settings.max_output_tokens,
        resolved_model.max_output_tokens,
    )
    temperature = (
        payload.temperature
        if payload.temperature is not None
        else user_settings.temperature
    )
    system_prompt = get_system_prompt(conv.mode)
    return conv, user_msg, resolved_model, anthropic_messages, max_tokens, temperature, system_prompt


@router.post("", response_model=ChatSendResponse)
def send_chat_message(
    payload: ChatSendRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    claude: AnthropicService = Depends(get_anthropic_service),
) -> ChatSendResponse:
    user_settings = get_or_create_user_settings(db, current_user)
    conv, user_msg, resolved_model, api_messages, max_tokens, temperature, system_prompt = (
        _prepare_chat_turn(db, current_user, user_settings, payload)
    )

    try:
        result = claude.create_message(
            model=resolved_model,
            system_prompt=system_prompt,
            messages=api_messages,
            max_tokens=max_tokens,
            temperature=temperature,
        )
    except AppError as exc:
        record_usage_log(
            db,
            user_id=current_user.id,
            conversation_id=conv.id,
            message_id=None,
            model=resolved_model,
            input_tokens=0,
            output_tokens=0,
            status_label="error",
            error_code=exc.error_code,
        )
        db.commit()
        raise

    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=result.text,
        model_tier=result.model_tier,
        model_id=result.model_id,
        input_tokens=result.input_tokens,
        output_tokens=result.output_tokens,
        estimated_cost_usd=result.estimated_cost_usd,
        estimated_cost_inr=result.estimated_cost_inr,
    )
    db.add(assistant_msg)
    db.flush()

    record_usage_log(
        db,
        user_id=current_user.id,
        conversation_id=conv.id,
        message_id=assistant_msg.id,
        model=resolved_model,
        input_tokens=result.input_tokens,
        output_tokens=result.output_tokens,
        status_label="success",
    )
    conv.updated_at = utc_now()
    db.commit()
    db.refresh(conv)
    db.refresh(assistant_msg)

    usage_summary = get_usage_summary(db, current_user.id, user_settings)
    return ChatSendResponse(
        conversation=_serialize_conversation(db, conv),
        user_message=MessageResponse.model_validate(user_msg),
        assistant_message=MessageResponse.model_validate(assistant_msg),
        usage_summary=usage_summary,
        stop_reason=result.stop_reason,
    )


@router.post("/stream")
async def stream_chat_message(
    payload: ChatSendRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    claude: AnthropicService = Depends(get_anthropic_service),
) -> StreamingResponse:
    user_settings = get_or_create_user_settings(db, current_user)
    conv, user_msg, resolved_model, api_messages, max_tokens, temperature, system_prompt = (
        _prepare_chat_turn(db, current_user, user_settings, payload)
    )

    async def event_stream() -> AsyncIterator[str]:
        yield _format_sse(
            "meta",
            {
                "conversation": _serialize_conversation(db, conv).model_dump(mode="json"),
                "user_message": MessageResponse.model_validate(user_msg).model_dump(mode="json"),
                "model_tier": resolved_model.tier,
                "model_id": resolved_model.model_id,
            },
        )
        try:
            async for event_type, item in claude.stream_message(
                model=resolved_model,
                system_prompt=system_prompt,
                messages=api_messages,
                max_tokens=max_tokens,
                temperature=temperature,
            ):
                if event_type == "delta":
                    yield _format_sse("delta", {"text": str(item)})
                elif event_type == "final":
                    result = item
                    assistant_msg = Message(
                        conversation_id=conv.id,
                        role="assistant",
                        content=result.text,
                        model_tier=result.model_tier,
                        model_id=result.model_id,
                        input_tokens=result.input_tokens,
                        output_tokens=result.output_tokens,
                        estimated_cost_usd=result.estimated_cost_usd,
                        estimated_cost_inr=result.estimated_cost_inr,
                    )
                    db.add(assistant_msg)
                    db.flush()
                    record_usage_log(
                        db,
                        user_id=current_user.id,
                        conversation_id=conv.id,
                        message_id=assistant_msg.id,
                        model=resolved_model,
                        input_tokens=result.input_tokens,
                        output_tokens=result.output_tokens,
                        status_label="success",
                    )
                    conv.updated_at = utc_now()
                    db.commit()
                    db.refresh(conv)
                    db.refresh(assistant_msg)
                    usage_summary = get_usage_summary(db, current_user.id, user_settings)
                    yield _format_sse(
                        "done",
                        {
                            "conversation": _serialize_conversation(db, conv).model_dump(
                                mode="json"
                            ),
                            "assistant_message": MessageResponse.model_validate(
                                assistant_msg
                            ).model_dump(mode="json"),
                            "usage_summary": usage_summary.model_dump(mode="json"),
                            "stop_reason": result.stop_reason,
                        },
                    )
        except AppError as exc:
            record_usage_log(
                db,
                user_id=current_user.id,
                conversation_id=conv.id,
                message_id=None,
                model=resolved_model,
                input_tokens=0,
                output_tokens=0,
                status_label="error",
                error_code=exc.error_code,
            )
            db.commit()
            yield _format_sse(
                "error",
                {"code": exc.error_code, "message": scrub_secrets(exc.message)},
            )
        except Exception:
            yield _format_sse(
                "error",
                {
                    "code": "stream_error",
                    "message": "An unexpected error occurred while streaming.",
                },
            )

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
