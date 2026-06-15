# HD-REQUEST - Reporte Fase 4

Fecha: 2026-06-09

## Entregado

- Tabla `agent_metrics`.
- Tabla `agent_processes`.
- Tabla `agent_services`.
- Endpoint `POST /monitoring`.
- Endpoint `GET /monitoring/{agent_id}`.
- Endpoint `GET /monitoring/{agent_id}/metrics`.
- Agente recolectando procesos activos, servicios Windows, CPU, RAM y disco.
- Alertas automaticas cuando CPU, RAM o disco superan 90%.
- Resolucion automatica de alertas cuando el valor vuelve a 90% o menos.
- Vista `Monitoreo` en dashboard clasico.
