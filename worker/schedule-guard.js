/**
 * Guarda de sesión y deduplicación para ejecuciones automáticas en apertura y cierres horarios.
 * Evita que los cron dobles (verano EDT / invierno EST) o el respaldo de +8 min
 * dupliquen operaciones en la misma apertura o en la misma vela horaria (1h).
 */

export function getNewYorkClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour === '24' ? 0 : map.hour);
  const minute = Number(map.minute);
  const minsOfDay = hour * 60 + minute;
  const dateET = `${map.year}-${map.month}-${map.day}`;
  const isWeekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(map.weekday);

  const openMins = 9 * 60 + 30;  // 09:30 ET
  const closeMins = 16 * 60;      // 16:00 ET
  const isRegularSession = isWeekday && minsOfDay >= openMins && minsOfDay < closeMins;

  // Franja horaria redondeada a la hora ET actual (p. ej. "2026-12-11T09:30" para apertura, "2026-12-11T10" para vela 10h)
  const slotKey =
    minsOfDay >= openMins && minsOfDay < 10 * 60 + 30
      ? `${dateET}_OPEN_0930`
      : `${dateET}_HOUR_${String(hour).padStart(2, '0')}`;

  return {
    dateET,
    weekday: map.weekday,
    hour,
    minute,
    minsOfDay,
    isWeekday,
    isRegularSession,
    slotKey,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ET`,
  };
}

/**
 * Comprueba si este ciclo debe abrir nuevas posiciones o saltarse por estar fuera de hora
 * o ya haberse ejecutado en esta misma franja (apertura o cierre horario).
 */
export function shouldSkipDuplicateSlot(state, clock, forceManual = false) {
  if (forceManual) {
    return { skip: false, reason: 'Ejecución manual forzada' };
  }
  if (!clock.isRegularSession) {
    return {
      skip: true,
      reason: `Mercado US_NYSE cerrado (${clock.label}); el cron alterno UTC se omite automáticamente`,
    };
  }
  if (state?.lastEvaluatedSlotKey === clock.slotKey) {
    return {
      skip: true,
      reason: `Franja ${clock.slotKey} ya evaluada anteriormente; se evita duplicar señal`,
    };
  }
  return { skip: false, reason: 'OK' };
}

/**
 * Registra la franja evaluada en state.json tras completar el ciclo.
 */
export function markSlotEvaluated(state, clock) {
  return {
    ...state,
    lastEvaluatedSlotKey: clock.slotKey,
    lastEvaluatedDateET: clock.dateET,
    lastEvaluatedClockET: clock.label,
  };
}
