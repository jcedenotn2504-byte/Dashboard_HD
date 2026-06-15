# HD-REQUEST

HD-REQUEST es el modulo independiente de administracion centralizada de endpoints para SKYNET.

## Fases 1 a 6 entregadas

- Registro de agentes Windows.
- Heartbeat cada 30 segundos desde el agente.
- Inventario de hardware: hostname, IP, CPU, RAM, disco y version de Windows.
- Inventario de software: aplicacion, version, fabricante, fecha y origen.
- Comandos remotos: CMD, PowerShell, reinicio y apagado.
- Consulta periodica de comandos pendientes desde el agente.
- Historial de comandos y resultados stdout/stderr.
- Monitoreo avanzado de procesos, servicios y consumo CPU/RAM/disco.
- Alertas automaticas por CPU, RAM o disco mayor a 90%.
- Captura de pantalla remota y control basico por WebSockets.
- Autenticacion JWT.
- Roles RBAC: administrador, operador y solo lectura.
- Auditoria y logs centralizados en `audit_logs`.
- HTTPS preparado mediante `HTTPS_REDIRECT_ENABLED=true`.
- Dashboard React/Vite/Material UI con interfaz clasica.

## Estructura

```text
HD-REQUEST/
  agent/       Agente Windows en Python
  backend/     API FastAPI y modelos SQLAlchemy
  db/          SQL inicial PostgreSQL
  docs/        Guias de despliegue
  frontend/    Consola React/Vite/MUI
```

## Despliegue local

```powershell
cd HD-REQUEST
Copy-Item .env.example .env
docker compose up --build
```

Consola:

```text
http://localhost:5173
```

API:

```text
http://localhost:8000/docs
```

Credenciales iniciales:

```text
admin / admin123
```

## Agente Windows

```powershell
cd HD-REQUEST\agent
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item agent_config.example.json agent_config.json
python hd_request_agent.py
```

El agente genera un UUID persistente en `C:\ProgramData\HD-REQUEST\agent_state.json`, consulta comandos cada 10 segundos, envia monitoreo cada 60 segundos y mantiene WebSocket remoto cuando `remote_enabled=true`.

Para deshabilitar reinicio y apagado en un endpoint, cambia `allow_reboot_shutdown` a `false` en `agent_config.json`.

## Produccion

- Cambia `JWT_SECRET_KEY`.
- Cambia `DEFAULT_ADMIN_PASSWORD`.
- Usa un proxy HTTPS delante de backend/frontend.
- Activa `HTTPS_REDIRECT_ENABLED=true` si el backend queda detras de TLS.
