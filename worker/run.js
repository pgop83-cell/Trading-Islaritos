import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateMarketContext } from './context.js';
import { buildEntryContext, buildCloseRecord, recordOpen, recordClose, recordSkip, recordExplanation, backfillFromLedger } from './trade-journal.js';
import { explainTradeEvent, callGemini } from './trade-explainer.js';
import { writeBotStatus, summarizeData, detectRunner } from './bot-status.mjs';
import os from 'node:os';

export const DEFAULT_WATCHLIST = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL',
  'META', 'TSLA', 'JPM', 'V', 'XOM',
  'SPY', 'QQQ', 'AMD', 'NFLX', 'UNH',
  // v2: 10 empresas grandes de sectores que faltaban (semis, salud, consumo, pagos, software, banca)
  'AVGO', 'LLY', 'WMT', 'MA', 'COST',
  'ORCL', 'HD', 'BAC', 'KO', 'CRM'
];
export const MAX_WATCHLIST = 25;
const WATCHLIST_VERSION = 2;
const NEW_IN_V2 = ['AVGO', 'LLY', 'WMT', 'MA', 'COST', 'ORCL', 'HD', 'BAC', 'KO', 'CRM'];

const COMPANY_NAMES = {
  AAPL: 'Apple Inc.', MSFT: 'Microsoft Corp.', NVDA: 'NVIDIA Corp.', AMZN: 'Amazon.com Inc.', GOOGL: 'Alphabet Inc.',
  META: 'Meta Platforms', TSLA: 'Tesla Inc.', JPM: 'JPMorgan Chase', V: 'Visa Inc.', XOM: 'Exxon Mobil',
  SPY: 'S&P 500 ETF', QQQ: 'Nasdaq 100 ETF', AMD: 'AMD Inc.', NFLX: 'Netflix Inc.', UNH: 'UnitedHealth',
  AVGO: 'Broadcom Inc.', LLY: 'Eli Lilly', WMT: 'Walmart Inc.', MA: 'Mastercard', COST: 'Costco Wholesale',
  ORCL: 'Oracle Corp.', HD: 'Home Depot', BAC: 'Bank of America', KO: 'Coca-Cola Co.', CRM: 'Salesforce Inc.'
};

export const RISK_PROFILES = {
  conservador: {
    id: 'conservador',
    label: 'Conservador',
    description: 'Pocas posiciones simultáneas, mayor exigencia de ruptura y menor tamaño por operación.',
    breakoutBars: 3,
    minSignalScore: 1.25,
    maxConcurrent: 3,
    maxBarsHold: 5,
    minNotional: 150,
    maxPositionCashPct: 0.25,
    stopLossPct: 2.0,
    takeProfitPct: 4.0,
    riskPerTradePct: 0.5,
    stopAtrMult: 1.5,
    takeProfitR: 2.0,
    trailAtrMult: 1.5,
    maxDailyLossPct: 1.5,
    cooldownHours: 24,
    trendFilter: true
  },
  moderado: {
    id: 'moderado',
    label: 'Moderado',
    description: 'Equilibrio entre frecuencia de ruptura, cupo de posiciones y tamaño en función de la caja.',
    breakoutBars: 2,
    minSignalScore: 0.8,
    maxConcurrent: 5,
    maxBarsHold: 7,
    minNotional: 100,
    maxPositionCashPct: 0.40,
    stopLossPct: 3.5,
    takeProfitPct: 7.0,
    riskPerTradePct: 1.0,
    stopAtrMult: 1.5,
    takeProfitR: 2.0,
    trailAtrMult: 2.0,
    maxDailyLossPct: 2.0,
    cooldownHours: 24,
    trendFilter: true
  },
  agresivo: {
    id: 'agresivo',
    label: 'Agresivo',
    description: 'Mayor rotación en rupturas de 2 velas, más posiciones simultáneas y mayor asignación por entrada.',
    breakoutBars: 2,
    minSignalScore: 0.55,
    maxConcurrent: 8,
    maxBarsHold: 10,
    minNotional: 100,
    maxPositionCashPct: 0.60,
    stopLossPct: 5.0,
    takeProfitPct: 10.0,
    riskPerTradePct: 1.5,
    stopAtrMult: 2.0,
    takeProfitR: 2.5,
    trailAtrMult: 2.5,
    maxDailyLossPct: 3.0,
    cooldownHours: 12,
    trendFilter: true
  }
};

// Campos de riesgo que se guardan en state.riskConfig (los que no estén guardados salen del perfil).
const RISK_FIELDS = [
  'breakoutBars', 'minSignalScore', 'maxConcurrent', 'maxBarsHold', 'minNotional', 'maxPositionCashPct',
  'stopLossPct', 'takeProfitPct', 'riskPerTradePct', 'stopAtrMult', 'takeProfitR', 'trailAtrMult',
  'maxDailyLossPct', 'cooldownHours', 'minAtrPct'
];

const BASE_PATHS = {
  market: 'US_NYSE',
  timeframe: '1h',
  allowSingleShareIfAffordable: true,
  compoundProfits: true,
  independentEntriesByCash: true,
  contextCacheTtlMs: 3 * 60 * 60 * 1000,
  skipWhenMarketClosed: process.env.SKIP_WHEN_CLOSED !== 'false',
  statePath: path.resolve('state.json'),
  logsPath: path.resolve('logs.json'),
  historyPath: path.resolve('worker/data/company_history.json'),
  ledgerPath: path.resolve('worker/data/user_ledger.json')
};

// Reglas elegidas a partir del estudio nocturno (worker/reglas-estudio.json). Tienen prioridad sobre lo guardado
// en state.json y sobre el perfil; las variables de entorno siguen mandando sobre todo.
function readStudyRules() {
  try {
    const r = JSON.parse(fs.readFileSync(path.resolve('worker/reglas-estudio.json'), 'utf8'));
    return r && r.activo !== false && r.reglas ? r.reglas : {};
  } catch {
    return {};
  }
}

// Reinicio pedido en worker/reinicio.json: se hace una sola vez por "id" (state.reinicio guarda el último hecho).
export function pendingReset(state, file = path.resolve('worker/reinicio.json')) {
  try {
    const r = JSON.parse(fs.readFileSync(file, 'utf8'));
    return r?.id && Number(r.capital) > 0 && state.reinicio?.id !== r.id ? r : null;
  } catch {
    return null;
  }
}

