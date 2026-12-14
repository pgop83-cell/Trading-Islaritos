import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_WATCHLIST = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL',
  'META', 'TSLA', 'JPM', 'V', 'XOM',
  'SPY', 'QQQ', 'AMD', 'NFLX', 'UNH'
];

const COMPANY_NAMES = {
  AAPL: 'Apple Inc.', MSFT: 'Microsoft Corp.', NVDA: 'NVIDIA Corp.', AMZN: 'Amazon.com Inc.', GOOGL: 'Alphabet Inc.',
  META: 'Meta Platforms', TSLA: 'Tesla Inc.', JPM: 'JPMorgan Chase', V: 'Visa Inc.', XOM: 'Exxon Mobil',
  SPY: 'S&P 500 ETF', QQQ: 'Nasdaq 100 ETF', AMD: 'AMD Inc.', NFLX: 'Netflix Inc.', UNH: 'UnitedHealth'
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
    takeProfitPct: 4.0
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
    takeProfitPct: 7.0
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
    takeProfitPct: 10.0
  }
};

const BULLISH_KEYWORDS = [
  'upgrade', 'outperform', 'beat', 'raises guidance', 'record revenue',
  'contract win', 'buyback', 'partnership', 'surge', 'strong demand'
];
const BEARISH_KEYWORDS = [
  'downgrade', 'underperform', 'miss', 'cuts guidance', 'investigation',
  'sec probe', 'antitrust', 'lawsuit', 'recall', 'delay', 'slump'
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

function resolveRiskConfig(existingState = {}) {
  const savedRisk = existingState.riskConfig || {};
  const rawProfile = String(process.env.RISK_PROFILE || savedRisk.profile || 'moderado').toLowerCase();
  const profileKey = RISK_PROFILES[rawProfile] ? rawProfile : 'moderado';
  const preset = RISK_PROFILES[profileKey];

  const numOrDefault = (envVal, savedVal, defVal) => {
    if (envVal !== undefined && envVal !== '') return Number(envVal);
    if (savedVal !== undefined && savedVal !== null && savedVal !== '') return Number(savedVal);
    return defVal;
  };

  return {
    ...BASE_PATHS,
    profile: profileKey,
    profileLabel: preset.label,
    profileDescription: preset.description,
    breakoutBars: numOrDefault(process.env.BREAKOUT_BARS, savedRisk.breakoutBars, preset.breakoutBars),
    minSignalScore: numOrDefault(process.env.MIN_SIGNAL_SCORE, savedRisk.minSignalScore, preset.minSignalScore),
    maxConcurrent: numOrDefault(process.env.MAX_CONCURRENT, savedRisk.maxConcurrent, preset.maxConcurrent),
    maxBarsHold: numOrDefault(process.env.MAX_BARS_HOLD, savedRisk.maxBarsHold, preset.maxBarsHold),
    minNotional: numOrDefault(process.env.MIN_NOTIONAL, savedRisk.minNotional, preset.minNotional),
    maxPositionCashPct: numOrDefault(process.env.MAX_POSITION_CASH_PCT, savedRisk.maxPositionCashPct, preset.maxPositionCashPct),
    stopLossPct: numOrDefault(process.env.STOP_LOSS_PCT, savedRisk.stopLossPct, preset.stopLossPct),
    takeProfitPct: numOrDefault(process.env.TAKE_PROFIT_PCT, savedRisk.takeProfitPct, preset.takeProfitPct)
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

async function evaluateMarketContext(symbol, previousContext, cacheTtlMs) {
  const nowMs = Date.now();
  if (
    previousContext &&
    previousContext.updatedAt &&
    nowMs - new Date(previousContext.updatedAt).getTime() < cacheTtlMs
  ) {
    return previousContext;
  }

  let bias = 0;
  const evidence = [];

  try {
    const newsUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(symbol)}&newsCount=6`;
    const res = await fetch(newsUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (res.ok) {
      const data = await res.json();
      const newsItems = Array.isArray(data.news) ? data.news : [];
      for (const item of newsItems) {
        const title = String(item.title || '').trim();
        const lower = title.toLowerCase();
        const url = item.link || item.url || '';
        const publisher = item.publisher || 'Yahoo Finance';

        const bullKw = BULLISH_KEYWORDS.find((k) => lower.includes(k));
        const bearKw = BEARISH_KEYWORDS.find((k) => lower.includes(k));

        if (bullKw && !bearKw) {
          bias += 0.2;
          evidence.push({ type: 'NEWS', impact: 0.2, reason: `Titular alcista (${bullKw})`, title, source: publisher, url });
        } else if (bearKw && !bullKw) {
          bias -= 0.25;
          evidence.push({ type: 'NEWS', impact: -0.25, reason: `Titular de cautela (${bearKw})`, title, source: publisher, url });
        }
      }
    }
  } catch {}

  const finnhubKey = process.env.FINNHUB_API_KEY;
  if (finnhubKey) {
    try {
      const fromDate = new Date(nowMs - 30 * 86400000).toISOString().slice(0, 10);
      const url = `https://finnhub.io/api/v1/stock/insider-transactions?symbol=${encodeURIComponent(symbol)}&from=${fromDate}&token=${encodeURIComponent(finnhubKey)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        const txs = Array.isArray(json.data) ? json.data : [];
        const buyers = new Set(txs.filter((t) => t.transactionCode === 'P').map((t) => t.name).filter(Boolean));
        const sellers = new Set(txs.filter((t) => t.transactionCode === 'S').map((t) => t.name).filter(Boolean));

        if (buyers.size >= 3) {
          bias += 0.6;
          evidence.push({
            type: 'INSIDER', impact: 0.6,
            reason: `Cluster buying: ${buyers.size} insiders comprando (Form 4)`,
            title: `Compras abiertas de ${[...buyers].slice(0, 3).join(', ')}`,
            source: 'SEC Form 4 / Finnhub', url: 'https://www.sec.gov/edgar/searchedgar/companysearch'
          });
        } else if (buyers.size >= 1) {
          bias += 0.35;
          evidence.push({
            type: 'INSIDER', impact: 0.35,
            reason: `Compra directa de ${buyers.size} insider(s) en 30d`,
            title: `Compra abierta (P) de ${[...buyers][0]}`,
            source: 'SEC Form 4 / Finnhub', url: 'https://www.sec.gov/edgar/searchedgar/companysearch'
          });
        }

        if (sellers.size >= 3) {
          bias -= 0.55;
          evidence.push({
            type: 'INSIDER', impact: -0.55,
            reason: `Cluster selling: ${sellers.size} insiders vendiendo en 30d`,
            title: `Ventas recientes de ${[...sellers].slice(0, 3).join(', ')}`,
            source: 'SEC Form 4 / Finnhub', url: 'https://www.sec.gov/edgar/searchedgar/companysearch'
          });
        }
      }
    } catch {}
  }

  const clamped = Number(Math.max(-1.5, Math.min(1.5, bias)).toFixed(2));
  const label = clamped >= 0.35 ? 'ALCISTA' : clamped <= -0.35 ? 'CAUTELA / BAJISTA' : 'NEUTRAL';
  const summary = evidence.length > 0
    ? evidence.map((e) => `${e.impact >= 0 ? '+' : ''}${e.impact.toFixed(2)} ${e.reason}`).join(' · ')
    : 'Sin noticias clave ni movimientos recientes de insiders';

  return { symbol, bias: clamped, label, summary, evidence: evidence.slice(0, 5), updatedAt: new Date(nowMs).toISOString() };
}

