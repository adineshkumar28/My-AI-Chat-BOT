"""Conversation and message history CRUD routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import exists, func, or_
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_or_create_user_settings
from app.core.errors import NotFoundError
from app.db.session import get_db
from app.models.chat import Conversation, Message
from app.models.user import User
from app.schemas.chat import (
    ConversationCreate,
    ConversationDetailResponse,
    ConversationResponse,
    ConversationUpdate,
    MessageResponse,
)

router = APIRouter(prefix="/conversations", tags=["conversations"])


def _get_user_conversation(db: Session, user_id: str, conversation_id: str) -> Conversation:
    conv = (
        db.query(Conversation)
        .filter(Conversation.id == conversation_id, Conversation.user_id == user_id)
        .first()
    )
    if conv is None:
        raise NotFoundError("Conversation")
    return conv


@router.get("", response_model=list[ConversationResponse])
def list_conversations(
    mode: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    include_archived: bool = Query(default=False),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ConversationResponse]:
    query = db.query(Conversation).filter(Conversation.user_id == current_user.id)
    if not include_archived:
        query = query.filter(Conversation.is_archived.is_(False))
    if mode:
        query = query.filter(Conversation.mode == mode)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        has_matching_msg = exists().where(
            Message.conversation_id == Conversation.id,
            Message.content.ilike(pattern),
        )
        query = query.filter(or_(Conversation.title.ilike(pattern), has_matching_msg))

    rows = (
        query.order_by(Conversation.updated_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    conv_ids = [c.id for c in rows]
    counts: dict[str, int] = {}
    if conv_ids:
        count_rows = (
            db.query(Message.conversation_id, func.count(Message.id))
            .filter(Message.conversation_id.in_(conv_ids))
            .group_by(Message.conversation_id)
            .all()
        )
        counts = {cid: int(cnt) for cid, cnt in count_rows}

    return [
        ConversationResponse(
            id=c.id,
            title=c.title,
            mode=c.mode,
            model_tier=c.model_tier,
            is_archived=c.is_archived,
            created_at=c.created_at,
            updated_at=c.updated_at,
            message_count=counts.get(c.id, 0),
        )
        for c in rows
    ]


@router.post("", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationResponse:
    user_settings = get_or_create_user_settings(db, current_user)
    conv = Conversation(
        user_id=current_user.id,
        title=payload.title.strip(),
        mode=payload.mode,
        model_tier=payload.model_tier or user_settings.default_model_tier,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationResponse(
        id=conv.id,
        title=conv.title,
        mode=conv.mode,
        model_tier=conv.model_tier,
        is_archived=conv.is_archived,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=0,
    )


@router.get("/{conversation_id}", response_model=ConversationDetailResponse)
def get_conversation_detail(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationDetailResponse:
    conv = _get_user_conversation(db, current_user.id, conversation_id)
    messages = [MessageResponse.model_validate(m) for m in conv.messages]
    return ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        mode=conv.mode,
        model_tier=conv.model_tier,
        is_archived=conv.is_archived,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        message_count=len(messages),
        messages=messages,
    )


@router.get("/{conversation_id}/messages", response_model=list[MessageResponse])
def get_conversation_messages(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MessageResponse]:
    conv = _get_user_conversation(db, current_user.id, conversation_id)
    return [MessageResponse.model_validate(m) for m in conv.messages]


@router.patch("/{conversation_id}", response_model=ConversationResponse)
def update_conversation(
    conversation_id: str,
    payload: ConversationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ConversationResponse:
    conv = _get_user_conversation(db, current_user.id, conversation_id)
    updates = payload.model_dump(exclude_unset=True)
    if "title" in updates and isinstance(updates["title"], str):
        updates["title"] = updates["title"].strip()
    for field, value in updates.items():
        setattr(conv, field, value)
    db.commit()
    db.refresh(conv)
    msg_count = (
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
        message_count=int(msg_count),
    )


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    conv = _get_user_conversation(db, current_user.id, conversation_id)
    db.delete(conv)
    db.commit()
