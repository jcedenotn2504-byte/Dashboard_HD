from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.deps import READ_ROLES, WRITE_ROLES, require_roles
from app.db.session import get_db
from app.models import Agent, Command, CommandResult, CommandStatus, CommandType, User, utcnow
from app.schemas import CommandCreateRequest, CommandHistoryResponse, CommandResponse, CommandResultRequest
from app.services.audit import audit

router = APIRouter(prefix="/commands", tags=["commands"])


def _command_response(command: Command) -> CommandResponse:
    return CommandResponse(
        id=command.id,
        agent_id=command.agent_id,
        command_type=command.command_type,
        payload=command.payload,
        status=command.status,
        created_at=command.created_at,
        updated_at=command.updated_at,
    )


@router.post("", response_model=CommandResponse, status_code=status.HTTP_201_CREATED)
def create_command(
    payload: CommandCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(WRITE_ROLES)),
) -> CommandResponse:
    if db.get(Agent, payload.agent_id) is None:
        raise HTTPException(status_code=404, detail="Agent not found")

    command_payload = payload.payload.strip() if payload.payload else None
    if payload.command_type in (CommandType.cmd, CommandType.powershell) and not command_payload:
        raise HTTPException(status_code=422, detail="Command payload is required")

    command = Command(
        agent_id=payload.agent_id,
        command_type=payload.command_type,
        payload=command_payload if payload.command_type in (CommandType.cmd, CommandType.powershell) else None,
        status=CommandStatus.pending,
        requested_by=user.id,
    )
    db.add(command)
    audit(
        db,
        "command.create",
        user=user,
        entity_type="command",
        entity_id=payload.agent_id,
        ip_address=request.client.host if request.client else None,
        details={"command_type": payload.command_type.value},
    )
    db.commit()
    db.refresh(command)
    return _command_response(command)


@router.get("", response_model=list[CommandHistoryResponse])
def list_commands(
    agent_id: str | None = None,
    db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> list[CommandHistoryResponse]:
    stmt = (
        select(Command, Agent.hostname, CommandResult)
        .join(Agent, Agent.id == Command.agent_id)
        .outerjoin(CommandResult, CommandResult.command_id == Command.id)
    )
    if agent_id:
        stmt = stmt.where(Command.agent_id == agent_id)
    stmt = stmt.order_by(Command.created_at.desc()).limit(300)

    rows = db.execute(stmt).all()
    return [
        CommandHistoryResponse(
            id=command.id,
            agent_id=command.agent_id,
            hostname=hostname,
            command_type=command.command_type,
            payload=command.payload,
            status=command.status,
            created_at=command.created_at,
            updated_at=command.updated_at,
            exit_code=result.exit_code if result else None,
            stdout=result.stdout if result else None,
            stderr=result.stderr if result else None,
            completed_at=result.completed_at if result else None,
        )
        for command, hostname, result in rows
    ]


@router.get("/pending/{agent_id}", response_model=list[CommandResponse])
def pending_commands(agent_id: str, db: Session = Depends(get_db)) -> list[CommandResponse]:
    if db.get(Agent, agent_id) is None:
        raise HTTPException(status_code=404, detail="Agent not found")

    commands = db.scalars(
        select(Command)
        .where(Command.agent_id == agent_id, Command.status == CommandStatus.pending)
        .order_by(Command.created_at)
        .limit(20)
    ).all()
    for command in commands:
        command.status = CommandStatus.running
    db.commit()
    for command in commands:
        db.refresh(command)
    return [_command_response(command) for command in commands]


@router.post("/result", status_code=status.HTTP_202_ACCEPTED)
def command_result(payload: CommandResultRequest, db: Session = Depends(get_db)) -> dict[str, str]:
    command = db.get(Command, payload.command_id)
    if command is None or command.agent_id != payload.agent_id:
        raise HTTPException(status_code=404, detail="Command not found")

    result = db.scalar(
        select(CommandResult).where(CommandResult.command_id == payload.command_id)
    )
    if result is None:
        result = CommandResult(command_id=payload.command_id, agent_id=payload.agent_id)
        db.add(result)

    result.exit_code = payload.exit_code
    result.stdout = payload.stdout
    result.stderr = payload.stderr
    result.completed_at = utcnow()
    command.status = CommandStatus.completed if payload.exit_code in (0, None) else CommandStatus.failed
    db.commit()
    return {"status": "accepted"}