function evaluateBreakout(candles, cfg, contextBias = 0) {
  const lookbackBars = cfg.breakoutBars;
  const threshold = cfg.minSignalScore;

  if (!Array.isArray(candles) || candles.length < lookbackBars + 1) {
    return { signal: 'HOLD', baseScore: 0, contextBias, score: 0, reason: 'Datos insuficientes' };
  }

  const last = candles[candles.length - 1];
  const windowCandles = candles.slice(-(lookbackBars + 1), -1);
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
      reason: `Ruptura alcista ${lookbackBars}v (+${breakPct.toFixed(2)}% vs máx ${highN.toFixed(2)}) · Umbral ${threshold.toFixed(2)} · Sesgo ${contextBias >= 0 ? '+' : ''}${contextBias.toFixed(2)}`
    };
  }

  if (last.close < lowN && candleChangePct < 0) {
    const breakPct = ((last.close - lowN) / lowN) * 100;
    const baseScore = Number((Math.abs(candleChangePct) + Math.abs(Math.min(-0.1, breakPct)) * 10).toFixed(3));
    const finalScore = Number(Math.max(0, baseScore - contextBias).toFixed(3));
    return {
      signal: finalScore >= threshold ? 'SELL' : 'HOLD',
      baseScore, contextBias, score: finalScore,
      reason: `Ruptura bajista ${lookbackBars}v (${breakPct.toFixed(2)}% vs mín ${lowN.toFixed(2)}) · Umbral ${threshold.toFixed(2)} · Sesgo ${contextBias >= 0 ? '+' : ''}${contextBias.toFixed(2)}`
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

function evaluateExit(position, candles, lastPrice, signal, cfg) {
  // Solo velas posteriores a la de entrada: una vela anterior no puede activar SL/TP.
  const after = candles.filter((c) => c.ts > (position.entryBarTs || position.openedAt));
  for (const c of after) {
    if (c.low <= position.stopLossPrice) return { reason: 'STOP_LOSS', price: position.stopLossPrice };
    if (c.high >= position.takeProfitPrice) return { reason: 'TAKE_PROFIT', price: position.takeProfitPrice };
  }
  const barsHeld = after.length;
  if (barsHeld >= cfg.maxBarsHold && lastPrice > 0) return { reason: `MAX_BARS_HOLD (${barsHeld} velas)`, price: lastPrice };
  if (signal === 'SELL' && lastPrice > 0) return { reason: 'SEÑAL_BAJISTA', price: lastPrice };
  return null;
}

async function generateVerbalContext({ clock, cfg, availableCash, positions, evaluations, actionsTaken }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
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
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 240 }
      })
    });
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const generated = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (generated) return { text: generated, source: model, updatedAt: new Date().toISOString() };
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
    watchlist: DEFAULT_WATCHLIST.slice(0, 15),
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
    breakoutBars: cfg.breakoutBars,
    minSignalScore: cfg.minSignalScore,
    maxConcurrent: cfg.maxConcurrent,
    maxBarsHold: cfg.maxBarsHold,
    minNotional: cfg.minNotional,
    maxPositionCashPct: cfg.maxPositionCashPct,
    stopLossPct: cfg.stopLossPct,
    takeProfitPct: cfg.takeProfitPct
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
    console.log(`[SKIP_OUT_OF_SESSION] Mercado cerrado (${clock.label}) · Perfil: ${cfg.profileLabel}.`);
    return;
  }

  const watchlist = Array.isArray(state.watchlist) && state.watchlist.length > 0
    ? state.watchlist.slice(0, 15)
    : DEFAULT_WATCHLIST.slice(0, 15);

  const positions = Array.isArray(state.positions) ? state.positions : [];
  let availableCash = Number(state.cash ?? 1000);
  state.quotes = state.quotes || {};
  state.contextBySymbol = state.contextBySymbol || {};

  const symbolsToScan = [...new Set([...watchlist, ...positions.map((p) => p.symbol)])];
  const candlesBySymbol = {};
  const evaluations = [];
  for (let i = 0; i < symbolsToScan.length; i++) {
    const symbol = symbolsToScan[i];
    const ctx = await evaluateMarketContext(symbol, state.contextBySymbol[symbol], cfg.contextCacheTtlMs);
    state.contextBySymbol[symbol] = ctx;

    appendLog('INFO', `[CONTEXT_BIAS] [${symbol}] Sesgo=${ctx.bias >= 0 ? '+' : ''}${ctx.bias.toFixed(2)} (${ctx.label}) · ${ctx.summary}`, ctx);

    const { candles, source: dataSource } = await fetchCandles(symbol, cfg.timeframe, (msg) => appendLog('WARN', msg));
    candlesBySymbol[symbol] = candles;
    const evalResult = evaluateBreakout(candles, cfg, ctx.bias);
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

    evaluations.push({ symbol, lastPrice, ...evalResult });

    if (getTwelveDataKey() && (i + 1) % 7 === 0 && i + 1 < symbolsToScan.length) {
      await new Promise((r) => setTimeout(r, 65000));
    }
  }

  const alpacaHeaders = buildAlpacaHeaders();
  const alpacaBaseUrl = process.env.ALPACA_BASE_URL || 'https://paper-api.alpaca.markets';
  const actionsTaken = [];
  if (!Array.isArray(ledger.trades)) ledger.trades = [];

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

  // --- Cierre de posiciones (antes no existía: las posiciones no se cerraban nunca) ---
  const evalBySymbol = Object.fromEntries(evaluations.map((e) => [e.symbol, e]));
  for (let i = positions.length - 1; i >= 0; i--) {
    const pos = positions[i];
    const ev = evalBySymbol[pos.symbol];
    if (!ev) continue;
    const exit = evaluateExit(pos, candlesBySymbol[pos.symbol] || [], ev.lastPrice, ev.signal, cfg);
    if (!exit) continue;

    const exitPrice = Number(exit.price);
    const proceeds = Number((pos.qty * exitPrice).toFixed(2));
    const pnl = Number((proceeds - pos.notional).toFixed(2));
    await sendAlpacaOrder(pos.symbol, pos.qty, 'sell');

    availableCash = Number((availableCash + proceeds).toFixed(2));
    positions.splice(i, 1);
    const closed = { ...pos, closedAt: now.toISOString(), exitPrice, exitReason: exit.reason, pnl, pnlPct: Number(((pnl / pos.notional) * 100).toFixed(2)) };
    ledger.trades.push(closed);

    const stats = history.symbols[pos.symbol]?.stats;
    if (stats) {
      if (pnl >= 0) stats.wins += 1; else stats.losses += 1;
      stats.totalNetPnl = Number((stats.totalNetPnl + pnl).toFixed(2));
    }
    history.symbols[pos.symbol]?.events.push({ type: 'CLOSE', ts: now.toISOString(), qty: pos.qty, exitPrice, reason: exit.reason, pnl });
    actionsTaken.push(`Venta de ${pos.qty} acc. de ${pos.symbol} a ${exitPrice} (${exit.reason}, ${pnl >= 0 ? '+' : ''}${pnl})`);
    appendLog('INFO', `[TRADE_CLOSE] ${pos.symbol}: ${pos.qty} acc. @ ${exitPrice} · ${exit.reason} · PnL ${pnl >= 0 ? '+' : ''}${pnl} · caja ${availableCash}`, closed);
  }

  // --- Entradas: solo compras (cuenta de contado, sin cortos) y una posición por empresa ---
  const heldSymbols = new Set(positions.map((p) => p.symbol));
  const actionable = evaluations
    .filter((e) => e.signal === 'BUY' && e.lastPrice > 0 && !heldSymbols.has(e.symbol) && watchlist.includes(e.symbol))
    .sort((a, b) => b.score - a.score);

  for (const cand of actionable) {
    if (positions.length >= cfg.maxConcurrent) break;
    const unitPrice = cand.lastPrice;
    const maxBudgetForTrade = Math.max(cfg.minNotional, availableCash * cfg.maxPositionCashPct);
    const allowedCash = Math.min(availableCash, maxBudgetForTrade);
    let qty = Math.floor(allowedCash / unitPrice);
    // Permitir 1 acción si el presupuesto no llega pero la caja sí.
    if (qty < 1 && cfg.allowSingleShareIfAffordable && unitPrice <= availableCash) qty = 1;
    const notional = Number((qty * unitPrice).toFixed(2));
    if (qty < 1 || notional > availableCash || notional < cfg.minNotional) continue;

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
      stopLossPrice: Number((unitPrice * (1 - cfg.stopLossPct / 100)).toFixed(2)),
      takeProfitPrice: Number((unitPrice * (1 + cfg.takeProfitPct / 100)).toFixed(2)),
      score: cand.score,
      contextBias: cand.contextBias,
      reason: cand.reason,
      independentEvaluation: true
    };

    await sendAlpacaOrder(cand.symbol, qty, 'buy');

    availableCash = Number((availableCash - notional).toFixed(2));
    positions.push(trade);
    heldSymbols.add(cand.symbol);
    actionsTaken.push(`Compra de ${qty} acc. de ${cand.symbol} a ${unitPrice} € [${cfg.profileLabel}]`);
    history.symbols[cand.symbol].events.push({ type: 'OPEN', ts: now.toISOString(), side: 'BUY', qty, entryPrice: unitPrice });

    appendLog(
      'INFO',
      `[TRADE_OPEN] BUY en ${cand.symbol}: ${qty} acc. @ ${unitPrice}€ (nocional ${notional}€, SL -${cfg.stopLossPct}%, TP +${cfg.takeProfitPct}%, perfil ${cfg.profile}, caja restante ${availableCash}€)`,
      trade
    );
  }

  state.narrativeContext = await generateVerbalContext({ clock, cfg, availableCash, positions, evaluations, actionsTaken });
  state.cash = availableCash;
  state.positions = positions;
  state.updatedAt = now.toISOString();
  history.updatedAt = now.toISOString();

  writeJsonSafe(BASE_PATHS.statePath, state);
  writeJsonSafe(BASE_PATHS.logsPath, logs);
  writeJsonSafe(BASE_PATHS.historyPath, history);
  writeJsonSafe(BASE_PATHS.ledgerPath, ledger);
  console.log(`[CYCLE_END] Perfil: ${cfg.profileLabel} · Posiciones: ${positions.length}/${cfg.maxConcurrent} · Caja: ${availableCash}€`);
}

run().catch((err) => {
  console.error('[WORKER_FATAL]', err);
  process.exit(1);
});
