// Calendario económico y de resultados (gratis) para decidir mejor las compras.
//   1. Forex Factory (sin clave): eventos macro de EE. UU. de la semana (IPC, empleo, Fed...) con su impacto.
//   2. Resultados trimestrales: Finnhub /calendar/earnings (con FINNHUB_API_KEY) o, si no hay clave o falla,
//      el calendario público de Nasdaq (sin clave).
// Reglas que se aplican a las compras (no a las ventas):
//   - Evento macro de impacto ALTO en EE. UU. dentro de la ventana (por defecto 60 min antes / 30 min después): no se abren compras.
//   - La empresa presenta resultados en las próximas horas (por defecto 36 h): no se compra, para no aguantar el salto de precio.
//   - La empresa presentó resultados hace poco (3 días): si superó previsiones de BPA suma al sesgo; si no las alcanzó, resta.

const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

export const CALENDAR_DEFAULTS = {
  macroTtlMs: 4 * 60 * 60 * 1000, // Forex Factory pide no consultar su JSON más de unas pocas veces por hora
  earningsTtlMs: 6 * 60 * 60 * 1000,
  macroBeforeMin: 60,
  macroAfterMin: 30,
  earningsBlackoutHours: 36,
  postEarningsDays: 3,
  surpriseMinPct: 2,
  beatImpact: 0.25,
  missImpact: -0.3
};

async function fetchJson(url, headers = {}, ms = 10000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA_BROWSER, Accept: 'application/json', ...headers }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

// ---------- Fechas en hora de Nueva York ----------
function nyParts(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour), minute: Number(p.minute) };
}
// Instante UTC de una hora local de Nueva York (tiene en cuenta el horario de verano).
export function nyTimeToDate(dateStr, hh, mm) {
  const guess = new Date(`${dateStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`);
  for (let i = 0; i < 2; i++) {
    const p = nyParts(guess);
    const diffMin = (Date.parse(`${p.date}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}:00Z`) - Date.parse(`${dateStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00Z`)) / 60000;
    guess.setTime(guess.getTime() - diffMin * 60000);
  }
  return guess;
}
function addDays(dateStr, n) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const isWeekend = (dateStr) => [0, 6].includes(new Date(`${dateStr}T12:00:00Z`).getUTCDay());

// ---------- 1. Forex Factory ----------
export function parseForexFactory(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((r) => r && (r.country === 'USD' || r.country === 'US') && ['High', 'Medium'].includes(r.impact))
    .map((r) => ({
      title: String(r.title || '').trim(),
      ts: new Date(r.date).toISOString(),
      impact: r.impact === 'High' ? 'ALTO' : 'MEDIO',
      forecast: r.forecast || '',
      previous: r.previous || '',
      actual: r.actual || ''
    }))
    .filter((e) => e.title && !Number.isNaN(Date.parse(e.ts)))
    .sort((a, b) => a.ts.localeCompare(b.ts));
}

async function macroFromForexFactory() {
  const rows = await fetchJson('https://nfs.faireconomy.media/ff_calendar_thisweek.json');
  return parseForexFactory(rows);
}

// ---------- 2. Resultados trimestrales ----------
const num = (v) => {
  if (v == null || v === '' || v === 'N/A') return null;
  const s = String(v).replace(/[$,\s]/g, '');
  const neg = /^\(.*\)$/.test(s);
  const n = Number(s.replace(/[()]/g, ''));
  return Number.isFinite(n) ? (neg ? -n : n) : null;
};
// Hora del anuncio: bmo = antes de la apertura, amc = tras el cierre, null = no se sabe.
function earningsTs(date, hour) {
  if (hour === 'amc') return nyTimeToDate(date, 16, 5).toISOString();
  return nyTimeToDate(date, 8, 0).toISOString(); // bmo o desconocida: se asume antes de abrir (lo más prudente)
}

