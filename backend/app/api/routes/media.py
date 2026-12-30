"""External image and video generation routes."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app.api.deps import get_current_user
from app.models.user import User
from app.services.providers.media_providers import (
    VideoProviderName,
    generate_external_image,
    generate_external_video,
    get_media_provider_status,
)

router = APIRouter(prefix="/media", tags=["media"])


class ImageGenerateRequest(BaseModel):
    prompt: str = Field(min_length=3, max_length=4000)
    negative_prompt: str | None = Field(default=None, max_length=1000)
    aspect_ratio: Literal["16:9", "1:1", "9:16", "4:5"] = "16:9"


class VideoGenerateRequest(BaseModel):
    provider: VideoProviderName = "runway"
    prompt: str = Field(min_length=3, max_length=4000)
    duration_seconds: int = Field(default=5, ge=2, le=15)


@router.get("/providers")
def read_media_providers(_current_user: User = Depends(get_current_user)) -> dict[str, object]:
    return get_media_provider_status()


@router.post("/image")
async def create_image(
    payload: ImageGenerateRequest,
    _current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    result = await generate_external_image(
        prompt=payload.prompt.strip(),
        negative_prompt=payload.negative_prompt.strip() if payload.negative_prompt else None,
        aspect_ratio=payload.aspect_ratio,
    )
    return result.__dict__


@router.post("/video")
async def create_video(
    payload: VideoGenerateRequest,
    _current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    result = await generate_external_video(
        provider=payload.provider,
        prompt=payload.prompt.strip(),
        duration_seconds=payload.duration_seconds,
    )
    return result.__dict__
