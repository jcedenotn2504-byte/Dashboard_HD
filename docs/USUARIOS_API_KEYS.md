# Usuarios, API Keys y Sesiones

## Objetivo

El dashboard debe registrar las acciones con el usuario real que inicio sesion.
Para eso, cada usuario debe tener sus propias credenciales de dashboard y sus
propias API keys para:

- Tareas Telcos: revisar, listar, play, pause, cerrar.
- CERT / Repair: generacion de tareas automaticas y tareas especiales.

La logica de negocio no se modifica. Solo se toca autenticacion, resolucion de
usuario, variables de entorno y seleccion de API key por usuario.

## Estado Actual

Usuarios activos en `.env`:

```env
TASKS_ALLOWED_USERS=erayo,jcedeno,jcmoralesc,mgproano,mlomas,pvillegas,...
```

Los usuarios activos tienen:

```env
USER_<USUARIO>_USERNAME=...
USER_<USUARIO>_API_KEY_TASKS=...
USER_<USUARIO>_API_KEY_CERT=...
USER_<USUARIO>_PASSWORD_HASH=...
USER_<USUARIO>_PASSWORD_CREATED_AT=YYYY-MM-DD
```

No hay password global por defecto. Cada usuario autentica contra su propia
clave configurada en `USER_<USUARIO>_PASSWORD_HASH` o `USER_<USUARIO>_PASSWORD`.

Tambien se conserva compatibilidad con los esquemas anteriores:

```env
API_KEY_TAREAS_<USUARIO>=...
API_KEY_CERT_<USUARIO>=...
TASKS_API_USER_<USUARIO>_TOKEN=...
REPAIR_API_USER_<USUARIO>_TOKEN=...
```

Los usuarios se resuelven con sufijo en mayusculas:

```text
jcedeno  -> JCEDENO
mlomas   -> MLOMAS
mgproano -> MGPROANO
```

## Variables Importantes

Estas variables deben permanecer activas:

```env
TASKS_API_REQUIRE_USER_TOKEN=true
REPAIR_API_REQUIRE_USER_TOKEN=true
```

Con eso, si un usuario no tiene API key propia, la accion se bloquea. Esto evita
que el sistema use una API key global y registre todos los cambios con el mismo
usuario.

## Como Agregar Un Usuario En 1 Minuto

Agregar un usuario nuevo requiere estas lineas:

```env
USER_MGPROANO_USERNAME=mgproano
USER_MGPROANO_API_KEY_TASKS=token_tareas_de_mgproano
USER_MGPROANO_API_KEY_CERT=token_cert_de_mgproano
USER_MGPROANO_PASSWORD_HASH=hash_bcrypt_de_la_clave
USER_MGPROANO_PASSWORD_CREATED_AT=2026-05-28
```

El sistema toma automaticamente los usuarios definidos por `USER_*_USERNAME`.
Si tambien quieres mantener una lista explicita, puedes agregarlo a
`TASKS_ALLOWED_USERS`, pero no es obligatorio para el alta rapida.

Si se prefiere usar hash bcrypt en vez de password plano:

```powershell
node -e "const bcrypt=require('bcrypt'); bcrypt.hash('CLAVE_REAL',12).then(console.log)"
```

Que hace ese comando:

- `node -e` ejecuta JavaScript directo desde la terminal.
- `require('bcrypt')` carga la libreria instalada en el proyecto.
- `bcrypt.hash('CLAVE_REAL',12)` genera un hash seguro con salt automatico.
- `12` es el costo de bcrypt; es un valor recomendado para este dashboard.
- El resultado empieza normalmente con `$2b$12$...`.

Ejemplo:

```powershell
node -e "const bcrypt=require('bcrypt'); bcrypt.hash('MiClaveReal2026',12).then(console.log)"
```

Luego copiar la salida completa en:

```env
USER_MGPROANO_PASSWORD_HASH=$2b$12$hash_generado_por_bcrypt
USER_MGPROANO_PASSWORD_CREATED_AT=2026-05-28
```

No pegar la clave real en `PASSWORD_HASH`. Ahi va solo el hash generado.

Para verificar que una clave corresponde a un hash:

```powershell
node -e "const bcrypt=require('bcrypt'); bcrypt.compare('MiClaveReal2026','PEGAR_HASH_AQUI').then(console.log)"
```

Si imprime `true`, la clave coincide.

Si se pega una clave temporal en texto plano, usar `USER_MGPROANO_PASSWORD`,
pero despues del primer cambio el sistema guarda `USER_MGPROANO_PASSWORD_HASH`
con bcrypt y actualiza `USER_MGPROANO_PASSWORD_CREATED_AT`.

Las claves vencen cada 90 dias. Si faltan 10 dias o menos, el dashboard muestra
un banner; si ya vencio, el login envia al cambio obligatorio antes de entrar.

## Flujo Esperado

1. Usuario inicia sesion en el dashboard.
2. Backend firma sesion y asocia `req.sessionUser`.
3. Dashboard resuelve el usuario operativo con `USER_<USUARIO>_USERNAME`.
4. Backend filtra por ese usuario.
5. Al ejecutar play/pause/revisar/cerrar, backend usa `USER_<USUARIO>_API_KEY_TASKS`.
6. Al crear tareas CERT, backend usa `USER_<USUARIO>_API_KEY_CERT`.
7. Al publicar en el foro, backend registra el usuario real de la sesion.

