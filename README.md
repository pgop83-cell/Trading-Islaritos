# IslaritosFinantials v1.6.0 — Pestaña de Histórico por Empresa, Márgenes y Vista Móvil Orgánica

Novedades incluidas en esta versión:
1. **Nueva pestaña `📈 Histórico por Empresa`:**
   - Selector táctil horizontal con todas las empresas en seguimiento y su resultado acumulado.
   - Gráfico SVG interactivo por empresa con curva de precios, media móvil (EMA), marcadores de **Compra (`▲ C`)**, **Venta (`▼ V`)** con **margen %**, y líneas de unión verde/roja entre entrada y salida.
   - Tarjetas resumen por valor: operaciones realizadas, margen neto acumulado, margen medio por cierre, rango histórico y ajuste dinámico aplicado al `score`.
   - Tabla detallada con cada compra, venta y margen en euros y porcentaje.
2. **Motor dinámico con memoria por empresa (`worker/run.js`):**
   - Guarda en `state.json` (`historyBySymbol`) hasta 160 puntos históricos por empresa, los eventos de compra/venta con su margen porcentual y recalibra ligeramente el `score` según el historial reciente de acierto de cada valor.
3. **Visión orgánica en móvil (`index.html`):**
   - En pantallas de teléfono (`<= 768 px`), las tablas de operaciones, ranking y detalle histórico se transforman automáticamente en **tarjetas individuales limpias** con etiquetas a la izquierda y valores alineados a la derecha, eliminando el scroll horizontal incómodo en tablas.
   - Barra de pestañas táctil deslizable en una sola línea.
