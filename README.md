# IslaritosFinantials v1.9.0 — Registro Completo de Actividad, Valoración por Empresa y Diagnóstico del Sistema

## Novedades de la versión v1.9.0 (Solo Código — Persistencia Intacta)

Siguiendo la regla establecida en v1.8.0, este paquete **no incluye `worker/data/`**, por lo que al copiar y subir los archivos a GitHub se conservan intactos tu cartera, tus históricos por empresa (`company_history.json`) y el libro mayor de usuarios (`user_ledger.json`).

### 1. Registro Detallado del Worker (`worker/run.js`)
Cada ejecución registra hasta **800 entradas** estructuradas con todo lo que ocurre en la aplicación:
- **`FILE_HEALTH_OK` / `FILE_HEALTH_WARN` / `CYCLE_START`:** Verifica la lectura de `state.json`, `logs.json`, `company_history.json` y `user_ledger.json`, comprueba qué credenciales/secretos están activos (`TWELVE_DATA_KEY`, `ALPACA`, `TELEGRAM`) y registra mercado, horario, perfil, capital y posiciones abiertas.
- **`CANDLES_LOADED` / `CANDLES_FALLBACK` / `DATA_FALLBACK`:** Muestra para cada ticker cuántas velas se cargaron, desde qué fuente (`Twelve Data`, `Yahoo Finance` o `Simulador horario`), el último cierre, el `%` frente a la vela anterior y si alguna API externa falló.
- **`EVAL_SIGNAL` / `EVAL_HOLD`:** Evalúa **cada acción** de la lista con precio, `%` de variación de la vela, señal (`BUY`, `SELL` o `HOLD`), *score* base, ajuste histórico (`dynamicScoreBoost`), *score* final y explicación técnica exacta de por qué cumple o no cumple la estrategia en esa vela (`EMA9` vs `EMA21`, rango de 4 velas o extensión en `ATR`).
- **`SCAN_SUMMARY`:** Resume cuántas empresas quedaron en `BUY`, `SELL` y `HOLD`, la ganadora y el ranking completo con porcentajes.
- **`POSITION_HOLD` / `TRADE_OPEN` / `TRADE_CLOSE`:** Explica el seguimiento de posiciones abiertas (`%` y `€` latentes, velas consumidas, `SL` y `TP`), las aperturas aprobadas (cantidad, nocional, `%` de objetivo y peso de comisiones/spread) y los cierres con margen `%` y `PnL` neto.
- **`DECISION_NO_TRADE` / `CAPITAL_SKIP` / `COST_SKIP` / `KILL_SWITCH` / `WORKER_PAUSED`:** Indica el motivo exacto cuando no se compra o se descarta un candidato (modo observador, mercado cerrado, cupo lleno, sin señal en ninguna vela, cortafuegos diario, saldo insuficiente para 1 acción o costes/nocional fuera de límite).
- **`CYCLE_END`:** Confirma el cierre limpio del ciclo y la escritura de los ficheros en disco.

### 2. Filtros y Buscador en el Registro (`index.html`)
- Selector rápido por categorías (**Todas**, **Evaluación y %**, **Decisiones SÍ/NO y filtros**, **Avisos/Errores/Respaldos**) y buscador instantáneo por ticker o palabra clave, con contador de entradas visibles.
