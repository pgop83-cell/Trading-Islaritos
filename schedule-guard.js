/**
 * Guarda de sesión y apertura de Wall Street (America/New_York).
 * - Filtra los cron fuera de sesión regular US_NYSE (09:30 - 16:00 ET) cuando no hay posiciones abiertas,
 *   evitando gastar consultas de Twelve Data cuando el cron alterno de verano/invierno salta fuera de hora.
 * - Marca la apertura exacta (09:30 - 09:44 ET) para registrar el disparo automático de apertura de sesión.
 */

function getNewYorkClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = Number(map.hour === '24' ? 0 : map.hour);
  const minute = Number(map.minute);
  const minsOfDay = hour * 60 + minute;
  const dateET = `${map.year}-${map.month}-${map.day}`;
  const isWeekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(map.weekday);

  const openMins = 9 * 60 + 30;  // 09:30 ET
  const closeMins = 16 * 60;      // 16:00 ET
  const isRegularSession = isWeekday && minsOfDay >= openMins && minsOfDay <= closeMins;
  const isOpeningWindow = isWeekday && minsOfDay >= openMins && minsOfDay <= (9 * 60 + 44);

  const slotKey = isOpeningWindow
    ? `${dateET}_OPEN_0930`
    : `${dateET}_H${String(hour).padStart(2, '0')}_M${String(Math.floor(minute / 5) * 5).padStart(2, '0')}`;

  return {
    dateET,
    weekday: map.weekday,
    hour,
    minute,
    minsOfDay,
    isWeekday,
    isRegularSession,
    isOpeningWindow,
    slotKey,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ET`
  };
}

function shouldSkipOutOfSessionSlot(state, clock, forceManual = false) {
  if (forceManual) {
    return { skip: false, reason: 'Ejecución manual forzada (workflow_dispatch)' };
  }
  if (!clock.isRegularSession) {
    return {
      skip: true,
      reason: `Mercado US_NYSE cerrado (${clock.label}); cron fuera de horario regular omitido para ahorrar cuota API`
    };
  }
  if (clock.isOpeningWindow && state && state.lastOpeningDateET === clock.dateET) {
    return {
      skip: false,
      isOpeningAlreadyDone: true,
      reason: `Apertura ${clock.dateET} ya registrada; continuando seguimiento intradía normal`
    };
  }
  return { skip: false, isOpeningAlreadyDone: false, reason: 'OK' };
}

// Fix v1.9.5: función que run.js importaba pero no existía; evita repetir la misma franja (p. ej. cron de respaldo de apertura)
function shouldSkipDuplicateSlot(state, clock, forceManual = false) {
  if (forceManual) {
    return { skip: false, reason: 'Ejecución manual forzada (workflow_dispatch)' };
  }
  if (state && state.lastEvaluatedSlotKey && state.lastEvaluatedSlotKey === clock.slotKey) {
    return { skip: true, reason: `Franja ${clock.slotKey} ya evaluada; ejecución duplicada omitida para ahorrar cuota API` };
  }
  return { skip: false, reason: 'OK' };
}

function markSlotEvaluated(state, clock) {
  const next = {
    ...state,
    lastEvaluatedSlotKey: clock.slotKey,
    lastEvaluatedDateET: clock.dateET,
    lastEvaluatedClockET: clock.label
  };
  if (clock.isOpeningWindow) {
    next.lastOpeningDateET = clock.dateET;
    next.lastOpeningClockET = clock.label;
  }
  return next;
}

module.exports = {
  getNewYorkClock,
  shouldSkipOutOfSessionSlot,
  shouldSkipDuplicateSlot,
  markSlotEvaluated
};
