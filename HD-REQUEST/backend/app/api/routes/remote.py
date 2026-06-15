from __future__ import annotations

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.deps import READ_ROLES, ROLE_ADMIN, ROLE_OPERATOR, require_roles
from app.core.security import decode_access_token
from app.db.session import get_db
from app.models import AuditLog, User
from app.services.remote import remote_hub

router = APIRouter(tags=["remote"])


@router.websocket("/ws/agent/{agent_id}/remote")
async def agent_remote_socket(agent_id: str, websocket: WebSocket) -> None:
    await remote_hub.connect_agent(agent_id, websocket)
    try:
        while True:
            message = await websocket.receive_json()
            await remote_hub.broadcast_to_dashboards(agent_id, message)
    except WebSocketDisconnect:
        remote_hub.disconnect_agent(agent_id)
        await remote_hub.broadcast_to_dashboards(agent_id, {"type": "agent_disconnected", "agent_id": agent_id})


@router.websocket("/ws/dashboard/{agent_id}/remote")
async def dashboard_remote_socket(agent_id: str, websocket: WebSocket) -> None:
    token = websocket.query_params.get("token")
    try:
        payload = decode_access_token(token or "")
    except ValueError:
        await websocket.close(code=1008)
        return
    if payload.get("role") not in (ROLE_ADMIN, ROLE_OPERATOR):
        await websocket.close(code=1008)
        return

    await remote_hub.connect_dashboard(agent_id, websocket)
    try:
        while True:
            message = await websocket.receive_json()
            delivered = await remote_hub.send_to_agent(agent_id, message)
            if not delivered:
                await websocket.send_json({"type": "remote_error", "message": "Agente remoto no conectado"})
    except WebSocketDisconnect:
        remote_hub.disconnect_dashboard(agent_id, websocket)


@router.get("/remote/{agent_id}/status")
def remote_status(
    agent_id: str,
    _db: Session = Depends(get_db),
    _user: User = Depends(require_roles(READ_ROLES)),
) -> dict[str, bool | str]:
    return {"agent_id": agent_id, "connected": agent_id in remote_hub.agent_connections}