function resolveRiskConfig(existingState = {}) {
  const savedRisk = { ...(existingState.riskConfig || {}), ...readStudyRules() };
  const rawProfile = String(process.env.RISK_PROFILE || savedRisk.profile || 'moderado').toLowerCase();
  const profileKey = RISK_PROFILES[rawProfile] ? rawProfile : 'moderado';
  const preset = RISK_PROFILES[profileKey];

  const numOrDefault = (envVal, savedVal, defVal) => {
    if (envVal !== undefined && envVal !== '') return Number(envVal);
    if (savedVal !== undefined && savedVal !== null && savedVal !== '') return Number(savedVal);
    return defVal;
  };

  // Variable de entorno en MAYÚSCULAS_CON_GUIONES (p. ej. RISK_PER_TRADE_PCT) > valor guardado > perfil.
  const envName = (k) => k.replace(/[A-Z]/g, (m) => '_' + m).toUpperCase();
  const fields = Object.fromEntries(RISK_FIELDS.map((k) => [k, numOrDefault(process.env[envName(k)], savedRisk[k], preset[k] ?? 0)]));
  const trendEnv = process.env.TREND_FILTER;
  const trendFilter = trendEnv !== undefined && trendEnv !== '' ? trendEnv !== 'false' : (savedRisk.trendFilter ?? preset.trendFilter);

  return {
    ...BASE_PATHS,
    profile: profileKey,
    profileLabel: preset.label,
    profileDescription: preset.description,
    ...fields,
    trendFilter
  };
}

function getUsMarketClock(now = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = Object.fromEntries(formatter.formatToParts(now).map((p) => [p.type, p.value]));
  const weekday = parts.weekday;
  const hour = Number(parts.hour);
  const minute = Number(parts.minute);
  const totalMinutes = hour * 60 + minute;
  const isWeekday = !['Sat', 'Sun'].includes(weekday);
  const openMinutes = 9 * 60 + 30;
  const closeMinutes = 16 * 60;
  const isOpen = isWeekday && totalMinutes >= openMinutes && totalMinutes < closeMinutes;

  return {
    label: `${parts.hour}:${parts.minute} ET`,
    weekday,
    isOpen,
    minsToClose: Math.max(0, closeMinutes - totalMinutes),
    sessionWindow: '09:30 - 16:00 ET (15:30 - 22:00 ES)'
  };
}

function readJsonSafe(filePath, fallback) {
  if (!fs.existsSync(filePath)) return fallback;
  try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return fallback; }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function buildAlpacaHeaders() {
  const key = process.env.ALPACA_API_KEY;
  const secret = process.env.ALPACA_API_SECRET;
  if (!key || !secret) return null;
  return {
    'APCA-API-KEY-ID': key,
    'APCA-API-SECRET-KEY': secret,
    'Content-Type': 'application/json'
  };
}

function calcEma(values, period = 21) {
  if (!values.length) return 0;
  const k = 2 / (period + 1);
  let ema = values[0];
  for (let i = 1; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
  }
  return Number(ema.toFixed(2));
}

// ATR (rango verdadero medio) simple de las últimas `period` velas.
export function calcAtr(candles, period = 14) {
  if (!Array.isArray(candles) || candles.length < 2) return 0;
  const trs = [];
  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = candles[i - 1].close;
    trs.push(Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose)));
  }
  const last = trs.slice(-period);
  return last.reduce((a, b) => a + b, 0) / last.length;
}

// Minutos desde medianoche en Nueva York de un instante.
function nyMinutes(ts) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false
  }).formatToParts(new Date(ts)).map((p) => [p.type, p.value]));
  return (Number(parts.hour) % 24) * 60 + Number(parts.minute);
}

// ¿La vela de 1h que empieza en `ts` ya ha cerrado? La última de la sesión (15:30 ET) dura solo 30 min.
export function isBarClosed(ts, now = new Date(), barMinutes = 60) {
  const startMs = new Date(ts).getTime();
  const nowMs = new Date(now).getTime();
  if (nyDate(ts) !== nyDate(nowMs)) return true;
  const minsToSessionClose = 16 * 60 - nyMinutes(ts);
  const lengthMin = minsToSessionClose > 0 ? Math.min(barMinutes, minsToSessionClose) : barMinutes;
  return nowMs >= startMs + lengthMin * 60000;
}

// Fecha (AAAA-MM-DD) de una vela en la hora de Nueva York.
function nyDate(ts) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ts));
}

// ¿Hay un sábado o domingo entre la fecha de la vela "from" y la de "to"?
export function crossesWeekend(fromTs, toTs) {
  const a = new Date(nyDate(fromTs) + 'T12:00:00Z');
  const b = new Date(nyDate(toTs) + 'T12:00:00Z');
  for (let d = new Date(a.getTime() + 86400000); d < b; d = new Date(d.getTime() + 86400000)) {
    const wd = d.getUTCDay();
    if (wd === 0 || wd === 6) return true;
  }
  return false;
}

