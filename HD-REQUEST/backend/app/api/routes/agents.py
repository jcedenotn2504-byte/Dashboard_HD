from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.deps import READ_ROLES, require_roles
from app.db.session import get_db
from app.models import Agent, AgentInventory, AgentSoftware, AgentStatus, Heartbeat, User, utcnow
from app.schemas import (
    AgentRegisterRequest,
    AgentResponse,
    HeartbeatRequest,
    InventoryRequest,
    InventoryResponse,
)

router = APIRouter(prefix="/agents", tags=["agents"])


def _aware(value: datetime | None) -> datetime | None:
    if value is None or value.tzinfo is not None:
        return value
    return value.replace(tzinfo=timezone.utc)


def _computed_status(agent: Agent) -> str:
    last_seen = _aware(agent.last_seen)
    if not last_seen:
        return AgentStatus.offline.value
    age = (utcnow() - last_seen).total_seconds()
    return AgentStatus.online.value if age <= settings.agent_offline_seconds else AgentStatus.offline.value


def _agent_response(agent: Agent, software_count: int = 0) -> AgentResponse:
    inventory = agent.inventory
    return AgentResponse(
        id=agent.id,
        hostname=agent.hostname,
        ip_address=agent.ip_address,
        operating_system=agent.operating_system,
        windows_version=agent.windows_version,
        status=_computed_status(agent),
        first_seen=agent.first_seen,
        last_seen=agent.last_seen,
        cpu_model=inventory.cpu_model if inventory else None,
        ram_total_gb=inventory.ram_total_gb if inventory else None,
        disk_total_gb=inventory.disk_total_gb if inventory else None,
        disk_free_gb=inventory.disk_free_gb if inventory else None,
        software_count=software_count,
    )


def _upsert_inventory(db: Session, payload: AgentRegisterRequest | InventoryRequest) -> AgentInventory:
    inventory = db.scalar(select(AgentInventory).where(AgentInventory.agent_id == payload.agent_id))
    if inventory is None:
        inventory = AgentInventory(agent_id=payload.agent_id)
        db.add(inventory)

    inventory.cpu_model = payload.cpu_model
    inventory.ram_total_gb = payload.ram_total_gb
    inventory.disk_total_gb = payload.disk_total_gb
    inventory.disk_free_gb = payload.disk_free_gb
    inventory.operating_system = payload.operating_system
    inventory.windows_version = payload.windows_version
    inventory.architecture = payload.architecture
    if isinstance(payload, InventoryRequest):
        inventory.raw_data = payload.raw_data
    inventory.collected_at = utcnow()
    return inventory


@router.post("/register", response_model=AgentResponse, status_code=status.HTTP_201_CREATED)
def register_agent(payload: AgentRegisterRequest, db: Session = Depends(get_db)) -> AgentResponse:
    now = utcnow()
    agent = db.get(Agent, payload.agent_id)
    if agent is None:
        agent = Agent(
            id=payload.agent_id,
            hostname=payload.hostname,
            first_seen=now,
            status=AgentStatus.online,
        )
        db.add(agent)

    agent.hostname = payload.hostname
    agent.ip_address = payload.ip_address
    agent.operating_system = payload.operating_system
    agent.windows_version = payload.windows_version
    agent.status = AgentStatus.online
    agent.last_seen = now
    _upsert_inventory(db, payload)

    db.commit()
    db.refresh(agent)
    software_count = db.scalar(select(func.count(AgentSoftware.id)).where(AgentSoftware.agent_id == agent.id)) or 0
    return _agent_response(agent, software_count)


@router.post("/heartbeat", status_code=status.HTTP_202_ACCEPTED)
def record_heartbeat(payload: HeartbeatRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    agent = db.get(Agent, payload.agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent is not registered")

    heartbeat = Heartbeat(
        agent_id=payload.agent_id,
        ip_address=payload.ip_address,
        cpu_usage_percent=payload.cpu_usage_percent,
        ram_usage_percent=payload.ram_usage_percent,
        disk_usage_percent=payload.disk_usage_percent,
    )
    agent.ip_address = payload.ip_address or agent.ip_address
    agent.last_seen = utcnow()
    agent.status = AgentStatus.online
    db.add(heartbeat)
    db.commit()
    return {"status": "accepted"}


@router.post("/inventory", response_model=InventoryResponse)
def save_inventory(payload: InventoryRequest, db: Session = Depends(get_db)) -> InventoryResponse:
    agent = db.get(Agent, payload.agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent is not registered")

    _upsert_inventory(db, payload)
    if payload.operating_system:
        agent.operating_system = payload.operating_system
    if payload.windows_version:
        agent.windows_version = payload.windows_version

    # Fase 2: el agente envia una foto completa del software observado.
    db.execute(delete(AgentSoftware).where(AgentSoftware.agent_id == payload.agent_id))
    for item in payload.software:
        db.add(
            AgentSoftware(
                agent_id=payload.agent_id,
                name=item.name.strip(),
                version=item.version,
                publisher=item.publisher,
                install_date=item.install_date,
                uninstall_string=item.uninstall_string,
                source=item.source,
                observed_at=utcnow(),
            )
        )

    agent.last_seen = utcnow()
    agent.status = AgentStatus.online
    db.commit()
    inventory = db.scalar(select(AgentInventory).where(AgentInventory.agent_id == payload.agent_id))
    if inventory is None:
        raise HTTPException(status_code=500, detail="Inventory was not saved")
    return InventoryResponse(
        agent_id=payload.agent_id,
        software_count=len(payload.software),
        collected_at=inventory.collected_at,
    )


@router.get("", response_model=list[AgentResponse])
def list_agents(
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> list[AgentResponse]:
    agents = db.scalars(select(Agent).options(selectinload(Agent.inventory)).order_by(Agent.hostname)).all()
    counts = dict(
        db.execute(
            select(AgentSoftware.agent_id, func.count(AgentSoftware.id)).group_by(AgentSoftware.agent_id)
        ).all()
    )
    return [_agent_response(agent, int(counts.get(agent.id, 0))) for agent in agents]


@router.get("/{agent_id}", response_model=AgentResponse)
def get_agent(
    agent_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> AgentResponse:
    agent = db.scalar(
        select(Agent).where(Agent.id == agent_id).options(selectinload(Agent.inventory))
    )
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent not found")
    software_count = db.scalar(select(func.count(AgentSoftware.id)).where(AgentSoftware.agent_id == agent.id)) or 0
    return _agent_response(agent, software_count)
