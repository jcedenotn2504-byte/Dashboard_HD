# HD-REQUEST - Reporte Fase 6

Fecha: 2026-06-09

## Entregado

- Login con JWT.
- Hash de contrasenas PBKDF2-SHA256.
- Roles RBAC: administrador, operador y solo_lectura.
- Usuario inicial configurable por variables de entorno.
- Proteccion de endpoints de consola.
- Comandos remotos restringidos a administrador/operador.
- Auditoria en tabla `audit_logs`.
- Endpoint `GET /audit-logs` para administrador.
- HTTPS preparado con `HTTPS_REDIRECT_ENABLED`.
- Dashboard con login y vista `Auditoria`.