export function evaluateBreakout(candles, cfg, contextBias = 0) {
  const lookbackBars = cfg.breakoutBars;
  const threshold = cfg.minSignalScore;

  if (!Array.isArray(candles) || candles.length < lookbackBars + 1) {
    return { signal: 'HOLD', baseScore: 0, contextBias, score: 0, reason: 'Datos insuficientes' };
  }

  const last = candles[candles.length - 1];
  const windowCandles = candles.slice(-(lookbackBars + 1), -1);

  // Las velas de días anteriores valen (p. ej. ayer), salvo que haya un fin de semana de por medio:
  // el lunes hay que esperar a tener las N velas de referencia del propio lunes.
  if (last.ts && windowCandles.some((c) => c.ts && crossesWeekend(c.ts, last.ts))) {
    const sinceWeekend = candles.slice(0, -1).filter((c) => c.ts && !crossesWeekend(c.ts, last.ts)).length;
    return {
      signal: 'HOLD', baseScore: 0, contextBias, score: 0,
      reason: `ESPERAR · Fin de semana de por medio: hay ${sinceWeekend} de ${lookbackBars} velas de referencia desde la reapertura · Perfil ${cfg.profileLabel}`
    };
  }
  const prevDayBars = last.ts ? windowCandles.filter((c) => c.ts && nyDate(c.ts) !== nyDate(last.ts)).length : 0;
  const prevDayNote = prevDayBars ? ` · incluye ${prevDayBars} vela(s) del día anterior` : '';

  const highN = Math.max(...windowCandles.map((c) => c.high));
  const lowN = Math.min(...windowCandles.map((c) => c.low));
  const candleChangePct = last.open ? ((last.close - last.open) / last.open) * 100 : 0;

  if (last.close > highN && candleChangePct > 0) {
    const breakPct = ((last.close - highN) / highN) * 100;
    const baseScore = Number((Math.abs(candleChangePct) + Math.max(0.1, breakPct) * 10).toFixed(3));
    const finalScore = Number(Math.max(0, baseScore + contextBias).toFixed(3));
    return {
      signal: finalScore >= threshold ? 'BUY' : 'HOLD',
      baseScore, contextBias, score: finalScore,
      reason: `Ruptura alcista ${lookbackBars}v (+${breakPct.toFixed(2)}% vs máx ${highN.toFixed(2)}${prevDayNote}) · Umbral ${threshold.toFixed(2)} · Sesgo ${contextBias >= 0 ? '+' : ''}${contextBias.toFixed(2)}`
    };
  }

  if (last.close < lowN && candleChangePct < 0) {
    const breakPct = ((last.close - lowN) / lowN) * 100;
    const baseScore = Number((Math.abs(candleChangePct) + Math.abs(Math.min(-0.1, breakPct)) * 10).toFixed(3));
    const finalScore = Number(Math.max(0, baseScore - contextBias).toFixed(3));
    return {
      signal: finalScore >= threshold ? 'SELL' : 'HOLD',
      baseScore, contextBias, score: finalScore,
      reason: `Ruptura bajista ${lookbackBars}v (${breakPct.toFixed(2)}% vs mín ${lowN.toFixed(2)}${prevDayNote}) · Umbral ${threshold.toFixed(2)} · Sesgo ${contextBias >= 0 ? '+' : ''}${contextBias.toFixed(2)}`
    };
  }

  return {
    signal: 'HOLD',
    baseScore: 0, contextBias, score: 0,
    reason: `NO OPERAR · Dentro del rango ${lookbackBars}v [${lowN.toFixed(2)}..${highN.toFixed(2)}] · Perfil ${cfg.profileLabel}`
  };
}

function getTwelveDataKey() {
  // Los workflows han usado dos nombres distintos para el mismo secret.
  return process.env.TWELVE_DATA_API_KEY || process.env.TWELVE_DATA_KEY || '';
}

async function fetchTwelveData(symbol, timeframe, tdKey) {
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(symbol)}&interval=${timeframe}&outputsize=40&timezone=UTC&apikey=${encodeURIComponent(tdKey)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Twelve Data HTTP ${res.status}`);
  const data = await res.json();
  if (!Array.isArray(data?.values) || data.values.length === 0) {
    throw new Error(`Twelve Data sin velas (${data?.message || data?.status || 'respuesta vacía'})`);
  }
  return data.values.slice().reverse().map((v) => ({
    ts: new Date(String(v.datetime).replace(' ', 'T') + 'Z').toISOString(),
    open: Number(v.open),
    high: Number(v.high),
    low: Number(v.low),
    close: Number(v.close),
    volume: Number(v.volume || 0)
  }));
}

async function fetchYahooCandles(symbol) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=10d&interval=1h`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
  const json = await res.json();
  const result = json?.chart?.result?.[0];
  const ts = result?.timestamp || [];
  const q = result?.indicators?.quote?.[0] || {};
  const candles = [];
  for (let i = 0; i < ts.length; i++) {
    const close = q.close?.[i];
    if (close == null || Number.isNaN(close)) continue;
    candles.push({
      ts: new Date(ts[i] * 1000).toISOString(),
      open: Number(q.open?.[i] ?? close),
      high: Number(q.high?.[i] ?? close),
      low: Number(q.low?.[i] ?? close),
      close: Number(close),
      volume: Number(q.volume?.[i] ?? 0)
    });
  }
  if (!candles.length) throw new Error('Yahoo sin velas');
  return candles.slice(-40);
}

async function fetchCandles(symbol, timeframe, warn) {
  const tdKey = getTwelveDataKey();
  if (tdKey) {
    try {
      return { candles: await fetchTwelveData(symbol, timeframe, tdKey), source: 'twelvedata' };
    } catch (err) {
      warn(`[DATA_WARN] ${symbol}: ${err.message}; se usa Yahoo Finance`);
    }
  }
  try {
    return { candles: await fetchYahooCandles(symbol), source: 'yahoo' };
  } catch (err) {
    warn(`[DATA_ERR] ${symbol}: sin cotización (${err.message})`);
    return { candles: [], source: 'none' };
  }
}

// Recorre las velas posteriores a la entrada en orden y recalcula el stop desde cero en cada ciclo:
// - Si la vela abre por debajo del stop (hueco), la venta se apunta al precio de apertura, no al stop.
// - Al ganar 1R (la distancia inicial al stop) el stop sube a precio de entrada (break-even).
// - Desde ahí el stop sigue al máximo alcanzado a `trailAtrMult` ATR de distancia.
export function evaluateExit(position, candles, lastPrice, signal, cfg) {
  const after = candles.filter((c) => c.ts > (position.entryBarTs || position.openedAt));
  const entry = Number(position.entryPrice);
  const initialStop = Number(position.initialStopPrice ?? position.stopLossPrice);
  const riskPerShare = entry - initialStop;
  const trailDist = Number(position.atrAtEntry || 0) * Number(cfg.trailAtrMult || 0);
  let stop = initialStop;
  let highest = entry;
  let lowest = entry;
  let stopKind = 'STOP_LOSS';

  for (let i = 0; i < after.length; i++) {
    const c = after[i];
    const barsHeld = i + 1;
    lowest = Math.min(lowest, c.low);
    if (c.open <= stop) return { reason: `${stopKind} (hueco)`, price: c.open, stop, highest, lowest, barsHeld };
    if (c.low <= stop) return { reason: stopKind, price: stop, stop, highest, lowest, barsHeld };
    if (c.high >= position.takeProfitPrice) return { reason: 'TAKE_PROFIT', price: position.takeProfitPrice, stop, highest: Math.max(highest, c.high), lowest, barsHeld };
    highest = Math.max(highest, c.high);
    if (riskPerShare > 0 && highest >= entry + riskPerShare) {
      let next = Math.max(stop, entry);
      if (trailDist > 0) next = Math.max(next, highest - trailDist);
      if (next > stop) { stop = next; stopKind = stop > entry ? 'TRAILING_STOP' : 'BREAK_EVEN'; }
    }
  }
  const barsHeld = after.length;
  const meta = { stop: Number(stop.toFixed(2)), highest, lowest, barsHeld };
  if (barsHeld >= cfg.maxBarsHold && lastPrice > 0) return { reason: `MAX_BARS_HOLD (${barsHeld} velas)`, price: lastPrice, ...meta };
  if (signal === 'SELL' && lastPrice > 0) return { reason: 'SEÑAL_BAJISTA', price: lastPrice, ...meta };
  return { reason: null, ...meta };
}

