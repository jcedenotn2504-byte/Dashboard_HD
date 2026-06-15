# 📋 Guía de Configuración de APIs en .env

## 1️⃣ TASKS API (Tareas Telcos)
**Propósito:** Consultar, crear, pausar y cerrar tareas en Telcos  
**Ubicación en .env:**
```
# Global fallback (se usa si no hay config por usuario)
TASKS_API_BASE_URL=https://apis.i.telconet.net
TASKS_API_TOKEN=<JWT_TOKEN>
TASKS_API_EMPRESA_ID=10
TASKS_API_LIMIT_VALUES=100

# Paths para los endpoints
TASKS_API_LIST_PATH=/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}
TASKS_API_DETAIL_PATH=/tareas/{tareaId}
TASKS_API_ACCEPT_PATH=/tareas/{tareaId}/cambio-estado?accion=Iniciar
TASKS_API_STATE_PATH=/tareas/{tareaId}/cambio-estado?accion={accion}
TASKS_API_PAUSE_PATH=/tareas/{tareaId}/pausa
TASKS_API_CLOSE_PATH=/tareas/{tareaId}/finalizacion
TASKS_API_UPLOAD_PATH=/tareas/{tareaId}/archivos
TASKS_API_MOTIVES_PATH=/tareas/motivos?accion={accion}

# Configuración específica
TASKS_API_PAUSE_MOTIVO_ID=1620
TASKS_API_FINAL_TIPO_ID=6179
TASKS_DEFAULT_ESTADO=Pausada

# Usuarios permitidos y control
TASKS_ALLOWED_USERS=jcedeno,mlomas
TASKS_API_REQUIRE_USER_TOKEN=true
```

### Overrides por Usuario (Tareas)
```
# Para jcedeno
TASKS_API_USER_JCEDENO_BASE_URL=https://apis.i.telconet.net
TASKS_API_USER_JCEDENO_TOKEN=<JWT_TOKEN_JCEDENO>
TASKS_API_USER_JCEDENO_EMPRESA_ID=10
TASKS_API_USER_JCEDENO_LIMIT_VALUES=100

# Para mlomas
TASKS_API_USER_MLOMAS_BASE_URL=https://apis.i.telconet.net
TASKS_API_USER_MLOMAS_TOKEN=<JWT_TOKEN_MLOMAS>
TASKS_API_USER_MLOMAS_EMPRESA_ID=10
TASKS_API_USER_MLOMAS_LIMIT_VALUES=100
```

---

## 2️⃣ REPAIR API (Tareas Automáticas CERT)
**Propósito:** Crear tareas automáticas (perfiles VPN, desbloqueos, tokens, etc.)  
**Ubicación en .env:**
```
# Global config
REPAIR_API_BASE_URL=https://apis.i.telconet.net
REPAIR_API_TOKEN=<JWT_TOKEN_REPAIR>
REPAIR_API_PATH=/tareas
REPAIR_EMPRESA_ID=10
REPAIR_ORIGEN_ID=5
REPAIR_CLASE_ID=191
REPAIR_LOGIN_USUARIO=

# Task Type IDs (qué tarea crear)
REPAIR_PROFILE_TASK_ID=12474
REPAIR_UNLOCK_TASK_ID=12475
REPAIR_ENABLE_USER_TASK_ID=14581
REPAIR_ASSIGN_TOKEN_TASK_ID=12438
REPAIR_RESET_TOKEN_TASK_ID=12440

# Asignación de tareas
REPAIR_UNLOCK_LOGIN_USUARIO=cvalle
REPAIR_UNLOCK_CIUDAD=Guayaquil
REPAIR_UNLOCK_DEPARTAMENTO=Seguridad Logica
REPAIR_UNLOCK_RESPONSABLE=Carlos Valle

# Usuarios permitidos y control
REPAIR_API_REQUIRE_USER_TOKEN=true
```

