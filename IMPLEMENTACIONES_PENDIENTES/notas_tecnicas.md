# Notas técnicas

## Qué se implementó

- Se agregó el catálogo configurable en `data/admin_special_tasks.json`.
- Se creó el servicio backend modular en `services/admin_special_tasks.js`.
- Se incorporó el generador de payload en `services/repair_tasks_api.js`.
- Se añadió un logger simple en `services/logger.service.js` que escribe en `logs/dashboard.log` y `logs/errors.log`.
- Se agregó el controlador `controllers/admin_special_tasks.controller.js` y la ruta `routes/admin_special_tasks.routes.js`.
- Se agregó un componente frontend modular en `js/components/adminSpecialTasks.js`.
- Se actualizó `index.html` para cargar el componente y mostrar la sección de tareas especiales.
- Se creó una prueba de backend en `tests/test_admin_special_tasks.js`.

## Cómo funciona

- El frontend consulta `GET /api/admin-special-tasks` para obtener el catálogo.
- Cada fila envía `POST /api/admin-special-tasks/execute` con `key` y `target`.
- El backend valida el target, carga la tarea desde JSON, construye un payload y llama a la API de reparación.
- Los logs registran la ejecución y la respuesta de la API.

## Configuración necesaria

- Variables de entorno necesarias para el envío de tareas reales:
  - `REPAIR_API_BASE_URL`
  - `REPAIR_API_TOKEN`
  - `REPAIR_API_PATH`
  - `REPAIR_API_EMPRESA_ID` (opcional)