async function generateVerbalContext({ clock, cfg, availableCash, positions, evaluations, actionsTaken }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const movers = evaluations
    .filter((e) => e.signal !== 'HOLD')
    .slice(0, 4)
    .map((e) => `${e.symbol} (${e.signal}, score ${e.score}, sesgo ${e.contextBias >= 0 ? '+' : ''}${e.contextBias})`)
    .join('; ');
  const holdCount = evaluations.filter((e) => e.signal === 'HOLD').length;

  const fallbackText = actionsTaken.length > 0
    ? `Con el perfil ${cfg.profileLabel} (${cfg.breakoutBars} velas, máx. ${cfg.maxConcurrent} posiciones), en este cierre (${clock.label}) se han ejecutado ${actionsTaken.length} operación(es): ${actionsTaken.join(', ')}. Dinero libre: ${availableCash} €.`
    : `Con el perfil ${cfg.profileLabel} (${cfg.breakoutBars} velas de ruptura y límite de ${cfg.maxConcurrent} posiciones), en este cierre (${clock.label}) no se han abierto operaciones porque ${holdCount} de ${evaluations.length} empresas siguen dentro de rango. Dinero libre: ${availableCash} €.`;

  if (!apiKey) {
    return { text: fallbackText, source: 'resumen-local (sin GEMINI_API_KEY)', updatedAt: new Date().toISOString() };
  }

  const prompt = `Eres el asistente de una aplicación de inversión personal. Explica en español, de forma cercana, clara y SIN jerga técnica ni siglas (evita palabras como ATR, EMA, nocional, timeframe o score), qué está pasando ahora mismo en la cartera con el perfil de riesgo ${cfg.profileLabel}. Usa 3 o 4 frases cortas y directas.

Datos reales:
- Perfil de riesgo activo: ${cfg.profileLabel} (ruptura de ${cfg.breakoutBars} velas, hasta ${cfg.maxConcurrent} posiciones abiertas, pérdida máxima por operación ${cfg.stopLossPct}%)
- Hora mercado EE. UU.: ${clock.label} (Abierto: ${clock.isOpen ? 'Sí' : 'No'})
- Operaciones ejecutadas ahora: ${actionsTaken.length > 0 ? actionsTaken.join(' | ') : 'Ninguna'}
- Empresas con movimiento destacado: ${movers || 'Ninguna rompió rango'}
- Empresas sin señal clara (esperando): ${holdCount} de ${evaluations.length}
- Posiciones abiertas actualmente: ${positions.length}
- Dinero libre disponible: ${availableCash} €`;

  try {
    const g = await callGemini(prompt, { maxOutputTokens: 400 });
    if (g) return { text: g.text, source: g.source, updatedAt: new Date().toISOString() };
  } catch (err) {
    console.warn('[GEMINI_CONTEXT_WARN]', err.message);
  }
  return { text: fallbackText, source: 'resumen-local (fallback)', updatedAt: new Date().toISOString() };
}

