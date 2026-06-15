from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from app.models import AlertSeverity, CommandStatus, CommandType


class SoftwareItem(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    version: str | None = None
    publisher: str | None = None
    install_date: str | None = None
    uninstall_string: str | None = None
    source: str | None = None


class AgentRegisterRequest(BaseModel):
    agent_id: str = Field(min_length=8, max_length=36)
    hostname: str = Field(min_length=1, max_length=255)
    ip_address: str | None = None
    cpu_model: str | None = None
    ram_total_gb: float | None = None
    disk_total_gb: float | None = None
    disk_free_gb: float | None = None
    operating_system: str | None = None
    windows_version: str | None = None
    architecture: str | None = None


class HeartbeatRequest(BaseModel):
    agent_id: str
    ip_address: str | None = None
    cpu_usage_percent: float | None = Field(default=None, ge=0, le=100)
    ram_usage_percent: float | None = Field(default=None, ge=0, le=100)
    disk_usage_percent: float | None = Field(default=None, ge=0, le=100)


class InventoryRequest(BaseModel):
    agent_id: str
    cpu_model: str | None = None
    ram_total_gb: float | None = None
    disk_total_gb: float | None = None
    disk_free_gb: float | None = None
    operating_system: str | None = None
    windows_version: str | None = None
    architecture: str | None = None
    raw_data: dict | None = None
    software: list[SoftwareItem] = Field(default_factory=list)


class InventoryResponse(BaseModel):
    agent_id: str
    software_count: int
    collected_at: datetime


class ProcessItem(BaseModel):
    pid: int
    name: str | None = None
    username: str | None = None
    status: str | None = None
    cpu_percent: float | None = None
    memory_percent: float | None = None


class ServiceItem(BaseModel):
    name: str
    display_name: str | None = None
    status: str | None = None
    start_type: str | None = None


class MonitoringRequest(BaseModel):
    agent_id: str
    cpu_usage_percent: float | None = Field(default=None, ge=0, le=100)
    ram_usage_percent: float | None = Field(default=None, ge=0, le=100)
    disk_usage_percent: float | None = Field(default=None, ge=0, le=100)
    disk_free_gb: float | None = None
    processes: list[ProcessItem] = Field(default_factory=list)
    services: list[ServiceItem] = Field(default_factory=list)


class MetricResponse(BaseModel):
    id: int
    agent_id: str
    cpu_usage_percent: float | None
    ram_usage_percent: float | None
    disk_usage_percent: float | None
    disk_free_gb: float | None
    process_count: int | None
    service_count: int | None
    created_at: datetime


class MonitoringSummaryResponse(BaseModel):
    agent_id: str
    metric: MetricResponse | None = None
    processes: list[ProcessItem] = Field(default_factory=list)
    services: list[ServiceItem] = Field(default_factory=list)


class AgentResponse(BaseModel):
    id: str
    hostname: str
    ip_address: str | None
    operating_system: str | None
    windows_version: str | None
    status: str
    first_seen: datetime
    last_seen: datetime | None
    cpu_model: str | None = None
    ram_total_gb: float | None = None
    disk_total_gb: float | None = None
    disk_free_gb: float | None = None
    software_count: int = 0


class SoftwareResponse(BaseModel):
    id: int
    agent_id: str
    hostname: str | None = None
    name: str
    version: str | None
    publisher: str | None
    install_date: str | None
    source: str | None
    observed_at: datetime


class CommandCreateRequest(BaseModel):
    agent_id: str
    command_type: CommandType
    payload: str | None = None


class CommandResponse(BaseModel):
    id: int
    agent_id: str
    command_type: CommandType
    payload: str | None
    status: CommandStatus
    created_at: datetime
    updated_at: datetime | None = None


class CommandHistoryResponse(CommandResponse):
    hostname: str | None = None
    exit_code: int | None = None
    stdout: str | None = None
    stderr: str | None = None
    completed_at: datetime | None = None


class CommandResultRequest(BaseModel):
    command_id: int
    agent_id: str
    exit_code: int | None = None
    stdout: str | None = None
    stderr: str | None = None


class AlertResponse(BaseModel):
    id: int
    agent_id: str | None
    severity: AlertSeverity
    alert_type: str
    message: str
    is_active: bool
    created_at: datetime
    resolved_at: datetime | None
