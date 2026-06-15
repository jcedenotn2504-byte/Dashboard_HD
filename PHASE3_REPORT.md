# HD-REQUEST - Reporte Fase 3

Fecha: 2026-06-09

## Entregado

- Dashboard con pagina `Comandos`.
- Envio de comandos tipo `cmd`, `powershell`, `reboot` y `shutdown`.
- Endpoint `POST /commands`.
- Endpoint `GET /commands` para historial.
- Endpoint `GET /commands/pending/{agent_id}` con transicion a `running`.
- Endpoint `POST /commands/result` con stdout, stderr y exit code.
- Agente Windows con polling de comandos pendientes.
- Ejecucion real de CMD y PowerShell mediante `subprocess`.
- Reinicio y apagado mediante `shutdown.exe`.
- Configuracion `allow_reboot_shutdown` para bloquear acciones destructivas desde el agente.
- RBAC y auditoria integrados en Fase 6.
