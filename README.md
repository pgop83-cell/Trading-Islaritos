# HourlyPWA v1.2.0 — Opción 2 (Gráfico en Movimiento + Panel del Worker) y Estado Claro de Cartera

Esta versión incorpora:
- **Ventana de cotización en movimiento (Opción 2):** gráfico SVG con trazo continuo, dirección (`SUBIENDO` / `BAJANDO` / `ESTABLE`), pulso visual de actividad (`EN VIVO` y contador de lecturas) y cuenta atrás hasta el próximo cierre de vela horaria (`HH:00:05`).
- **Respuesta directa en todo momento a tus 4 preguntas:**
  1. Si tienes alguna acción en bolsa ahora mismo (`openPosition` / cabecera / tarjeta superior).
  2. Si está esperando cierre de vela/tiempo y el movimiento visual del precio.
  3. La perspectiva actual (`COMPRAR`, `VENDER` o `ESPERAR` según `lastSignal`).
  4. Qué está haciendo el worker en el servidor y cuándo fue su última ejecución.
- **Apartado de Compras y Ventas Realizadas:** muestra de un vistazo si hay compra abierta ahora mismo, el resumen de compras/ventas cerradas y la tabla del historial.
