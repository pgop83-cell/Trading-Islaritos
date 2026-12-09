# HourlyPWA v1.1.0 — Control de Arranque y Consulta de Cartera desde GitHub

Esta versión conecta tu PWA con el worker que corre en GitHub Actions (`worker/run.js` + `worker/data/state.json` + `worker/data/logs.json`):
- **Al abrir la PWA con tu usuario:** consulta automáticamente `worker/data/state.json` y `worker/data/logs.json` del servidor (y refresca cada 10 segundos mientras está abierta) para mostrar el estado de la cartera, compras abiertas y compras/ventas cerradas.
- **Decidir cuándo arrancar o parar:** `worker/data/state.json` incluye `"enabled": true/false`. Si se marca como `false` (o si decides no lanzarlo), el worker registra `WORKER_PAUSED` y no opera.
