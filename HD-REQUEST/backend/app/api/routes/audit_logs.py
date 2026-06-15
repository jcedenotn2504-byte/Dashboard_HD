from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import ROLE_ADMIN, require_roles
from app.db.session import get_db
from app.models import AuditLog, User

router = APIRouter(prefix="/audit-logs", tags=["audit"])


class AuditLogResponse(BaseModel):
    id: int
    username: str | None
    action: str
    entity_type: str | None
    entity_id: str | None
    ip_address: str | None
    details: dict | None
    created_at: datetime


@router.get("", response_model=list[AuditLogResponse])
def list_audit_logs(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles((ROLE_ADMIN,))),
) -> list[AuditLogResponse]:
    rows = db.execute(
        select(AuditLog, User.username)
        .outerjoin(User, User.id == AuditLog.user_id)
        .order_by(AuditLog.created_at.desc())
        .limit(500)
    ).all()
    return [
        AuditLogResponse(
            id=log.id,
            username=username,
            action=log.action,
            entity_type=log.entity_type,
            entity_id=log.entity_id,
            ip_address=log.ip_address,
            details=log.details,
            created_at=log.created_at,
        )
        for log, username in rows
    ]
