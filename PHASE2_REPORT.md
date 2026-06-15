# HD-REQUEST - Reporte Fase 2

Fecha: 2026-06-09

## Entregado

- Tabla `agent_software`.
- Modelo SQLAlchemy `AgentSoftware`.
- Esquemas Pydantic para software.
- Endpoint `POST /agents/inventory` con lista de software.
- Endpoint `GET /software` con filtros por agente y busqueda.
- Agente Windows leyendo aplicaciones desde el registro.
- Dashboard con pagina de inventario y tabla de software.
- SQL inicial en `HD-REQUEST/db/001_schema.sql`.
- Docker Compose en `HD-REQUEST/docker-compose.yml`.
- Prueba basica en `HD-REQUEST/backend/tests/test_phase6_api.py`.

## Pendiente para Fase 3

- Ejecucion real de CMD/PowerShell desde el agente.
- Estados `running/completed/failed` en tiempo real.
- Confirmaciones y auditoria por usuario antes de comandos destructivos.
