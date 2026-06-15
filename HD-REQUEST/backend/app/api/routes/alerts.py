from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import READ_ROLES, require_roles
from app.db.session import get_db
from app.models import Alert, User
from app.schemas import AlertResponse

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=list[AlertResponse])
def list_alerts(
    active: bool | None = None,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> list[AlertResponse]:
    stmt = select(Alert)
    if active is not None:
        stmt = stmt.where(Alert.is_active == active)
    alerts = db.scalars(stmt.order_by(Alert.created_at.desc()).limit(500)).all()
    return [
        AlertResponse(
            id=alert.id,
            agent_id=alert.agent_id,
            severity=alert.severity,
            alert_type=alert.alert_type,
            message=alert.message,
            is_active=alert.is_active,
            created_at=alert.created_at,
            resolved_at=alert.resolved_at,
        )
        for alert in alerts
    ]
