# IslaritosFinantials v1.8.0 — Persistencia Blindada en GitHub (`company_history.json` y `user_ledger.json`)

## ¿Qué incluye esta versión v1.8.0 (Base Definitiva de Datos)?

Esta versión separa por completo el **código de la aplicación** de los **ficheros históricos de datos en GitHub**:

1. **`worker/data/company_history.json`**
   - Guarda la evolución histórica acumulada de todas las empresas en seguimiento (hasta 2.500 puntos por valor), las señales generadas, los eventos de compra/venta por empresa y la calibración dinámica de puntuación.
2. **`worker/data/user_ledger.json`**
   - Libro mayor permanente con:
     - **Todas las compras y ventas** cerradas y posiciones abiertas (`trades`, `openPositions`), incluyendo quién las inició.
     - **Todos los movimientos de la Pasarela de Pago** (`gatewayTransactions`) con el usuario que los realizó.
     - **Auditoría completa de acciones por usuario** (`userActions`: quién arrancó/paró el worker, quién cambió los ajustes, quién lanzó ejecuciones manuales).
3. **Consulta automática al arrancar y respaldo local en 1 clic:**
   - Nada más iniciar sesión, la PWA consulta `state.json`, `company_history.json` y `user_ledger.json` en paralelo.
   - Incluye el botón **`⬇️ Descargar Copia JSON`** en la pestaña *Pasarela de Pago* para guardar en cualquier momento una copia de seguridad local extra.

## Regla de Oro para Actualizaciones Futuras (v1.9.0 en adelante)

- **Esta v1.8.0 es la última versión que incluye la carpeta `worker/data/`** para inicializar los ficheros en tu repositorio.
- En todas las versiones futuras (`v1.9.0+`), los paquetes ZIP **solo contendrán los ficheros de código** (`index.html`, `sw.js`, `manifest.json`, `worker/run.js`, `README.md`), de modo que **nunca podrás sobrescribir ni borrar por error** el histórico de empresas ni las operaciones de los usuarios al copiar y pegar encima de tu carpeta.
