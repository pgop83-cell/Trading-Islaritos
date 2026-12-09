# HourlyPWA v1.5.2 — Indicadores Ampliados de Cartera y Tope Real de Saldo

Mejoras incluidas:
1. **Fila inferior de 4 indicadores en el panel principal:**
   - **Dinero Invertido Ahora** (debajo de Estado Actual Cartera)
   - **Dinero Líquido Sin Invertir** (debajo de Resultado Neto Cerrado)
   - **Ganancia Último Día** (debajo de Posiciones en Juego / Cerradas)
   - **Ganancias Último Mes** (debajo de Última Lectura del Servidor)
2. **Tope estricto al valor actual de la cartera (`worker/run.js`):** ninguna posición puede exceder el saldo disponible (`equity`).
3. **Actualización sin perder datos:** sube `index.html` y `worker/run.js` manteniendo intactos `worker/data/state.json` y `worker/data/logs.json`.
