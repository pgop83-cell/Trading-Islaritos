# IslaritosFinantials v1.5.4 — Interfaz Adaptada a Móvil (Responsive)

Mejoras de interfaz aplicadas en `index.html`, `manifest.json` y `sw.js`:
1. **Cero desbordamiento horizontal en móvil:** protección `overflow-x: hidden` y `min-width: 0` en contenedores y tarjetas para que nada se salga de la pantalla.
2. **Cabecera y pestañas táctiles adaptadas:** badges compactos en móvil y barra de pestañas (`Panel y Cotización` / `Ajustes y Control`) distribuida al 50% en pantallas estrechas.
3. **Panel de cotización y tarjetas KPI adaptativas:** controles de selección en rejilla táctil, cajas Máximo/Mínimo/Señal apiladas en vertical en móvil, KPIs en 2 columnas (o 1 columna en pantallas < 390 px) y tablas con scroll horizontal contenido dentro de cada tarjeta.
4. **Inputs sin auto-zoom en móvil:** tamaño de fuente de `16px` en campos de formulario para evitar que el navegador del teléfono haga zoom forzado al escribir.