### Overrides por Usuario (CERT)
```
# Para jcedeno
REPAIR_API_USER_JCEDENO_BASE_URL=https://apis.i.telconet.net
REPAIR_API_USER_JCEDENO_TOKEN=<JWT_TOKEN_JCEDENO>
REPAIR_API_USER_JCEDENO_PATH=/tareas
REPAIR_API_USER_JCEDENO_LOGIN_USUARIO=JCEDENO

# Para mlomas
REPAIR_API_USER_MLOMAS_BASE_URL=
REPAIR_API_USER_MLOMAS_TOKEN=
REPAIR_API_USER_MLOMAS_PATH=/tareas
REPAIR_API_USER_MLOMAS_LOGIN_USUARIO=mlomas
```

---

## 3️⃣ TELCOS SERIES API (Validación de Series)
**Propósito:** Validar números de serie de equipos contra base Telcos  
**Ubicación en .env:**
```
TELCOS_SERIES_API_BASE_URL=https://apis.i.telconet.net
TELCOS_SERIES_API_TOKEN=<JWT_TOKEN_NAF>
TELCOS_SERIES_API_PATH=/coreUtility/api/operation/dynamic/consultaElementosClienteTN?SERIE={serie}
TELCOS_SERIES_API_ALT_PATH=
TELCOS_SERIES_API_PAGE=1
TELCOS_SERIES_API_SIZE=200
```

---

## 4️⃣ DATABASE (PostgreSQL)
**Propósito:** Base de datos local para helpdesk  
**Ubicación en .env:**
```
DB_USER=postgres
DB_HOST=localhost
DB_NAME=helpdesk
DB_PASSWORD=kt7oNQdCre
DB_PORT=5432
```

---

## 5️⃣ DASHBOARD (Autenticación)
**Propósito:** Contraseñas de usuarios que acceden al dashboard  
**Ubicación en .env:**
```
# Formato 1: Texto plano (SOLO PRUEBAS)
DASHBOARD_USER_JCEDENO_PASSWORD=123456
DASHBOARD_USER_MLOMAS_PASSWORD=123456

# Formato 2: Hash bcrypt (PRODUCCIÓN - reemplaza PASSWORD)
# DASHBOARD_USER_JCEDENO_PASSWORD_HASH=$2b$12$...

# Configuración de sesión
JWT_SECRET=super secreto
DASHBOARD_SESSION_TTL=12h
DASHBOARD_SESSION_COOKIE_NAME=skynetSession
DASHBOARD_COOKIE_SECURE=false
DASHBOARD_ALLOW_PASSWORDLESS_LOGIN=false
```

---

## 📌 Flujo de Configuración

1. **Definir usuarios:** `TASKS_ALLOWED_USERS=jcedeno,mlomas`
2. **Tokens por usuario:** `TASKS_API_USER_JCEDENO_TOKEN=...`
3. **Si no hay token por usuario:** Usa fallback global `TASKS_API_TOKEN=...`
4. **Contraseñas:** `DASHBOARD_USER_JCEDENO_PASSWORD=123456`

---

## ✅ Checklist de APIs Configuradas

| API | Configurada | Token | Usuario |
|-----|-------------|-------|---------|
| **TASKS_API** | ✓ | JCEDENO, MLOMAS | jcedeno, mlomas |
| **REPAIR_API** | ✓ | JCEDENO | jcedeno |
| **TELCOS_SERIES_API** | ✓ | NAF | Global |
| **Database** | ✓ | N/A | postgres |
| **Dashboard Auth** | ✓ | N/A | jcedeno, mlomas |

---

## 🔐 Notas de Seguridad

⚠️ **NUNCA en producción:**
- Contraseñas en texto plano (`DASHBOARD_USER_*_PASSWORD`)
- Tokens en control de versiones
- `DASHBOARD_COOKIE_SECURE=false`

✅ **En producción:**
- Usa `DASHBOARD_USER_*_PASSWORD_HASH` (bcrypt)
- Almacena tokens en variables de entorno seguras (secrets manager)
- `DASHBOARD_COOKIE_SECURE=true`
- `JWT_SECRET` complejo y largo
