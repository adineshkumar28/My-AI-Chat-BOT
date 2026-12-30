"""Schemas for uploaded files, job applications, and learning progress."""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

JobStatus = Literal["saved", "applied", "interview", "offer", "rejected", "withdrawn"]
DifficultyLevel = Literal["beginner", "intermediate", "advanced"]
LearningStatus = Literal["not_started", "in_progress", "completed"]


class UploadedFileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    conversation_id: str | None
    original_filename: str
    mime_type: str
    size_bytes: int
    extracted_text_preview: str | None
    created_at: datetime


class JobApplicationCreate(BaseModel):
    company: str = Field(min_length=1, max_length=160)
    role: str = Field(min_length=1, max_length=160)
    location: str | None = Field(default=None, max_length=160)
    job_url: str | None = Field(default=None, max_length=500)
    salary_range: str | None = Field(default=None, max_length=120)
    status: JobStatus = "saved"
    match_score: float | None = Field(default=None, ge=0, le=100)
    notes: str | None = None
    applied_at: datetime | None = None


class JobApplicationUpdate(BaseModel):
    company: str | None = Field(default=None, min_length=1, max_length=160)
    role: str | None = Field(default=None, min_length=1, max_length=160)
    location: str | None = Field(default=None, max_length=160)
    job_url: str | None = Field(default=None, max_length=500)
    salary_range: str | None = Field(default=None, max_length=120)
    status: JobStatus | None = None
    match_score: float | None = Field(default=None, ge=0, le=100)
    notes: str | None = None
    applied_at: datetime | None = None


class JobApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    company: str
    role: str
    location: str | None
    job_url: str | None
    salary_range: str | None
    status: str
    match_score: float | None
    notes: str | None
    applied_at: datetime | None
    created_at: datetime
    updated_at: datetime


class LearningProgressCreate(BaseModel):
    topic: str = Field(min_length=1, max_length=180)
    category: str = Field(default="General", min_length=1, max_length=80)
    difficulty: DifficultyLevel = "beginner"
    status: LearningStatus = "not_started"
    progress_percent: int = Field(default=0, ge=0, le=100)
    quiz_score: float | None = Field(default=None, ge=0, le=100)
    notes: str | None = None


class LearningProgressUpdate(BaseModel):
    topic: str | None = Field(default=None, min_length=1, max_length=180)
    category: str | None = Field(default=None, min_length=1, max_length=80)
    difficulty: DifficultyLevel | None = None
    status: LearningStatus | None = None
    progress_percent: int | None = Field(default=None, ge=0, le=100)
    quiz_score: float | None = Field(default=None, ge=0, le=100)
    notes: str | None = None
    last_studied_at: datetime | None = None


class LearningProgressResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    topic: str
    category: str
    difficulty: str
    status: str
    progress_percent: int
    quiz_score: float | None
    notes: str | None
    last_studied_at: datetime | None
    created_at: datetime
    updated_at: datetime
