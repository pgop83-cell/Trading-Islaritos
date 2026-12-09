# HourlyPWA v1.5.0 — Escáner Multi-Empresa (10 a 15 Valores) y Selección de la Mejor Oportunidad

Novedades de v1.5.0:
1. **Escáner multi-empresa (10 a 15 símbolos):** en cada ciclo, el worker descarga las velas de todas las empresas configuradas en `watchlist` (por defecto 12 valores de `ES_BME` y 12 de `US_NYSE`, ajustables de 1 a 15 desde la PWA o por preset).
2. **Evaluación y ranking de la mejor empresa:** cada candidato recibe una puntuación (`score`) según la estrategia activa (`conservative`, `balanced`, `dynamic`), fuerza de tendencia/ruptura/extensión y relación beneficio/riesgo tras costes. El worker elige la mejor empresa para abrir operación y vigila cada posición abierta con las velas reales de su propio símbolo.
3. **Tabla de evaluación multi-empresa en la PWA:** muestra el ranking de las empresas analizadas en el último ciclo (precio, señal, puntuación, motivo y estado).
4. **Actualización sin perder datos:** sobrescribe `index.html`, `manifest.json`, `sw.js` y `worker/run.js`, manteniendo intactos tus archivos actuales `worker/data/state.json` y `worker/data/logs.json`.
