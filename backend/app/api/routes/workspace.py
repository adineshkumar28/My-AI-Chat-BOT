"""Job applications, learning progress, and uploaded file metadata routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.errors import NotFoundError
from app.db.session import get_db
from app.models.chat import Conversation
from app.models.user import User
from app.models.workspace import JobApplication, LearningProgress, UploadedFile
from app.schemas.workspace import (
    JobApplicationCreate,
    JobApplicationResponse,
    JobApplicationUpdate,
    LearningProgressCreate,
    LearningProgressResponse,
    LearningProgressUpdate,
    UploadedFileResponse,
)
from app.services.file_service import delete_uploaded_file, save_uploaded_file
from app.services.providers.web_search import search_job_listings

jobs_router = APIRouter(prefix="/jobs", tags=["jobs"])
learning_router = APIRouter(prefix="/learning", tags=["learning"])
files_router = APIRouter(prefix="/files", tags=["files"])


# --- Live Job Search Boundary (never fabricates vacancies) ---


@jobs_router.get("/search")
def search_live_jobs(
    query: str = Query(min_length=2, max_length=200),
    location: str | None = Query(default=None, max_length=120),
    _current_user: User = Depends(get_current_user),
) -> dict[str, object]:
    results = search_job_listings(query=query, location=location)
    return {
        "query": query,
        "location": location,
        "results": [r.__dict__ for r in results],
    }


# --- Job Applications ---


@jobs_router.get("", response_model=list[JobApplicationResponse])
def list_job_applications(
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[JobApplicationResponse]:
    query = db.query(JobApplication).filter(JobApplication.user_id == current_user.id)
    if status_filter:
        query = query.filter(JobApplication.status == status_filter)
    rows = query.order_by(JobApplication.updated_at.desc()).all()
    return [JobApplicationResponse.model_validate(row) for row in rows]


@jobs_router.post("", response_model=JobApplicationResponse, status_code=status.HTTP_201_CREATED)
def create_job_application(
    payload: JobApplicationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JobApplicationResponse:
    job = JobApplication(user_id=current_user.id, **payload.model_dump())
    db.add(job)
    db.commit()
    db.refresh(job)
    return JobApplicationResponse.model_validate(job)


@jobs_router.patch("/{job_id}", response_model=JobApplicationResponse)
def update_job_application(
    job_id: str,
    payload: JobApplicationUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> JobApplicationResponse:
    job = (
        db.query(JobApplication)
        .filter(JobApplication.id == job_id, JobApplication.user_id == current_user.id)
        .first()
    )
    if job is None:
        raise NotFoundError("Job application")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(job, field, value)
    db.commit()
    db.refresh(job)
    return JobApplicationResponse.model_validate(job)


@jobs_router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job_application(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    job = (
        db.query(JobApplication)
        .filter(JobApplication.id == job_id, JobApplication.user_id == current_user.id)
        .first()
    )
    if job is None:
        raise NotFoundError("Job application")
    db.delete(job)
    db.commit()


# --- Learning Progress ---


@learning_router.get("", response_model=list[LearningProgressResponse])
def list_learning_progress(
    category: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[LearningProgressResponse]:
    query = db.query(LearningProgress).filter(LearningProgress.user_id == current_user.id)
    if category:
        query = query.filter(LearningProgress.category == category)
    if status_filter:
        query = query.filter(LearningProgress.status == status_filter)
    rows = query.order_by(LearningProgress.updated_at.desc()).all()
    return [LearningProgressResponse.model_validate(row) for row in rows]


@learning_router.post(
    "", response_model=LearningProgressResponse, status_code=status.HTTP_201_CREATED
)
def create_learning_progress(
    payload: LearningProgressCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LearningProgressResponse:
    item = LearningProgress(user_id=current_user.id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return LearningProgressResponse.model_validate(item)


@learning_router.patch("/{item_id}", response_model=LearningProgressResponse)
def update_learning_progress(
    item_id: str,
    payload: LearningProgressUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> LearningProgressResponse:
    item = (
        db.query(LearningProgress)
        .filter(LearningProgress.id == item_id, LearningProgress.user_id == current_user.id)
        .first()
    )
    if item is None:
        raise NotFoundError("Learning progress item")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)
    db.commit()
    db.refresh(item)
    return LearningProgressResponse.model_validate(item)


@learning_router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_learning_progress(
    item_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    item = (
        db.query(LearningProgress)
        .filter(LearningProgress.id == item_id, LearningProgress.user_id == current_user.id)
        .first()
    )
    if item is None:
        raise NotFoundError("Learning progress item")
    db.delete(item)
    db.commit()


# --- Uploaded Files (Upload, Extraction, Metadata & Deletion) ---


@files_router.get("", response_model=list[UploadedFileResponse])
def list_uploaded_files(
    conversation_id: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UploadedFileResponse]:
    query = db.query(UploadedFile).filter(UploadedFile.user_id == current_user.id)
    if conversation_id:
        query = query.filter(UploadedFile.conversation_id == conversation_id)
    rows = query.order_by(UploadedFile.created_at.desc()).all()
    return [UploadedFileResponse.model_validate(row) for row in rows]


@files_router.post(
    "/upload", response_model=UploadedFileResponse, status_code=status.HTTP_201_CREATED
)
async def upload_file(
    file: UploadFile = File(...),
    conversation_id: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UploadedFileResponse:
    if conversation_id:
        conv = (
            db.query(Conversation)
            .filter(
                Conversation.id == conversation_id,
                Conversation.user_id == current_user.id,
            )
            .first()
        )
        if conv is None:
            raise NotFoundError("Conversation")

    record = await save_uploaded_file(
        db,
        user_id=current_user.id,
        upload=file,
        conversation_id=conversation_id,
    )
    return UploadedFileResponse.model_validate(record)


@files_router.get("/{file_id}", response_model=UploadedFileResponse)
def get_uploaded_file(
    file_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UploadedFileResponse:
    record = (
        db.query(UploadedFile)
        .filter(UploadedFile.id == file_id, UploadedFile.user_id == current_user.id)
        .first()
    )
    if record is None:
        raise NotFoundError("Uploaded file")
    return UploadedFileResponse.model_validate(record)


@files_router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_uploaded_file(
    file_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    delete_uploaded_file(db, user_id=current_user.id, file_id=file_id)
