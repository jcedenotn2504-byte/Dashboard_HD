# Dashboard HD

## Tareas Automaticas CERT

Se agrego un modulo modular de tareas especiales CERT con:

- Catalogo configurable en `data/admin_special_tasks.json`
- Detector por regex en `services/admin_special_tasks.js`
- Payload builder en `services/repair_tasks_api.js`
- Endpoint REST en `routes/admin_special_tasks.routes.js`
- Componente frontend en `js/components/adminSpecialTasks.js`
- Deteccion por texto natural en `POST /api/admin-special-tasks/execute-natural`
- El dashboard permite ejecutar tareas CERT sin bloqueo por `ADMIN_IDS`
- Registro de eventos en `logs/dashboard.log` y `logs/errors.log`
- Validador de series Telcos en `GET /api/series-validator?serie=...`
- Las tareas CERT usan `USER_<USUARIO>_API_KEY_CERT` del usuario autenticado; el `task_id` se mantiene global por tipo de tarea.

## Como levantar el dashboard con Docker

Desde la raiz del proyecto:

```powershell
docker compose up -d --build
```

Abre:

```text
http://localhost:3000
```

Para apagarlo:

```powershell
docker compose down
```

El dashboard esta preparado para operarse encendiendo y apagando desde Docker Compose. Los scripts Windows antiguos quedan solo como referencia de desarrollo local.

## Configurar tareas especiales

- Edita `data/admin_special_tasks.json` para cambiar patrones, asignacion o `task_id`.
- Las tareas activas son `unlock_user`, `assign_token`, `enable_user`, `disable_user`, `reset_token`, `vpn_groups`, `assign_vpn_profile` y `assign_lan_profile`.
- `unlock_user` usa `task_id: 12475` y observacion `desbloquear:{target}`.
- `assign_vpn_profile` y `assign_lan_profile` quedan con `task_id: 0` hasta confirmar los IDs reales.
- Los perfiles VPN/LAN se leen desde `procesos_cert/usuarios_vpn.xlsx` y `procesos_cert/usuarios_lan.xlsx`.
- Endpoint de perfiles: `GET /api/cert-profiles?department=radio&type=vpn`.
- Endpoint de ejecucion de perfiles: `POST /api/admin-special-tasks/execute-profile`.

## Validador de series

- Endpoint: `GET /api/series-validator?serie=ABC123`.
- Usa `consultaElementosClienteTN` por defecto: `/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}`.
- Configura `TELCOS_SERIES_API_TOKEN` o `TELCOS_API_TOKEN`.
- Variables opcionales: `TELCOS_SERIES_API_BASE_URL`, `TELCOS_SERIES_API_PATH`, `TELCOS_SERIES_API_ALT_PATH`, `TELCOS_SERIES_API_PAGE`, `TELCOS_SERIES_API_SIZE`.

## Revisar logs

- `logs/dashboard.log`
- `logs/errors.log`

## Correr tests

```bat
npm test
```

## Docker y Kubernetes

El proyecto ya incluye `Dockerfile`, `docker-compose.yml` y manifiestos en `k8s/`.
La guia de uso esta en `docs/DOCKER_KUBERNETES.md`.

Despliegue rapido en Kubernetes:

```powershell
.\scripts\deploy_k8s.ps1
```

El acceso de oficina queda publicado por `NodePort`:

```text
http://IP_DEL_SERVIDOR:30080
```
"# Dashbord" 
"# Dashboard_HD" 
"# Dashboard_HD" 
"# Dashboard_HD" 
