from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import READ_ROLES, require_roles
from app.db.session import get_db
from app.models import Agent, AgentSoftware, User
from app.schemas import SoftwareResponse

router = APIRouter(prefix="/software", tags=["software"])


@router.get("", response_model=list[SoftwareResponse])
def list_software(
    agent_id: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> list[SoftwareResponse]:
    stmt = select(AgentSoftware, Agent.hostname).join(Agent, Agent.id == AgentSoftware.agent_id)
    if agent_id:
        stmt = stmt.where(AgentSoftware.agent_id == agent_id)
    if search:
        stmt = stmt.where(AgentSoftware.name.ilike(f"%{search}%"))
    stmt = stmt.order_by(Agent.hostname, AgentSoftware.name).limit(1000)

    rows = db.execute(stmt).all()
    return [
        SoftwareResponse(
            id=software.id,
            agent_id=software.agent_id,
            hostname=hostname,
            name=software.name,
            version=software.version,
            publisher=software.publisher,
            install_date=software.install_date,
            source=software.source,
            observed_at=software.observed_at,
        )
        for software, hostname in rows
    ]
