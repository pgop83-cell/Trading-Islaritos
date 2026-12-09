# HourlyPWA v1.4.0 — Control de Perfil/Riesgo, Tabla de Posiciones en Juego (1 a 15+) y Barra Verde de Vela

Novedades de esta versión:
1. **Panel de Configuración Operativa editable desde la PWA:** permite cambiar Perfil de Estrategia (`conservative`, `balanced`, `dynamic`), Modo de Riesgo (`prudent`, `standard`, `small_capital`), Modo de Acción (`autopilot`, `observer`), Mercado, Símbolo y Vela (`1h` / `2h`) y guardar directamente en `worker/data/state.json` en GitHub.
2. **Tabla "Posiciones Abiertas Actualmente (En Juego — 1 a 15+)":** con la misma estructura visual que el historial de compras/ventas cerradas, mostrando cada posición activa (sea 1 o hasta 15+), fecha y hora exacta de compra, cantidad, precio de entrada, precio actual y PnL latente, Stop Loss, Take Profit, previsión de venta/cierre y cuenta atrás en vivo hasta fin de vela.
3. **Barra verde de progreso de vela debajo de la línea de cotización:** muestra visualmente el porcentaje transcurrido y el tiempo restante de la vela en curso.
