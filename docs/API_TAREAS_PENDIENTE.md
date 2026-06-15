# Integracion Telcos: tareas y preinformes

La API indicada si sirve para el flujo del bot. El adaptador del proyecto ya quedo preparado para Telcos REST API Gestion de Tareas v1.0.59.

Mientras falten `TASKS_API_BASE_URL` o `TASKS_API_TOKEN` en `.env`, el sistema sigue en modo demo.

## Variables requeridas

```env
TASKS_API_BASE_URL=https://apis.i.telconet.net
TASKS_API_TOKEN=
TASKS_API_EMPRESA_ID=10
TASKS_DEFAULT_USER=erayo
TASKS_ALLOWED_USER=
TASKS_DEFAULT_ESTADO=Pausada
TASKS_API_LIMIT_VALUES=100
TASKS_API_PAUSE_MOTIVO_ID=
TASKS_API_FINAL_TIPO_ID=6179
```

`TASKS_API_PAUSE_MOTIVO_ID` es obligatorio para pausar en Telcos. Se obtiene con:

```http
GET /tareas/motivos?accion=Pausa
```

Tambien queda disponible desde la app:

```http
GET /api/tareas/motivos?accion=Pausa
```

## Paths Telcos configurados

```env
TASKS_API_LIST_PATH=/tareas?page=1&limitValues={limitValues}&usuarioAsignado={usuario}&estado={estado}
TASKS_API_DETAIL_PATH=/tareas/{tareaId}
TASKS_API_ACCEPT_PATH=/tareas/{tareaId}/cambio-estado?accion=Iniciar
TASKS_API_STATE_PATH=/tareas/{tareaId}/cambio-estado?accion={accion}
TASKS_API_PAUSE_PATH=/tareas/{tareaId}/pausa
TASKS_API_CLOSE_PATH=/tareas/{tareaId}/finalizacion
TASKS_API_UPLOAD_PATH=/tareas/{tareaId}/archivos
TASKS_API_MOTIVES_PATH=/tareas/motivos?accion={accion}
```

## Mapeo del flujo

1. Revisar tareas asignadas:
   - `GET /tareas?page=1&limitValues=100&usuarioAsignado=erayo&estado=Pausada`

2. "Aceptar" tarea:
   - Telcos no muestra un endpoint llamado aceptar.
   - Se mapea como inicio:
   - `PATCH /tareas/{tareaId}/cambio-estado?accion=Iniciar`

3. Pausar tarea:
   - `PATCH /tareas/{tareaId}/pausa`
   - Body: `{ "motivoId": 123 }`

4. Abrir preinforme:
   - `GET /tareas/{tareaId}`
   - Luego se carga el FOR HEL 8.

5. Guardar preinforme:
   - Se guarda localmente en PostgreSQL.
   - Si PostgreSQL falla, se usa respaldo local JSON temporal.

6. Guardar y cerrar:
   - `PATCH /tareas/{tareaId}/finalizacion`
   - Body preparado:
   - `{ "tiposTareaIdFinal": 6179, "observacion": "..." }`

7. Subir informe final:
   - Reservado para `POST /tareas/{tareaId}/archivos`.
   - Falta implementar multipart cuando tengamos el formato final del archivo.

## Telcos/equipo

Todavia falta confirmar de donde saldran marca, modelo y serie:

- Si vienen dentro de `GET /tareas/{tareaId}`, se mapean directo.
- Si vienen de otra API Telcos, usar:

```env
TELCOS_API_BASE_URL=
TELCOS_API_TOKEN=
TELCOS_API_EQUIPMENT_PATH=/equipos?tareaId={tareaId}&serie={serie}
```

## Datos que todavia necesitamos

- JWT real o forma de generarlo.
- `motivoId` correcto para pausa.
- Confirmar si `accion=Iniciar` es el estado correcto para aceptar una tarea asignada.
- Confirmar si `tiposTareaIdFinal=6179` aplica siempre para el cierre de este flujo.