Las tareas especiales CERT (`/api/admin-special-tasks`) usan por defecto el token
CERT del usuario que inicio sesion. Si falta `USER_<USUARIO>_API_KEY_CERT`, la
creacion se bloquea para evitar que Telcos registre la accion con una credencial
global. El `task_id` de CERT sigue siendo global y se toma del catalogo o de las
variables `REPAIR_*_TASK_ID`; no se configura por usuario.

## Archivos Modificados

- `services/userApiProfiles.service.js`
  - Resuelve API keys por usuario.
  - Acepta esquema nuevo:
    - `USER_<USUARIO>_USERNAME`
    - `USER_<USUARIO>_API_KEY_TASKS`
    - `USER_<USUARIO>_API_KEY_CERT`
  - Mantiene compatibilidad con:
    - `API_KEY_TAREAS_<USUARIO>`
    - `API_KEY_CERT_<USUARIO>`
    - `TASKS_API_USER_<USUARIO>_TOKEN`
    - `REPAIR_API_USER_<USUARIO>_TOKEN`

- `services/sessionAuth.service.js`
  - Mantiene la misma sesion/cookie.
  - Valida password por usuario.
  - Calcula expiracion a 90 dias y aviso a 10 dias.
  - Guarda cambios de clave como bcrypt.

- `services/tareasApi.service.js`
  - Usa API key de tareas del usuario autenticado.

- `services/tareasAutomaticas.service.js`
  - Usa API key CERT del usuario autenticado.

- `services/repair_tasks_api.js`
  - Usa API key CERT por usuario para tareas especiales.

- `controllers/links.controller.js`
  - Lee links desde `LINKS_INTERES_FILE`.
  - Valor actual:
    ```env
    LINKS_INTERES_FILE=data/links_interes.txt
    ```

- `services/foro.service.js`
  - Guarda y lee conversaciones operativas desde un archivo TXT.
  - Cada mensaje queda asociado al usuario autenticado.
  - Valor actual:
    ```env
    FORO_CONVERSACIONES_FILE=data/foro_conversaciones.txt
    ```

- `controllers/foro.controller.js` y `routes/foro.routes.js`
  - Exponen `GET /api/foro` y `POST /api/foro`.
  - Requieren sesion activa.
  - No aceptan usuario manual desde el frontend; usan el usuario de la sesion.

- `.env`
  - Quedo como fuente principal.
  - Recibe los usuarios/API keys/passwords desde `.env.usuarios-37.template`.
  - Ya no usa `DASHBOARD_DEFAULT_USER_PASSWORD`.

- `.env.usuarios-37.template`
  - Conserva la plantilla de usuarios.
  - Tiene `USER_<USUARIO>_PASSWORD_CREATED_AT` para cada usuario existente.

## Links De Interes

Archivo usado:

```text
data/links_interes.txt
```

Formato:

```txt
Nombre visible | https://url-real | Categoria
```

Ejemplo:

```txt
Telcos | https://url-real | Operacion
Correo corporativo | https://url-real | Soporte
```

Actualmente el archivo existe, pero no tiene links activos, solo comentarios.

## Foro Operativo

El foro aparece debajo de la revision/listado de tareas.

Archivo usado:

```text
data/foro_conversaciones.txt
```

Variable:

```env
FORO_CONVERSACIONES_FILE=data/foro_conversaciones.txt
```

Cada mensaje se guarda como una linea JSON dentro del `.txt`. Ejemplo:

```json
{"id":"abc123","usuario":"jcedeno","titulo":"Cambio de turno","mensaje":"Se revisaron tareas pausadas.","fecha":"2026-05-28T12:00:00.000Z"}
```

Reglas:

- Para leer conversaciones: `GET /api/foro`.
- Para publicar: `POST /api/foro`.
- El usuario se toma de la sesion activa.
- El frontend envia `titulo` y `mensaje`.
- Cuando se responde a un tema existente, tambien envia `parentId`.
- Cualquier usuario autenticado puede consultar el historial del TXT.

Las respuestas quedan guardadas en el mismo TXT con `parentId`, por ejemplo:

```json
{"id":"def456","usuario":"mlomas","titulo":"Re: Cambio de turno","mensaje":"Confirmado.","parentId":"abc123","fecha":"2026-05-28T12:10:00.000Z"}
```

## Imagen Y Audio Del Dashboard

La imagen superior derecha usa:

```text
assets/nuevo.jpeg
```

El audio se reproduce al pasar el cursor sobre esa imagen:

```text
assets/WhatsApp Audio 2026-05-28 at 1.42.57 PM.mpeg
```

El archivo no se mueve ni se renombra. Algunos navegadores pueden exigir una
interaccion previa del usuario con la pagina antes de permitir audio.

## Verificacion Realizada

Pruebas ejecutadas:

```powershell
npm.cmd test
```

Resultado:

```text
64/64 OK
```

Validaciones realizadas sin exponer secretos:

- 37 usuarios fueron migrados al `.env`.
- Los 37 tienen `USER_<USUARIO>_PASSWORD_CREATED_AT`.
- No queda password global por defecto en `.env`.
- `USER_<USUARIO>_API_KEY_TASKS` y `USER_<USUARIO>_API_KEY_CERT` tienen prioridad sobre aliases antiguos.

## Nota Para Retomar

Si vuelve a aparecer:

```text
Falta configurar USER_JCEDENO_API_KEY_TASKS
```

lo mas probable es que el servidor siga corriendo con un `.env` anterior.
Reiniciar el servidor:

```powershell
npm.cmd start
```

Si el puerto 3000 ya esta ocupado, cerrar el proceso anterior y volver a iniciar.

Pendiente para continuar:

- Reemplazar cualquier placeholder `PEGAR_*` por API key o password real.
- Agregar links reales a `data/links_interes.txt`.
