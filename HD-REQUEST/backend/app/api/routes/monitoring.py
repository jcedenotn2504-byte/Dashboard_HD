from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.deps import READ_ROLES, require_roles
from app.db.session import get_db
from app.models import (
    Agent,
    AgentMetric,
    AgentProcess,
    AgentService,
    AgentStatus,
    Alert,
    AlertSeverity,
    User,
    utcnow,
)
from app.schemas import MetricResponse, MonitoringRequest, MonitoringSummaryResponse, ProcessItem, ServiceItem

router = APIRouter(prefix="/monitoring", tags=["monitoring"])

THRESHOLDS = {
    "cpu": ("cpu_usage_percent", "CPU mayor a 90%"),
    "ram": ("ram_usage_percent", "RAM mayor a 90%"),
    "disk": ("disk_usage_percent", "Disco mayor a 90%"),
}


def _metric_response(metric: AgentMetric) -> MetricResponse:
    return MetricResponse(
        id=metric.id,
        agent_id=metric.agent_id,
        cpu_usage_percent=metric.cpu_usage_percent,
        ram_usage_percent=metric.ram_usage_percent,
        disk_usage_percent=metric.disk_usage_percent,
        disk_free_gb=metric.disk_free_gb,
        process_count=metric.process_count,
        service_count=metric.service_count,
        created_at=metric.created_at,
    )


def _sync_alerts(db: Session, agent_id: str, payload: MonitoringRequest) -> None:
    for alert_key, (field_name, message) in THRESHOLDS.items():
        value = getattr(payload, field_name)
        alert_type = f"resource_{alert_key}"
        active_alert = db.scalar(
            select(Alert).where(
                Alert.agent_id == agent_id,
                Alert.alert_type == alert_type,
                Alert.is_active.is_(True),
            )
        )
        if value is not None and value > 90:
            if active_alert is None:
                db.add(
                    Alert(
                        agent_id=agent_id,
                        severity=AlertSeverity.critical,
                        alert_type=alert_type,
                        message=f"{message}: {value:.1f}%",
                    )
                )
            else:
                active_alert.message = f"{message}: {value:.1f}%"
        elif active_alert is not None:
            active_alert.is_active = False
            active_alert.resolved_at = utcnow()


@router.post("", status_code=status.HTTP_202_ACCEPTED)
def save_monitoring(payload: MonitoringRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    agent = db.get(Agent, payload.agent_id)
    if agent is None:
        raise HTTPException(status_code=404, detail="Agent is not registered")

    metric = AgentMetric(
        agent_id=payload.agent_id,
        cpu_usage_percent=payload.cpu_usage_percent,
        ram_usage_percent=payload.ram_usage_percent,
        disk_usage_percent=payload.disk_usage_percent,
        disk_free_gb=payload.disk_free_gb,
        process_count=len(payload.processes),
        service_count=len(payload.services),
    )
    db.add(metric)

    db.execute(delete(AgentProcess).where(AgentProcess.agent_id == payload.agent_id))
    for process in payload.processes:
        db.add(
            AgentProcess(
                agent_id=payload.agent_id,
                pid=process.pid,
                name=process.name,
                username=process.username,
                status=process.status,
                cpu_percent=process.cpu_percent,
                memory_percent=process.memory_percent,
            )
        )

    db.execute(delete(AgentService).where(AgentService.agent_id == payload.agent_id))
    for service in payload.services:
        db.add(
            AgentService(
                agent_id=payload.agent_id,
                name=service.name,
                display_name=service.display_name,
                status=service.status,
                start_type=service.start_type,
            )
        )

    agent.last_seen = utcnow()
    agent.status = AgentStatus.online
    _sync_alerts(db, payload.agent_id, payload)
    db.commit()
    return {"status": "accepted"}


@router.get("/{agent_id}", response_model=MonitoringSummaryResponse)
def monitoring_summary(
    agent_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> MonitoringSummaryResponse:
    if db.get(Agent, agent_id) is None:
        raise HTTPException(status_code=404, detail="Agent not found")

    metric = db.scalar(
        select(AgentMetric).where(AgentMetric.agent_id == agent_id).order_by(AgentMetric.created_at.desc())
    )
    processes = db.scalars(
        select(AgentProcess).where(AgentProcess.agent_id == agent_id).order_by(AgentProcess.memory_percent.desc()).limit(100)
    ).all()
    services = db.scalars(
        select(AgentService).where(AgentService.agent_id == agent_id).order_by(AgentService.name).limit(300)
    ).all()
    return MonitoringSummaryResponse(
        agent_id=agent_id,
        metric=_metric_response(metric) if metric else None,
        processes=[
            ProcessItem(
                pid=process.pid,
                name=process.name,
                username=process.username,
                status=process.status,
                cpu_percent=process.cpu_percent,
                memory_percent=process.memory_percent,
            )
            for process in processes
        ],
        services=[
            ServiceItem(
                name=service.name,
                display_name=service.display_name,
                status=service.status,
                start_type=service.start_type,
            )
            for service in services
        ],
    )


@router.get("/{agent_id}/metrics", response_model=list[MetricResponse])
def metric_history(
    agent_id: str,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> list[MetricResponse]:
    metrics = db.scalars(
        select(AgentMetric).where(AgentMetric.agent_id == agent_id).order_by(AgentMetric.created_at.desc()).limit(120)
    ).all()
    return [_metric_response(metric) for metric in metrics]
