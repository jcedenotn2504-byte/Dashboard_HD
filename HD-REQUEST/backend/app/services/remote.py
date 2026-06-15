from __future__ import annotations

from collections import defaultdict

from fastapi import WebSocket


class RemoteHub:
    def __init__(self) -> None:
        self.agent_connections: dict[str, WebSocket] = {}
        self.dashboard_connections: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect_agent(self, agent_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.agent_connections[agent_id] = websocket
        await self.broadcast_to_dashboards(agent_id, {"type": "agent_connected", "agent_id": agent_id})

    async def connect_dashboard(self, agent_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self.dashboard_connections[agent_id].add(websocket)
        await websocket.send_json(
            {
                "type": "remote_status",
                "agent_id": agent_id,
                "connected": agent_id in self.agent_connections,
            }
        )

    def disconnect_agent(self, agent_id: str) -> None:
        self.agent_connections.pop(agent_id, None)

    def disconnect_dashboard(self, agent_id: str, websocket: WebSocket) -> None:
        self.dashboard_connections[agent_id].discard(websocket)

    async def send_to_agent(self, agent_id: str, message: dict) -> bool:
        websocket = self.agent_connections.get(agent_id)
        if websocket is None:
            return False
        await websocket.send_json(message)
        return True

    async def broadcast_to_dashboards(self, agent_id: str, message: dict) -> None:
        stale: list[WebSocket] = []
        for websocket in self.dashboard_connections[agent_id]:
            try:
                await websocket.send_json(message)
            except Exception:
                stale.append(websocket)
        for websocket in stale:
            self.disconnect_dashboard(agent_id, websocket)


remote_hub = RemoteHub()
