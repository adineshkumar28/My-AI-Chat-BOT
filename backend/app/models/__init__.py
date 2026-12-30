"""Export all ORM models so SQLAlchemy metadata registers every table."""

from app.models.chat import AIModel, Conversation, Message, UsageLog
from app.models.user import User, UserSettings
from app.models.workspace import JobApplication, LearningProgress, UploadedFile

__all__ = [
    "User",
    "UserSettings",
    "AIModel",
    "Conversation",
    "Message",
    "UsageLog",
    "UploadedFile",
    "JobApplication",
    "LearningProgress",
]
