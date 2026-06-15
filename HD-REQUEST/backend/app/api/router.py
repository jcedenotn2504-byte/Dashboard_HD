from fastapi import APIRouter

from app.api.routes import agents, alerts, audit_logs, auth, commands, monitoring, remote, software

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(agents.router)
api_router.include_router(commands.router)
api_router.include_router(alerts.router)
api_router.include_router(software.router)
api_router.include_router(monitoring.router)
api_router.include_router(remote.router)
api_router.include_router(audit_logs.router)