async function run() {
  const now = new Date();
  const clock = getUsMarketClock(now);

  const state = readJsonSafe(BASE_PATHS.statePath, {
    cash: 1000,
    positions: [],
    watchlist: DEFAULT_WATCHLIST.slice(0, MAX_WATCHLIST),
    watchlistVersion: WATCHLIST_VERSION,
    riskConfig: { ...RISK_PROFILES.moderado },
    quotes: {},
    contextBySymbol: {},
    narrativeContext: { text: 'Pendiente del primer ciclo con mercado abierto.', source: 'init', updatedAt: now.toISOString() }
  });
  const logs = readJsonSafe(BASE_PATHS.logsPath, []);
  const history = readJsonSafe(BASE_PATHS.historyPath, { schemaVersion: 1, updatedAt: now.toISOString(), symbols: {} });
  const ledger = readJsonSafe(BASE_PATHS.ledgerPath, { trades: [] });

  const cfg = resolveRiskConfig(state);
  state.riskConfig = {
    profile: cfg.profile,
    profileLabel: cfg.profileLabel,
    profileDescription: cfg.profileDescription,
    ...Object.fromEntries(RISK_FIELDS.map((k) => [k, cfg[k]])),
    trendFilter: cfg.trendFilter
  };

  const appendLog = (level, msg, meta = {}) => {
    logs.unshift({ ts: now.toISOString(), level, msg, meta });
    if (logs.length > 500) logs.length = 500;
  };

  if (cfg.skipWhenMarketClosed && !clock.isOpen) {
    appendLog(
      'INFO',
      `[SKIP_OUT_OF_SESSION] Mercado ${cfg.market} cerrado (${clock.label}, ${clock.weekday}); perfil=${cfg.profile} (${cfg.breakoutBars}v, maxPos=${cfg.maxConcurrent}, SL=${cfg.stopLossPct}%); cron fuera de horario regular omitido`,
      { clock, riskConfig: state.riskConfig }
    );
    writeJsonSafe(BASE_PATHS.logsPath, logs);
    writeJsonSafe(BASE_PATHS.statePath, state);
    writeBotStatus({ lastSeenResult: 'fuera_de_horario', lastSeenNote: `Mercado cerrado (${clock.label})` });
    console.log(`[SKIP_OUT_OF_SESSION] Mercado cerrado (${clock.label}) · Perfil: ${cfg.profileLabel}.`);
    return;
  }

  // Migración v2: a la lista guardada se le añaden una sola vez las 10 empresas nuevas.
  if (Array.isArray(state.watchlist) && state.watchlist.length > 0 && (state.watchlistVersion || 1) < WATCHLIST_VERSION) {
    state.watchlist = [...new Set([...state.watchlist, ...NEW_IN_V2])].slice(0, MAX_WATCHLIST);
    state.watchlistVersion = WATCHLIST_VERSION;
    appendLog('INFO', `[WATCHLIST_V2] Lista ampliada a ${state.watchlist.length} empresas: ${NEW_IN_V2.join(', ')}`);
  }
  const watchlist = Array.isArray(state.watchlist) && state.watchlist.length > 0
    ? state.watchlist.slice(0, MAX_WATCHLIST)
    : DEFAULT_WATCHLIST.slice(0, MAX_WATCHLIST);

  const positions = Array.isArray(state.positions) ? state.positions : [];
  let availableCash = Number(state.cash ?? 1000);
  state.quotes = state.quotes || {};
  state.contextBySymbol = state.contextBySymbol || {};

  const symbolsToScan = [...new Set([...watchlist, ...positions.map((p) => p.symbol)])];
  const candlesBySymbol = {};
  const evaluations = [];
  const dataHealth = [];
  for (let i = 0; i < symbolsToScan.length; i++) {
    const symbol = symbolsToScan[i];
    const ctx = await evaluateMarketContext(symbol, state.contextBySymbol[symbol], cfg.contextCacheTtlMs, { companyName: COMPANY_NAMES[symbol] });
    if (ctx.sourcesFailed?.length && ctx !== state.contextBySymbol[symbol]) appendLog('WARN', `[CONTEXT_SRC_WARN] [${symbol}] ${ctx.sourcesFailed.join(' | ')}`);
    state.contextBySymbol[symbol] = ctx;

    appendLog('INFO', `[CONTEXT_BIAS] [${symbol}] Sesgo=${ctx.bias >= 0 ? '+' : ''}${ctx.bias.toFixed(2)} (${ctx.label}) · ${ctx.summary}`, ctx);

    const { candles, source: dataSource } = await fetchCandles(symbol, cfg.timeframe, (msg) => appendLog('WARN', msg));
    candlesBySymbol[symbol] = candles;
    dataHealth.push({
      symbol,
      source: candles.length ? dataSource : 'none',
      lastBarTs: candles[candles.length - 1]?.ts || null,
      contextFailed: ctx.sourcesFailed?.length || 0
    });
    // Las señales de entrada solo se calculan con velas cerradas: una vela de 1h a medio formar
    // puede "romper" a los 20 minutos y deshacer la ruptura antes de cerrar.
    const closedCandles = candles.filter((c) => !c.ts || isBarClosed(c.ts, now));
    const evalResult = evaluateBreakout(closedCandles, cfg, ctx.bias);
    const closedLast = closedCandles[closedCandles.length - 1] || {};
    const ema21Closed = calcEma(closedCandles.map((c) => c.close).filter(Boolean), 21);
    const atr = calcAtr(closedCandles, 14);
    const lastCandle = candles[candles.length - 1] || {};
    const lastPrice = Number(lastCandle.close || 0);
    const prevCandle = candles[candles.length - 2] || lastCandle;
    const changePct = prevCandle.close ? Number((((lastPrice - prevCandle.close) / prevCandle.close) * 100).toFixed(2)) : 0;

    const recent12 = candles.slice(-12);
    const tramoMin = recent12.length ? Math.min(...recent12.map((c) => c.low || c.close)) : lastPrice;
    const tramoMax = recent12.length ? Math.max(...recent12.map((c) => c.high || c.close)) : lastPrice;
    const ema21 = calcEma(candles.map((c) => c.close).filter(Boolean), 21);

    state.quotes[symbol] = {
      symbol,
      name: COMPANY_NAMES[symbol] || symbol,
      price: lastPrice,
      open: Number(lastCandle.open || lastPrice),
      high: Number(lastCandle.high || lastPrice),
      low: Number(lastCandle.low || lastPrice),
      volume: Number(lastCandle.volume || 0),
      tramoMin: Number(tramoMin.toFixed(2)),
      tramoMax: Number(tramoMax.toFixed(2)),
      ema21,
      recentCandles: candles.slice(-36),
      changePct,
      signal: evalResult.signal,
      score: evalResult.score,
      contextBias: ctx.bias,
      reason: evalResult.reason,
      dataSource,
      lastBarTs: lastCandle.ts || null,
      lastClosedBarTs: closedLast.ts || null,
      atr: Number(atr.toFixed(4)),
      updatedAt: now.toISOString()
    };

    if (!history.symbols[symbol]) {
      history.symbols[symbol] = {
        points: [], events: [],
        stats: { wins: 0, losses: 0, totalNetPnl: 0, avgMarginPct: 0, dynamicScoreBoost: 0 }
      };
    }

    // Guardar solo velas nuevas (antes se añadía la misma vela en cada ejecución).
    const pts = history.symbols[symbol].points;
    const lastStoredTs = pts.length ? pts[pts.length - 1].ts : '';
    if (lastPrice > 0 && lastCandle.ts && lastCandle.ts > lastStoredTs) {
      history.symbols[symbol].points.push({
        ts: lastCandle.ts,
        open: lastCandle.open ?? lastPrice,
        high: lastCandle.high ?? lastPrice,
        low: lastCandle.low ?? lastPrice,
        close: lastPrice,
        volume: lastCandle.volume ?? 0,
        signal: evalResult.signal,
        score: evalResult.score
      });
      if (history.symbols[symbol].points.length > 2500) {
        history.symbols[symbol].points = history.symbols[symbol].points.slice(-2500);
      }
    }

    evaluations.push({
      symbol, lastPrice, ...evalResult, atr,
      closedClose: Number(closedLast.close || 0),
      closedBarChangePct: closedLast.open ? Number((((closedLast.close - closedLast.open) / closedLast.open) * 100).toFixed(2)) : null,
      dataSource,
      closedBarTs: closedLast.ts || null,
      ema21: ema21Closed,
      enoughForTrend: closedCandles.length >= 21
    });

    if (getTwelveDataKey() && (i + 1) % 7 === 0 && i + 1 < symbolsToScan.length) {
      await new Promise((r) => setTimeout(r, 65000));
    }
  }

  const alpacaHeaders = buildAlpacaHeaders();
  const alpacaBaseUrl = process.env.ALPACA_BASE_URL || 'https://paper-api.alpaca.markets';
  const actionsTaken = [];
  const tradeEvents = []; // compras y ventas de este ciclo, para explicarlas en lenguaje sencillo
  if (!Array.isArray(ledger.trades)) ledger.trades = [];
  // Diario de operaciones: guardarlo nunca debe parar el worker.
  const journal = (fn) => { try { fn(); } catch (err) { appendLog('WARN', `[JOURNAL_ERR] ${err.message}`); } };
  journal(() => {
    const n = backfillFromLedger(ledger.trades);
    if (n) appendLog('INFO', `[JOURNAL_INIT] Diario de operaciones creado con ${n} operación(es) ya cerradas`);
  });

  const sendAlpacaOrder = async (symbol, qty, side) => {
    if (!alpacaHeaders) return;
    try {
      const res = await fetch(`${alpacaBaseUrl}/v2/orders`, {
        method: 'POST',
        headers: alpacaHeaders,
        body: JSON.stringify({ symbol, qty: String(qty), side, type: 'market', time_in_force: 'day' })
      });
      if (!res.ok) appendLog('WARN', `[ALPACA_ORDER_ERR] ${side} ${symbol}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    } catch (err) {
      appendLog('WARN', `[ALPACA_ORDER_ERR] ${side} ${symbol}: ${err.message}`);
    }
  };

  const reset = pendingReset(state);

  // --- Cierre de posiciones (antes no existía: las posiciones no se cerraban nunca) ---
  const evalBySymbol = Object.fromEntries(evaluations.map((e) => [e.symbol, e]));
  for (let i = positions.length - 1; i >= 0; i--) {
    const pos = positions[i];
    const ev = evalBySymbol[pos.symbol];
    if (!ev) continue;
    const exit = evaluateExit(pos, candlesBySymbol[pos.symbol] || [], ev.lastPrice, ev.signal, cfg);
    if (exit.stop && exit.stop !== pos.currentStopPrice) {
      if (pos.currentStopPrice !== undefined) appendLog('INFO', `[STOP_MOVE] ${pos.symbol}: stop ${pos.currentStopPrice} -> ${exit.stop} (máx ${Number(exit.highest).toFixed(2)})`);
      pos.currentStopPrice = exit.stop;
    }
    if (reset && !exit.reason && ev.lastPrice > 0) Object.assign(exit, { reason: 'REINICIO', price: ev.lastPrice });
    if (!exit.reason) continue;

    const exitPrice = Number(exit.price);
    const proceeds = Number((pos.qty * exitPrice).toFixed(2));
    const pnl = Number((proceeds - pos.notional).toFixed(2));
    await sendAlpacaOrder(pos.symbol, pos.qty, 'sell');

    availableCash = Number((availableCash + proceeds).toFixed(2));
    positions.splice(i, 1);
    const closed = { ...pos, closedAt: now.toISOString(), exitPrice, exitReason: exit.reason, pnl, pnlPct: Number(((pnl / pos.notional) * 100).toFixed(2)) };
    ledger.trades.push(closed);
    let closeRec = null;
    journal(() => {
      closeRec = buildCloseRecord(closed, { exit, clock, spy: evalBySymbol.SPY, evalAtExit: ev, ctxAtExit: state.contextBySymbol[pos.symbol] });
      recordClose(closeRec);
    });
    tradeEvents.push({
      tipo: 'VENTA', tradeId: pos.id, ts: closed.closedAt, symbol: pos.symbol, name: COMPANY_NAMES[pos.symbol] || pos.symbol,
      qty: pos.qty, entryPrice: pos.entryPrice, exitPrice, exitReason: exit.reason, pnl, pnlPct: closed.pnlPct,
      hours: closeRec?.horasEnCartera ?? (now.getTime() - new Date(pos.openedAt).getTime()) / 3600000, nights: closeRec?.overnight ?? 0,
      whyBought: pos.entryContext?.motivoSeñal || pos.reason, maxFavorPct: closeRec?.maxFavorPct, maxContraPct: closeRec?.maxContraPct,
      diagnostico: closeRec?.diagnostico
    });

    const stats = history.symbols[pos.symbol]?.stats;
    if (stats) {
      if (pnl >= 0) stats.wins += 1; else stats.losses += 1;
      stats.totalNetPnl = Number((stats.totalNetPnl + pnl).toFixed(2));
    }
    history.symbols[pos.symbol]?.events.push({ type: 'CLOSE', ts: now.toISOString(), qty: pos.qty, exitPrice, reason: exit.reason, pnl });
    actionsTaken.push(`Venta de ${pos.qty} acc. de ${pos.symbol} a ${exitPrice} (${exit.reason}, ${pnl >= 0 ? '+' : ''}${pnl})`);
    appendLog('INFO', `[TRADE_CLOSE] ${pos.symbol}: ${pos.qty} acc. @ ${exitPrice} · ${exit.reason} · PnL ${pnl >= 0 ? '+' : ''}${pnl} · caja ${availableCash}`, closed);
  }

  // Reinicio: con todo vendido se empieza de cero con el capital nuevo. El diario y el historial se conservan.
  // Si alguna posición no se pudo vender (sin precio), no se compra nada y se reintenta en el siguiente ciclo.
  if (reset && positions.length === 0) {
    state.reinicio = { id: reset.id, hechoEn: now.toISOString(), capital: Number(reset.capital), cajaAnterior: availableCash, capitalAnterior: Number(state.initialCapital || 1000) };
    state.initialCapital = Number(reset.capital);
    availableCash = Number(reset.capital);
    state.lastEntryBarBySymbol = {};
    state.journalSkipSeen = {};
    actionsTaken.push(`Cartera reiniciada con ${availableCash} €`);
    appendLog('INFO', `[REINICIO] Cartera reiniciada con ${availableCash} € (antes había ${state.reinicio.cajaAnterior} €)`, state.reinicio);
  } else if (reset) {
    appendLog('WARN', `[REINICIO] Pendiente: quedan ${positions.length} posición(es) sin vender; sin compras en este ciclo`);
  }

  // --- Entradas: solo compras (cuenta de contado, sin cortos) y una posición por empresa ---
  const heldSymbols = new Set(positions.map((p) => p.symbol));
  const equity = Number((availableCash + positions.reduce((a, p) => a + p.qty * (evalBySymbol[p.symbol]?.lastPrice || p.entryPrice), 0)).toFixed(2));

  // Freno diario: si lo cerrado hoy (hora de NY) pierde más de maxDailyLossPct del capital, no se abre nada más hoy.
  const today = nyDate(now);
  const todayPnl = ledger.trades.filter((t) => t.closedAt && nyDate(t.closedAt) === today && !(t.closedAt <= state.reinicio?.hechoEn)).reduce((a, t) => a + Number(t.pnl || 0), 0);
  const dailyLimit = equity * (cfg.maxDailyLossPct / 100);
  const dailyStop = cfg.maxDailyLossPct > 0 && todayPnl <= -dailyLimit;
  if (dailyStop) appendLog('WARN', `[DAILY_LOSS_STOP] Pérdida cerrada hoy ${todayPnl.toFixed(2)} ≤ -${dailyLimit.toFixed(2)} (${cfg.maxDailyLossPct}% de ${equity}): sin nuevas entradas hasta mañana`);

  // Pausa tras un stop: no se vuelve a entrar en la misma empresa durante cooldownHours.
  const cooldownMs = cfg.cooldownHours * 3600000;
  const inCooldown = (symbol) => ledger.trades.some((t) => t.symbol === symbol && /STOP_LOSS/.test(t.exitReason || '') && t.closedAt
    && now.getTime() - new Date(t.closedAt).getTime() < cooldownMs);

  // Filtro de mercado: con SPY por debajo de su EMA21 (velas cerradas) no se compra nada.
  const spy = evalBySymbol.SPY;
  const marketDown = cfg.trendFilter && spy && spy.enoughForTrend && spy.closedClose > 0 && spy.closedClose < spy.ema21;
  if (marketDown) appendLog('INFO', `[MARKET_FILTER] SPY ${spy.closedClose} por debajo de su EMA21 ${spy.ema21}: sin compras en este ciclo`);

  // Cada vela cerrada solo genera una entrada: si ya se abrió con esta vela, no se repite en el siguiente ciclo.
  const lastEntryBar = state.lastEntryBarBySymbol || (state.lastEntryBarBySymbol = {});

  // Señales de compra frenadas: se apuntan en el diario una vez por vela y motivo (no en cada ciclo).
  const skipSeen = state.journalSkipSeen || (state.journalSkipSeen = {});
  const noteSkip = (cand, motivo) => {
    const key = `${cand.closedBarTs}|${motivo.split(':')[0]}`;
    if (skipSeen[cand.symbol] === key) return;
    skipSeen[cand.symbol] = key;
    journal(() => recordSkip({ now, symbol: cand.symbol, motivo, cand }));
  };

  const buySignals = evaluations
    .filter((e) => e.signal === 'BUY' && e.lastPrice > 0 && !heldSymbols.has(e.symbol) && watchlist.includes(e.symbol))
    .filter((e) => !(e.closedBarTs && lastEntryBar[e.symbol] === e.closedBarTs));
  if (dailyStop) buySignals.forEach((e) => noteSkip(e, `FRENO_DIARIO: pérdida cerrada hoy ${todayPnl.toFixed(2)}`));
  if (marketDown && !dailyStop) buySignals.forEach((e) => noteSkip(e, `FILTRO_MERCADO: SPY ${spy.closedClose} bajo su EMA21 ${spy.ema21}`));

  const actionable = (dailyStop || marketDown || (reset && positions.length > 0)) ? [] : buySignals
    .filter((e) => {
      if (inCooldown(e.symbol)) {
        appendLog('INFO', `[COOLDOWN] ${e.symbol}: stop reciente, se espera ${cfg.cooldownHours} h`);
        noteSkip(e, `PAUSA_TRAS_STOP: stop reciente, se esperan ${cfg.cooldownHours} h`);
        return false;
      }
      // Movimiento mínimo: con un ATR muy pequeño frente al precio las rupturas suelen ser ruido.
      if (cfg.minAtrPct > 0 && e.closedClose > 0 && (e.atr / e.closedClose) * 100 < cfg.minAtrPct) {
        appendLog('INFO', `[ATR_FILTER] ${e.symbol}: ATR ${((e.atr / e.closedClose) * 100).toFixed(2)}% por debajo del mínimo ${cfg.minAtrPct}%`);
        noteSkip(e, `ATR_BAJO: ${((e.atr / e.closedClose) * 100).toFixed(2)}% < ${cfg.minAtrPct}%`);
        return false;
      }
      if (cfg.trendFilter && (!e.enoughForTrend || e.closedClose <= e.ema21)) {
        appendLog('INFO', `[TREND_FILTER] ${e.symbol}: ruptura descartada, cierre ${e.closedClose} no supera la EMA21 ${e.ema21}`);
        noteSkip(e, `FILTRO_TENDENCIA: cierre ${e.closedClose} no supera la EMA21 ${e.ema21}`);
        return false;
      }
      return true;
    })
    .sort((a, b) => b.score - a.score);

  for (let rank = 0; rank < actionable.length; rank++) {
    const cand = actionable[rank];
    if (positions.length >= cfg.maxConcurrent) {
      noteSkip(cand, `CUPO_LLENO: ${positions.length}/${cfg.maxConcurrent} posiciones abiertas`);
      continue;
    }
    const unitPrice = cand.lastPrice;
    // Stop según la volatilidad (ATR), nunca más ancho que stopLossPct.
    const maxStopDist = unitPrice * (cfg.stopLossPct / 100);
    const atrStopDist = cand.atr > 0 ? cand.atr * cfg.stopAtrMult : maxStopDist;
    const stopDist = Math.max(unitPrice * 0.003, Math.min(atrStopDist, maxStopDist));
    // Tamaño por riesgo: si salta el stop se pierde como mucho riskPerTradePct del capital.
    const riskBudget = equity * (cfg.riskPerTradePct / 100);
    const maxBudgetForTrade = Math.max(cfg.minNotional, availableCash * cfg.maxPositionCashPct);
    const allowedCash = Math.min(availableCash, maxBudgetForTrade);
    let qty = Math.min(Math.floor(allowedCash / unitPrice), Math.floor(riskBudget / stopDist));
    // Permitir 1 acción si el presupuesto no llega pero la caja sí y el riesgo de esa acción cabe.
    if (qty < 1 && cfg.allowSingleShareIfAffordable && unitPrice <= availableCash && stopDist <= riskBudget) qty = 1;
    const notional = Number((qty * unitPrice).toFixed(2));
    if (qty < 1 || notional > availableCash || notional < cfg.minNotional) {
      noteSkip(cand, `SIN_SALDO: caja ${availableCash}, precio ${unitPrice}, importe posible ${notional} (mínimo ${cfg.minNotional})`);
      continue;
    }
    const stopLossPrice = Number((unitPrice - stopDist).toFixed(2));

    const trade = {
      id: `TI-${Date.now()}-${cand.symbol}`,
      openedAt: now.toISOString(),
      symbol: cand.symbol,
      side: 'BUY',
      qty,
      entryPrice: unitPrice,
      entryBarTs: state.quotes[cand.symbol]?.lastBarTs || now.toISOString(),
      notional,
      riskProfile: cfg.profile,
      stopLossPrice,
      initialStopPrice: stopLossPrice,
      currentStopPrice: stopLossPrice,
      atrAtEntry: Number(cand.atr.toFixed(4)),
      riskAmount: Number((qty * stopDist).toFixed(2)),
      takeProfitPrice: Number((unitPrice + stopDist * cfg.takeProfitR).toFixed(2)),
      score: cand.score,
      contextBias: cand.contextBias,
      reason: cand.reason,
      independentEvaluation: true
    };
    trade.entryContext = buildEntryContext({
      cand, ctx: state.contextBySymbol[cand.symbol], spy, clock, cfg, equity, cashBefore: availableCash,
      openPositions: positions.length, candidates: actionable.length, rank: rank + 1, stopDist, dataSource: cand.dataSource
    });

    await sendAlpacaOrder(cand.symbol, qty, 'buy');

    availableCash = Number((availableCash - notional).toFixed(2));
    positions.push(trade);
    heldSymbols.add(cand.symbol);
    if (cand.closedBarTs) lastEntryBar[cand.symbol] = cand.closedBarTs;
    actionsTaken.push(`Compra de ${qty} acc. de ${cand.symbol} a ${unitPrice} € [${cfg.profileLabel}]`);
    history.symbols[cand.symbol].events.push({ type: 'OPEN', ts: now.toISOString(), side: 'BUY', qty, entryPrice: unitPrice });
    journal(() => recordOpen(trade));
    tradeEvents.push({
      tipo: 'COMPRA', tradeId: trade.id, ts: trade.openedAt, symbol: cand.symbol, name: COMPANY_NAMES[cand.symbol] || cand.symbol,
      qty, price: unitPrice, notional, stop: stopLossPrice, target: trade.takeProfitPrice, risk: trade.riskAmount,
      reason: cand.reason, entryContext: trade.entryContext
    });

    appendLog(
      'INFO',
      `[TRADE_OPEN] BUY en ${cand.symbol}: ${qty} acc. @ ${unitPrice}€ (nocional ${notional}€, SL ${stopLossPrice} (-${((stopDist / unitPrice) * 100).toFixed(2)}%, riesgo ${trade.riskAmount}€), TP ${trade.takeProfitPrice} (${cfg.takeProfitR}R), perfil ${cfg.profile}, caja restante ${availableCash}€)`,
      trade
    );
  }

  // Explicación sencilla de cada compra y venta: se guarda en state.tradeExplanations (pestaña Contexto) y en el diario.
  const explanations = Array.isArray(state.tradeExplanations) ? state.tradeExplanations : [];
  if (!Array.isArray(state.tradeExplanations)) {
    // Primera vez: se explican también las últimas ventas ya registradas, para que la pestaña no empiece vacía.
    for (const t of ledger.trades.filter((x) => x.closedAt && !tradeEvents.some((e) => e.tradeId === x.id)).slice(-5)) {
      const hours = (new Date(t.closedAt).getTime() - new Date(t.openedAt).getTime()) / 3600000;
      tradeEvents.unshift({
        tipo: 'VENTA', tradeId: t.id, ts: t.closedAt, symbol: t.symbol, name: COMPANY_NAMES[t.symbol] || t.symbol,
        qty: t.qty, entryPrice: t.entryPrice, exitPrice: t.exitPrice, exitReason: t.exitReason, pnl: t.pnl, pnlPct: t.pnlPct,
        hours, nights: nyDate(t.closedAt) !== nyDate(t.openedAt) ? 1 : 0, whyBought: t.entryContext?.motivoSeñal || t.reason
      });
    }
  }
  for (const ev of tradeEvents) {
    try {
      const exp = await explainTradeEvent(ev, (msg) => appendLog('WARN', msg));
      explanations.unshift(exp);
      journal(() => recordExplanation(exp));
      appendLog('INFO', `[TRADE_EXPLAIN] ${exp.title} · ${exp.source}`, exp);
    } catch (err) {
      appendLog('WARN', `[TRADE_EXPLAIN_ERR] ${ev.symbol}: ${err.message}`);
    }
  }
  state.tradeExplanations = explanations.slice(0, 40);

  state.narrativeContext = await generateVerbalContext({ clock, cfg, availableCash, positions, evaluations, actionsTaken });
  state.cash = availableCash;
  state.positions = positions;
  state.updatedAt = now.toISOString();
  history.updatedAt = now.toISOString();

  writeJsonSafe(BASE_PATHS.statePath, state);
  writeJsonSafe(BASE_PATHS.logsPath, logs);
  writeJsonSafe(BASE_PATHS.historyPath, history);
  writeJsonSafe(BASE_PATHS.ledgerPath, ledger);
  const data = summarizeData(dataHealth);
  writeBotStatus({
    lastSeenResult: data.symbolsWithData > 0 ? 'ciclo_ok' : 'sin_datos',
    lastSeenNote: `${data.symbolsWithData}/${data.symbolsTotal} empresas con datos`,
    lastCycle: {
      at: now.toISOString(),
      endedAt: new Date().toISOString(),
      runner: detectRunner(),
      host: os.hostname(),
      ...data,
      narrativeSource: state.narrativeContext?.source || null,
      actions: actionsTaken.length
    }
  });
  console.log(`[CYCLE_END] Perfil: ${cfg.profileLabel} · Posiciones: ${positions.length}/${cfg.maxConcurrent} · Caja: ${availableCash}€`);
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) run().catch((err) => {
  console.error('[WORKER_FATAL]', err);
  process.exit(1);
});