export function parseFinnhubEarnings(json, symbols) {
  const want = new Set(symbols);
  const out = {};
  for (const r of json?.earningsCalendar || []) {
    if (!want.has(r.symbol) || !r.date) continue;
    const hour = r.hour === 'bmo' ? 'bmo' : r.hour === 'amc' ? 'amc' : null;
    (out[r.symbol] ||= []).push({
      date: r.date, hour, ts: earningsTs(r.date, hour),
      epsEstimate: num(r.epsEstimate), epsActual: num(r.epsActual), source: 'Finnhub'
    });
  }
  return out;
}

export function parseNasdaqEarnings(json, date, symbols) {
  const want = new Set(symbols);
  const out = {};
  for (const r of json?.data?.rows || []) {
    const sym = String(r.symbol || '').toUpperCase();
    if (!want.has(sym)) continue;
    const t = String(r.time || '');
    const hour = /pre-market/.test(t) ? 'bmo' : /after-hours/.test(t) ? 'amc' : null;
    (out[sym] ||= []).push({
      date, hour, ts: earningsTs(date, hour),
      epsEstimate: num(r.epsForecast), epsActual: num(r.eps), source: 'Nasdaq'
    });
  }
  return out;
}

async function earningsFromFinnhub(symbols, from, to, key) {
  const json = await fetchJson(`https://finnhub.io/api/v1/calendar/earnings?from=${from}&to=${to}&token=${encodeURIComponent(key)}`);
  return parseFinnhubEarnings(json, symbols);
}

async function earningsFromNasdaq(symbols, from, to) {
  const out = {};
  let ok = 0;
  let lastErr = null;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (isWeekend(d)) continue;
    try {
      const json = await fetchJson(`https://api.nasdaq.com/api/calendar/earnings?date=${d}`, { Origin: 'https://www.nasdaq.com', Referer: 'https://www.nasdaq.com/' });
      for (const [sym, list] of Object.entries(parseNasdaqEarnings(json, d, symbols))) (out[sym] ||= []).push(...list);
      ok++;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!ok && lastErr) throw lastErr;
  return out;
}

// ---------- Actualización con caché (se guarda en state.calendar) ----------
export async function refreshCalendar(prev, symbols, now = new Date(), opts = {}) {
  const cfg = { ...CALENDAR_DEFAULTS, ...opts };
  const cal = prev && prev.schema === 1 ? { ...prev } : { schema: 1, macro: [], earnings: {}, sources: [], sourcesFailed: [] };
  const nowMs = now.getTime();
  const failed = [];
  const sources = new Set(cal.sources || []);

  const macroWeek = nyParts(now).date;
  const macroStale = !cal.macroUpdatedAt || nowMs - Date.parse(cal.macroUpdatedAt) > cfg.macroTtlMs
    // El JSON de Forex Factory es "esta semana": el lunes se vuelve a pedir aunque la caché sea reciente.
    || (new Date(`${macroWeek}T12:00:00Z`).getUTCDay() === 1 && nyParts(new Date(Date.parse(cal.macroUpdatedAt))).date !== macroWeek);
  const retryOk = (k) => !cal[k] || nowMs - Date.parse(cal[k]) > 30 * 60000; // tras un fallo, se espera 30 min
  if (macroStale && retryOk('macroFailedAt')) {
    try {
      cal.macro = await macroFromForexFactory();
      cal.macroUpdatedAt = now.toISOString();
      sources.add('Forex Factory');
    } catch (err) {
      failed.push(`Forex Factory: ${err.message}`);
      cal.macroFailedAt = now.toISOString();
    }
  }

  const want = [...new Set(symbols)];
  const missing = want.some((s) => !(s in (cal.earnings || {})));
  if ((!cal.earningsUpdatedAt || nowMs - Date.parse(cal.earningsUpdatedAt) > cfg.earningsTtlMs || missing) && retryOk('earningsFailedAt')) {
    const today = nyParts(now).date;
    const from = addDays(today, -(cfg.postEarningsDays + 2));
    const to = addDays(today, 7);
    let got = null;
    const key = process.env.FINNHUB_API_KEY;
    if (key) {
      try {
        got = await earningsFromFinnhub(want, from, to, key);
        sources.add('Finnhub (resultados)');
      } catch (err) {
        failed.push(`Finnhub resultados: ${err.message}`);
      }
    }
    if (!got) {
      try {
        got = await earningsFromNasdaq(want, from, to);
        sources.add('Nasdaq (resultados)');
      } catch (err) {
        failed.push(`Nasdaq resultados: ${err.message}`);
      }
    }
    if (got) {
      cal.earnings = Object.fromEntries(want.map((s) => [s, (got[s] || []).sort((a, b) => a.ts.localeCompare(b.ts))]));
      cal.earningsUpdatedAt = now.toISOString();
    } else {
      cal.earningsFailedAt = now.toISOString();
    }
  }

  cal.sources = [...sources];
  cal.sourcesFailed = failed;
  return cal;
}

