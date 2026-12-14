// Estado de la sesión regular de EE. UU. (09:30-16:00 ET, lunes a viernes) para el bucle del workflow.
// Uso: node worker/market-clock.js  ->  imprime "open <min_para_cierre>" o "closed <min_para_apertura_hoy|-1>"
// Código de salida: 0 si el mercado está abierto, 1 si está cerrado.
const parts = Object.fromEntries(
  new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(new Date()).map((p) => [p.type, p.value])
);
const mins = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
const weekday = !['Sat', 'Sun'].includes(parts.weekday);
const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;

if (weekday && mins >= OPEN && mins < CLOSE) {
  console.log(`open ${CLOSE - mins}`);
  process.exit(0);
}
console.log(`closed ${weekday && mins < OPEN ? OPEN - mins : -1}`);
process.exit(1);
