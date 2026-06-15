# HD-REQUEST - Despliegue Fases 1-6

## Requisitos

- Docker y Docker Compose.
- Python 3.12+ en los endpoints Windows.
- Acceso de red desde el agente al backend en el puerto 8000.

## Levantar plataforma

```powershell
cd HD-REQUEST
Copy-Item .env.example .env
docker compose up --build
```

Servicios:

- `backend`: FastAPI/Uvicorn en `http://localhost:8000`.
- `frontend`: React publicado por Nginx en `http://localhost:5173`.
- `postgres`: PostgreSQL 16 en el puerto local `5434`.
- `redis`: Redis 7 en el puerto local `6380`.

Credenciales iniciales:

```text
admin / admin123
```

Configura `JWT_SECRET_KEY` y `DEFAULT_ADMIN_PASSWORD` antes de produccion.

## Agente Windows

```powershell
cd HD-REQUEST\agent
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item agent_config.example.json agent_config.json
python hd_request_agent.py
```

El agente consulta comandos pendientes cada 10 segundos, envia monitoreo cada 60 segundos y usa WebSockets para captura/control remoto.

## Pruebas backend

```powershell
cd HD-REQUEST\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest
```

## HTTPS

Para despliegue productivo usa un proxy HTTPS delante del backend/frontend y activa:

```powershell
$env:HTTPS_REDIRECT_ENABLED='true'
```

Tambien puedes pasar la variable en `.env` antes de `docker compose up`.