// ---------- Reglas ----------
// Evento macro de impacto alto cerca: devuelve el evento que bloquea las compras, o null.
export function macroBlock(cal, now = new Date(), opts = {}) {
  const cfg = { ...CALENDAR_DEFAULTS, ...opts };
  const nowMs = now.getTime();
  for (const e of cal?.macro || []) {
    if (e.impact !== 'ALTO') continue;
    const diffMin = (Date.parse(e.ts) - nowMs) / 60000;
    if (diffMin <= cfg.macroBeforeMin && diffMin >= -cfg.macroAfterMin) return { ...e, minutesTo: Math.round(diffMin) };
  }
  return null;
}

export function upcomingMacro(cal, now = new Date(), limit = 8) {
  const nowMs = now.getTime() - 60 * 60000;
  return (cal?.macro || []).filter((e) => Date.parse(e.ts) >= nowMs).slice(0, limit);
}

// Información de resultados para una empresa y su efecto en la compra.
export function earningsInfo(cal, symbol, now = new Date(), opts = {}) {
  const cfg = { ...CALENDAR_DEFAULTS, ...opts };
  const list = cal?.earnings?.[symbol] || [];
  const nowMs = now.getTime();
  const next = list.find((e) => Date.parse(e.ts) > nowMs) || null;
  const last = [...list].reverse().find((e) => Date.parse(e.ts) <= nowMs) || null;

  let block = null;
  if (next) {
    const hoursTo = (Date.parse(next.ts) - nowMs) / 3600000;
    if (hoursTo <= cfg.earningsBlackoutHours) {
      block = { ...next, hoursTo: Number(hoursTo.toFixed(1)) };
    }
  }

  let impact = 0;
  let surprisePct = null;
  let reason = '';
  if (last && last.epsActual != null && last.epsEstimate != null && nowMs - Date.parse(last.ts) <= cfg.postEarningsDays * 86400000) {
    const base = Math.max(Math.abs(last.epsEstimate), 0.01);
    surprisePct = Number((((last.epsActual - last.epsEstimate) / base) * 100).toFixed(1));
    if (surprisePct >= cfg.surpriseMinPct) {
      impact = cfg.beatImpact;
      reason = `Resultados del ${last.date}: BPA ${last.epsActual} frente a ${last.epsEstimate} previsto (+${surprisePct} %)`;
    } else if (surprisePct <= -cfg.surpriseMinPct) {
      impact = cfg.missImpact;
      reason = `Resultados del ${last.date}: BPA ${last.epsActual} frente a ${last.epsEstimate} previsto (${surprisePct} %)`;
    }
  }

  return {
    next: next ? { date: next.date, hour: next.hour, ts: next.ts, epsEstimate: next.epsEstimate, source: next.source } : null,
    last: last ? { date: last.date, hour: last.hour, ts: last.ts, epsEstimate: last.epsEstimate, epsActual: last.epsActual, source: last.source } : null,
    block,
    impact,
    surprisePct,
    reason
  };
}

export const HOUR_LABEL = { bmo: 'antes de la apertura', amc: 'tras el cierre' };
