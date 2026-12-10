const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const STATE_PATH = path.join(DATA_DIR, 'state.json');
const LOGS_PATH = path.join(DATA_DIR, 'logs.json');
const COMPANY_HISTORY_PATH = path.join(DATA_DIR, 'company_history.json');
const USER_LEDGER_PATH = path.join(DATA_DIR, 'user_ledger.json');

const TWELVE_DATA_KEY = process.env.TWELVE_DATA_KEY || '';
const ALPACA_KEY = process.env.ALPACA_API_KEY || '';
const ALPACA_SECRET = process.env.ALPACA_API_SECRET || '';
const ALPACA_BASE_URL = process.env.ALPACA_BASE_URL || 'https://paper-api.alpaca.markets';
const TG_TOKEN = process.env.TG_BOT_TOKEN || '';
const TG_CHAT = process.env.TG_CHAT_ID || '';

const DEFAULT_WATCHLISTS = {
  ES_BME: ['SAN', 'BBVA', 'IBE', 'ITX', 'REP', 'TEF', 'CABK', 'BKT', 'FER', 'ACS', 'AMS', 'ELE'],
  US_NYSE: ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'JPM', 'V', 'XOM', 'SPY', 'QQQ']
};

const RISK_PRESETS = {
  prudent: { riskPct: 0.005, maxDailyLossPct: 0.015, maxTradesPerDay: 3, slMult: 1.5, tpMult: 2.0, minNotional: 100 },
  standard: { riskPct: 0.010, maxDailyLossPct: 0.025, maxTradesPerDay: 5, slMult: 1.5, tpMult: 1.8, minNotional: 100 },
  small_capital: { riskPct: 0.010, maxDailyLossPct: 0.020, maxTradesPerDay: 3, slMult: 1.25, tpMult: 2.0, minNotional: 120 }
};

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function appendLog(logs, category, message, meta = null) {
  logs.push({
    ts: new Date().toISOString(),
    source: 'GH_WORKER',
    category,
    message,
    meta
  });
  if (logs.length > 450) logs.splice(0, logs.length - 450);
}

async function submitAlpacaBracketOrder(pos) {
  if (!ALPACA_KEY || !ALPACA_SECRET) return null;
  try {
    const body = {
      symbol: pos.symbol,
      qty: String(pos.qty),
      side: pos.side.toLowerCase(),
      type: 'market',
      time_in_force: 'day',
      order_class: 'bracket',
      take_profit: { limit_price: Number(pos.takeProfit).toFixed(2) },
      stop_loss: { stop_price: Number(pos.stopLoss).toFixed(2) }
    };
    const res = await fetch(`${ALPACA_BASE_URL}/v2/orders`, {
      method: 'POST',
      headers: {
        'APCA-API-KEY-ID': ALPACA_KEY,
        'APCA-API-SECRET-KEY': ALPACA_SECRET,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok) {
      return { ok: false, error: data?.message || `HTTP ${res.status}` };
    }
    return { ok: true, id: data.id, status: data.status };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

async function sendTelegram(text) {
  if (!TG_TOKEN || !TG_CHAT) return;
  try {
    await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TG_CHAT, text, parse_mode: 'Markdown' })
    });
  } catch (e) {
    console.error('Telegram error:', e.message);
  }
}

function getMarketClockInfo(market = 'ES_BME', now = new Date()) {
  if (market === 'US_NYSE') {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
    });
    const parts = Object.fromEntries(fmt.formatToParts(now).map(p => [p.type, p.value]));
    const mins = Number(parts.hour) * 60 + Number(parts.minute);
    const isWeekday = !['Sat', 'Sun'].includes(parts.weekday);
    const isOpen = isWeekday && mins >= (9 * 60 + 30) && mins <= (16 * 60);
    return { label: `${parts.hour}:${parts.minute} ET`, isOpen, minsToClose: Math.max(0, (16 * 60) - mins) };
  }
  const fmt = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map(p => [p.type, p.value]));
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const dayLower = (parts.weekday || '').toLowerCase();
  const isWeekend = dayLower.startsWith('sáb') || dayLower.startsWith('dom') || dayLower.startsWith('sat') || dayLower.startsWith('sun');
  const isOpen = !isWeekend && mins >= (9 * 60) && mins <= (17 * 60 + 30);
  return { label: `${parts.hour}:${parts.minute} ES`, isOpen, minsToClose: Math.max(0, (17 * 60 + 30) - mins) };
}

function generateSyntheticCandles(prevCandles, symbol, timeframe, market, count = 32) {
  const upper = symbol.toUpperCase();
  const seedPrices = {
    SAN: 4.85, BBVA: 9.60, IBE: 13.40, ITX: 52.20, REP: 11.80, TEF: 4.35,
    CABK: 5.40, BKT: 7.85, FER: 38.50, ACS: 44.20, AMS: 64.50, ELE: 20.10,
    SPY: 595.0, QQQ: 510.0, AAPL: 245.0, MSFT: 440.0, NVDA: 142.0,
    AMZN: 215.0, GOOGL: 182.0, META: 590.0, TSLA: 350.0, JPM: 240.0, V: 310.0, XOM: 118.0
  };
  let candles = Array.isArray(prevCandles) && prevCandles.length >= 25 && prevCandles.at(-1).symbol === upper
    ? prevCandles.map(c => ({ ...c }))
    : [];

  if (!candles.length) {
    let price = seedPrices[upper] || (market === 'ES_BME' ? 12.50 : 250.0);
    const stepMs = timeframe === '2h' ? 2 * 3600 * 1000 : 3600 * 1000;
    const now = Date.now();
    for (let i = count; i > 0; i--) {
      const t = new Date(now - i * stepMs);
      const drift = (Math.random() - 0.48) * price * 0.01;
      const open = price;
      const close = Math.max(0.1, Number((open + drift).toFixed(2)));
      const high = Number((Math.max(open, close) + Math.random() * price * 0.004).toFixed(2));
      const low = Number((Math.min(open, close) - Math.random() * price * 0.004).toFixed(2));
      price = close;
      candles.push({ symbol: upper, timeframe, market, timestamp: t.toISOString(), open, high, low, close });
    }
  } else {
    const last = candles.at(-1);
    const stepPct = (Math.random() - 0.485) * 0.012;
    const open = last.close;
    const close = Math.max(0.1, Number((open * (1 + stepPct)).toFixed(2)));
    const high = Number((Math.max(open, close) + Math.random() * open * 0.004).toFixed(2));
    const low = Number((Math.min(open, close) - Math.random() * open * 0.004).toFixed(2));
    candles.push({ symbol: upper, timeframe, market, timestamp: new Date().toISOString(), open, high, low, close });
    candles = candles.slice(-32);
  }
  return candles;
}

function aggregateTo2hCandles(candles1h) {
  const out = [];
  for (let i = 0; i < candles1h.length; i += 2) {
    const chunk = candles1h.slice(i, i + 2);
    if (!chunk.length) continue;
    out.push({
      symbol: chunk[0].symbol,
      timeframe: '2h',
      market: chunk[0].market,
      timestamp: chunk.at(-1).timestamp,
      open: chunk[0].open,
      high: Math.max(...chunk.map(c => c.high)),
      low: Math.min(...chunk.map(c => c.low)),
      close: chunk.at(-1).close
    });
  }
  return out;
}

async function fetchYahooCandles(symbol, timeframe, market) {
  const cleanSym = symbol.toUpperCase().split(':')[0];
  const yahooTicker = market === 'ES_BME' && !cleanSym.includes('.') ? `${cleanSym}.MC` : cleanSym;
  const range = timeframe === '2h' ? '15d' : '10d';
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooTicker)}?interval=1h&range=${range}`;

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (compatible; IslaritosFinantials-Worker/1.8.0)',
      'Accept': 'application/json'
    }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} en Yahoo Finance`);
  }
  const data = await res.json();
  const result = data?.chart?.result?.[0];
  const timestamps = result?.timestamp;
  const quote = result?.indicators?.quote?.[0];

  if (!Array.isArray(timestamps) || !quote || !Array.isArray(quote.close)) {
    const errDesc = data?.chart?.error?.description || 'respuesta sin velas';
    throw new Error(`Yahoo Finance sin datos (${errDesc})`);
  }

  let parsed = [];
  for (let i = 0; i < timestamps.length; i++) {
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const c = quote.close?.[i];
    if (o == null || h == null || l == null || c == null) continue;
    parsed.push({
      symbol: cleanSym,
      timeframe: '1h',
      market,
      timestamp: new Date(timestamps[i] * 1000).toISOString(),
      open: Number(Number(o).toFixed(4)),
      high: Number(Number(h).toFixed(4)),
      low: Number(Number(l).toFixed(4)),
      close: Number(Number(c).toFixed(4))
    });
  }

  if (timeframe === '2h') {
    parsed = aggregateTo2hCandles(parsed);
  }
  if (parsed.length < 15) {
    throw new Error(`Velas insuficientes (${parsed.length})`);
  }
  return { candles: parsed.slice(-32), source: `Yahoo Finance (${yahooTicker})` };
}

async function fetchTwelveDataCandles(symbol, timeframe, market) {
  const interval = timeframe === '2h' ? '2h' : '1h';
  const querySymbol = market === 'ES_BME' && !symbol.includes(':') ? `${symbol}:BME` : symbol;
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(querySymbol)}&interval=${interval}&outputsize=32&apikey=${TWELVE_DATA_KEY}`;
  const res = await fetch(url);
  const data = await res.json();
  if (!Array.isArray(data.values)) {
    throw new Error(data.message || 'sin valores útiles');
  }
  const sliced = data.values.reverse().map(v => ({
    symbol: symbol.toUpperCase(),
    timeframe,
    market,
    timestamp: new Date(v.datetime.replace(' ', 'T') + 'Z').toISOString(),
    open: Number(v.open),
    high: Number(v.high),
    low: Number(v.low),
    close: Number(v.close)
  }));
  return { candles: sliced, source: `Twelve Data (${querySymbol})` };
}

async function loadSymbolCandles(symbol, timeframe, market, prevCandles, logs, verboseLog = false) {
  if (market === 'US_NYSE' && TWELVE_DATA_KEY) {
    try {
      const r = await fetchTwelveDataCandles(symbol, timeframe, market);
      if (verboseLog) appendLog(logs, 'MARKET_DATA', `Velas cargadas desde ${r.source} (${timeframe})`, { lastClose: r.candles.at(-1).close });
      return r.candles;
    } catch (err) {
      if (verboseLog) appendLog(logs, 'WARN', `Twelve Data en ${symbol} sin datos (${err.message}); intentando Yahoo Finance`);
    }
  }

  try {
    const r = await fetchYahooCandles(symbol, timeframe, market);
    if (verboseLog) appendLog(logs, 'MARKET_DATA', `Velas cargadas gratis desde ${r.source} (${timeframe})`, { lastClose: r.candles.at(-1).close });
    return r.candles;
  } catch (err) {
    if (verboseLog) appendLog(logs, 'WARN', `Yahoo Finance no disponible en ${symbol} (${err.message}); usando simulador horario`);
  }

  return generateSyntheticCandles(prevCandles, symbol, timeframe, market, 32);
}

function calcEMA(vals, period) {
  const k = 2 / (period + 1);
  let ema = vals[0];
  for (let i = 1; i < vals.length; i++) ema = vals[i] * k + ema * (1 - k);
  return ema;
}

function calcATR(candles, period = 14) {
  const slice = candles.slice(-period - 1);
  let sum = 0;
  for (let i = 1; i < slice.length; i++) {
    sum += Math.max(
      slice[i].high - slice[i].low,
      Math.abs(slice[i].high - slice[i - 1].close),
      Math.abs(slice[i].low - slice[i - 1].close)
    );
  }
  return Math.max(0.01, sum / period);
}

function evaluateStrategy(candles, profile) {
  const closes = candles.map(c => c.close);
  const last = candles.at(-1);
  const atr = calcATR(candles, 14);
  const emaFast = calcEMA(closes.slice(-12), 9);
  const emaSlow = calcEMA(closes.slice(-24), 21);

  if (profile === 'conservative') {
    const trendRatio = (emaFast - emaSlow) / Math.max(0.01, emaSlow);
    if (emaFast >= emaSlow && last.close >= emaSlow * 0.998) {
      const score = Number((1.0 + Math.max(0, trendRatio * 100) + ((last.close - emaSlow) / atr) * 0.25).toFixed(3));
      return { signal: 'BUY', price: last.close, atr, score, reason: 'Tendencia horaria favorable (Conservador)' };
    }
    return { signal: 'HOLD', price: last.close, atr, score: 0, reason: 'Sin tendencia alcista limpia (Conservador)' };
  }

  if (profile === 'balanced') {
    const high4 = Math.max(...candles.slice(-5, -1).map(c => c.high));
    const low4 = Math.min(...candles.slice(-5, -1).map(c => c.low));
    if (last.close >= high4 * 0.999) {
      const breakoutPct = ((last.close - high4) / Math.max(0.01, high4)) * 100;
      const score = Number((1.1 + Math.max(0, breakoutPct * 40) + ((last.close - high4) / atr) * 0.3).toFixed(3));
      return { signal: 'BUY', price: last.close, atr, score, reason: 'Ruptura alcista de rango (Equilibrado)' };
    }
    if (last.close <= low4 * 1.001) {
      const breakdownPct = ((low4 - last.close) / Math.max(0.01, low4)) * 100;
      const score = Number((1.1 + Math.max(0, breakdownPct * 40) + ((low4 - last.close) / atr) * 0.3).toFixed(3));
      return { signal: 'SELL', price: last.close, atr, score, reason: 'Ruptura bajista de rango (Equilibrado)' };
    }
    return { signal: 'HOLD', price: last.close, atr, score: 0, reason: 'Dentro del rango de las últimas 4 velas (Equilibrado)' };
  }

  if (profile === 'dynamic') {
    const dist = last.close - emaSlow;
    if (dist < -1.1 * atr) {
      const score = Number((1.2 + (Math.abs(dist) / atr) * 0.45).toFixed(3));
      return { signal: 'BUY', price: last.close, atr, score, reason: 'Rebote tras extensión bajista (Dinámico)' };
    }
    if (dist > 1.1 * atr) {
      const score = Number((1.2 + (Math.abs(dist) / atr) * 0.45).toFixed(3));
      return { signal: 'SELL', price: last.close, atr, score, reason: 'Retroceso tras extensión alcista (Dinámico)' };
    }
    return { signal: 'HOLD', price: last.close, atr, score: 0, reason: 'Distancia moderada respecto a EMA21 (Dinámico)' };
  }

  return { signal: 'HOLD', price: last.close, atr, score: 0, reason: 'Sin señal clara en cierre de vela' };
}

function getEquity(state, ledger) {
  const base = Number(state.initialCapital || 1000);
  if (state.compoundProfits === false) return Number(base.toFixed(2));
  const trades = Array.isArray(ledger?.trades) && ledger.trades.length ? ledger.trades : (state.trades || []);
  const realized = trades.reduce((a, t) => a + Number(t.netPnl || 0), 0);
  return Number((base + realized).toFixed(2));
}

function normalizeWatchlist(state) {
  const market = state.market || 'ES_BME';
  const fallback = DEFAULT_WATCHLISTS[market] || DEFAULT_WATCHLISTS.ES_BME;
  let list = [];
  if (Array.isArray(state.watchlist) && state.watchlist.length > 0) {
    list = state.watchlist.map(s => String(s).trim().toUpperCase()).filter(Boolean);
  } else if (typeof state.watchlist === 'string' && state.watchlist.trim()) {
    list = state.watchlist.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
  } else {
    list = [String(state.symbol || 'SAN').trim().toUpperCase(), ...fallback];
  }
  const unique = [...new Set(list)];
  return unique.slice(0, 15);
}

// =========================================================================
// PERSISTENT STORAGE HELPERS (company_history.json & user_ledger.json)
// =========================================================================

function loadCompanyHistory(state) {
  const raw = readJson(COMPANY_HISTORY_PATH, null);
  const doc = (raw && typeof raw === 'object') ? raw : { schemaVersion: '1.8.0', updatedAt: null, symbols: {} };
  if (!doc.symbols || typeof doc.symbols !== 'object') doc.symbols = {};

  // Auto-migration from legacy state.historyBySymbol if present
  if (state.historyBySymbol && typeof state.historyBySymbol === 'object') {
    for (const [sym, entry] of Object.entries(state.historyBySymbol)) {
      const upper = sym.toUpperCase();
      if (!doc.symbols[upper]) {
        doc.symbols[upper] = {
          points: Array.isArray(entry.points) ? entry.points : [],
          events: Array.isArray(entry.events) ? entry.events : [],
          stats: entry.stats || { wins: 0, losses: 0, totalNetPnl: 0, avgMarginPct: 0, dynamicScoreBoost: 0 }
        };
      }
    }
  }
  return doc;
}

function ensureSymbolHistory(historyDoc, sym) {
  const upper = sym.toUpperCase();
  if (!historyDoc.symbols[upper] || typeof historyDoc.symbols[upper] !== 'object') {
    historyDoc.symbols[upper] = {
      points: [],
      events: [],
      stats: { wins: 0, losses: 0, totalNetPnl: 0, avgMarginPct: 0, dynamicScoreBoost: 0 }
    };
  }
  const h = historyDoc.symbols[upper];
  if (!Array.isArray(h.points)) h.points = [];
  if (!Array.isArray(h.events)) h.events = [];
  if (!h.stats || typeof h.stats !== 'object') {
    h.stats = { wins: 0, losses: 0, totalNetPnl: 0, avgMarginPct: 0, dynamicScoreBoost: 0 };
  }
  return h;
}

function recordSymbolCandlePoint(historyDoc, sym, candle, evalObj) {
  if (!candle) return;
  const h = ensureSymbolHistory(historyDoc, sym);
  const ts = candle.timestamp || new Date().toISOString();
  const entry = {
    ts,
    open: Number(candle.open),
    high: Number(candle.high),
    low: Number(candle.low),
    close: Number(candle.close),
    signal: evalObj?.signal || 'HOLD',
    score: Number(evalObj?.score || 0)
  };
  const idx = h.points.findIndex(p => p.ts === ts);
  if (idx >= 0) {
    h.points[idx] = entry;
  } else {
    h.points.push(entry);
  }
  // Keep up to 2,500 historical points per company (~1 year of trading hours)
  if (h.points.length > 2500) {
    h.points.splice(0, h.points.length - 2500);
  }
}

function recordSymbolTradeEvent(historyDoc, sym, eventObj) {
  const h = ensureSymbolHistory(historyDoc, sym);
  h.events.push(eventObj);
  if (h.events.length > 1000) {
    h.events.splice(0, h.events.length - 1000);
  }
  const sellEvents = h.events.filter(e => e.type === 'SELL_CLOSE');
  const wins = sellEvents.filter(e => Number(e.netPnl || 0) > 0).length;
  const losses = sellEvents.filter(e => Number(e.netPnl || 0) <= 0).length;
  const totalNetPnl = Number(sellEvents.reduce((acc, e) => acc + Number(e.netPnl || 0), 0).toFixed(2));
  const avgMarginPct = sellEvents.length
    ? Number((sellEvents.reduce((acc, e) => acc + Number(e.marginPct || 0), 0) / sellEvents.length).toFixed(2))
    : 0;
  let boost = 0;
  if (sellEvents.length >= 1) {
    const winRate = wins / sellEvents.length;
    boost = Number((((winRate - 0.5) * 0.6) + Math.max(-0.3, Math.min(0.3, avgMarginPct / 10))).toFixed(3));
  }
  h.stats = { wins, losses, totalNetPnl, avgMarginPct, dynamicScoreBoost: boost };
}

function loadUserLedger(state) {
  const raw = readJson(USER_LEDGER_PATH, null);
  const doc = (raw && typeof raw === 'object') ? raw : {
    schemaVersion: '1.8.0',
    updatedAt: null,
    trades: [],
    openPositions: [],
    gatewayTransactions: [],
    userActions: []
  };
  if (!Array.isArray(doc.trades)) doc.trades = [];
  if (!Array.isArray(doc.openPositions)) doc.openPositions = [];
  if (!Array.isArray(doc.gatewayTransactions)) doc.gatewayTransactions = [];
  if (!Array.isArray(doc.userActions)) doc.userActions = [];

  // Auto-merge legacy trades or gatewayTransactions from state.json so nothing is ever lost
  const existingTradeIds = new Set(doc.trades.map(t => t.id));
  if (Array.isArray(state.trades)) {
    for (const t of state.trades) {
      if (t && t.id && !existingTradeIds.has(t.id)) {
        doc.trades.push(t);
        existingTradeIds.add(t.id);
      }
    }
  }
  const existingTxIds = new Set(doc.gatewayTransactions.map(tx => tx.id));
  if (Array.isArray(state.gatewayTransactions)) {
    for (const tx of state.gatewayTransactions) {
      if (tx && tx.id && !existingTxIds.has(tx.id)) {
        doc.gatewayTransactions.push(tx);
        existingTxIds.add(tx.id);
      }
    }
  }
  return doc;
}

async function run() {
  const state = readJson(STATE_PATH, {});
  const logs = readJson(LOGS_PATH, []);
  const companyHistory = loadCompanyHistory(state);
  const userLedger = loadUserLedger(state);
  const today = new Date().toISOString().slice(0, 10);

  if (!state.daily || state.daily.date !== today) {
    state.daily = { date: today, tradesCount: 0, pnl: 0, killTripped: false };
  }

  let openPositions = Array.isArray(state.openPositions) && state.openPositions.length
    ? state.openPositions.slice()
    : (Array.isArray(userLedger.openPositions) && userLedger.openPositions.length
        ? userLedger.openPositions.slice()
        : (state.openPosition ? [state.openPosition] : []));

  const market = state.market || 'ES_BME';
  const timeframe = state.timeframe || '1h';
  const watchlist = normalizeWatchlist(state);
  const clock = getMarketClockInfo(market);
  const activeOperator = state.lastModifiedBy || 'GH_WORKER_AUTO';

  if (state.enabled === false) {
    appendLog(logs, 'WORKER_PAUSED', 'Worker detenido desde la PWA (enabled = false); no se abren ni cierran operaciones', {
      market, watchlistCount: watchlist.length, clock: clock.label
    });
    state.openPositions = openPositions;
    state.openPosition = openPositions[0] || null;
    state.lastRun = new Date().toISOString();
    userLedger.openPositions = openPositions;
    userLedger.updatedAt = state.lastRun;
    companyHistory.updatedAt = state.lastRun;
    writeJson(STATE_PATH, state);
    writeJson(LOGS_PATH, logs);
    writeJson(COMPANY_HISTORY_PATH, companyHistory);
    writeJson(USER_LEDGER_PATH, userLedger);
    return;
  }

  appendLog(logs, 'CYCLE', `Escáner multi-empresa activo (${watchlist.length} valores) en GitHub Actions`, {
    market, watchlist, clock: clock.label, marketOpen: clock.isOpen
  });

  const candlesBySymbol = {};
  const symbolsToFetch = [...new Set([
    ...watchlist,
    ...openPositions.map(p => String(p.symbol || '').toUpperCase()).filter(Boolean)
  ])];

  for (const sym of symbolsToFetch) {
    const prev = state.candlesBySymbol?.[sym] || (state.lastCandles?.at(-1)?.symbol === sym ? state.lastCandles : []);
    candlesBySymbol[sym] = await loadSymbolCandles(sym, timeframe, market, prev, logs, sym === (state.symbol || watchlist[0]));
    // Seed all fetched candles into permanent company_history.json so full evolution is preserved
    for (const c of candlesBySymbol[sym]) {
      recordSymbolCandlePoint(companyHistory, sym, c, null);
    }
  }
  state.candlesBySymbol = candlesBySymbol;

  const maxBarsHold = Number(state.maxBarsHold || 4);
  const stillOpen = [];

  for (const pos of openPositions) {
    const sym = String(pos.symbol || '').toUpperCase();
    const symCandles = candlesBySymbol[sym] || [];
    const lastCandle = symCandles.at(-1);
    const isBuy = pos.side === 'BUY';
    let exitPrice = null;
    let exitReason = null;

    if (lastCandle) {
      if (isBuy) {
        if (lastCandle.low <= pos.stopLoss) { exitPrice = pos.stopLoss; exitReason = 'STOP_LOSS'; }
        else if (lastCandle.high >= pos.takeProfit) { exitPrice = pos.takeProfit; exitReason = 'TAKE_PROFIT'; }
      } else {
        if (lastCandle.high >= pos.stopLoss) { exitPrice = pos.stopLoss; exitReason = 'STOP_LOSS'; }
        else if (lastCandle.low <= pos.takeProfit) { exitPrice = pos.takeProfit; exitReason = 'TAKE_PROFIT'; }
      }
    }

    pos.barsHeld = (pos.barsHeld || 0) + 1;
    if (!exitPrice && (pos.barsHeld >= maxBarsHold || clock.minsToClose <= 10)) {
      exitPrice = lastCandle ? lastCandle.close : pos.entryPrice;
      exitReason = 'INTRADAY_CLOSE';
    }

    if (exitPrice !== null) {
      const grossPnl = isBuy ? (exitPrice - pos.entryPrice) * pos.qty : (pos.entryPrice - exitPrice) * pos.qty;
      const totalCost = Number(((state.commissionPerSide || 1) * 2).toFixed(2));
      const netPnl = Number((grossPnl - totalCost).toFixed(2));
      const investedBase = Math.max(0.01, Number(pos.entryPrice) * Number(pos.qty));
      const marginPct = Number(((netPnl / investedBase) * 100).toFixed(2));
      const closed = {
        id: pos.id,
        openedAt: pos.openedAt || null,
        closedAt: new Date().toISOString(),
        symbol: sym,
        side: pos.side,
        qty: pos.qty,
        entryPrice: pos.entryPrice,
        exitPrice: Number(exitPrice.toFixed(2)),
        reason: exitReason,
        cost: totalCost,
        netPnl,
        marginPct,
        initiatedBy: pos.initiatedBy || activeOperator
      };

      userLedger.trades.push(closed);
      if (!Array.isArray(state.trades)) state.trades = [];
      state.trades.push(closed);
      state.daily.pnl = Number((state.daily.pnl + netPnl).toFixed(2));

      recordSymbolTradeEvent(companyHistory, sym, {
        type: 'SELL_CLOSE',
        ts: closed.closedAt,
        side: pos.side,
        qty: pos.qty,
        entryPrice: pos.entryPrice,
        exitPrice: closed.exitPrice,
        netPnl: closed.netPnl,
        marginPct,
        reason: exitReason,
        stopLoss: pos.stopLoss,
        takeProfit: pos.takeProfit,
        initiatedBy: closed.initiatedBy
      });
      appendLog(logs, 'TRADE_CLOSE', `Venta/Cierre (${exitReason}) en ${closed.symbol}`, closed);
      await sendTelegram(`*Cierre (${exitReason})* — ${closed.symbol} PnL Neto: *${netPnl >= 0 ? '+' : ''}${netPnl.toFixed(2)} €*`);
    } else {
      stillOpen.push(pos);
    }
  }
  openPositions = stillOpen;

  const evaluations = watchlist.map(sym => {
    const cList = candlesBySymbol[sym] || [];
    const ev = evaluateStrategy(cList, state.strategyProfile || 'conservative');
    const symHist = ensureSymbolHistory(companyHistory, sym);
    const boost = Number(symHist.stats?.dynamicScoreBoost || 0);
    const calibratedScore = ev.signal !== 'HOLD'
      ? Number(Math.max(0, (ev.score || 0) + boost).toFixed(3))
      : 0;
    const out = {
      symbol: sym,
      price: ev.price,
      signal: ev.signal,
      score: calibratedScore,
      baseScore: ev.score || 0,
      dynamicBoost: boost,
      atr: ev.atr,
      reason: boost !== 0 && ev.signal !== 'HOLD'
        ? `${ev.reason} [Ajuste hist. ${boost >= 0 ? '+' : ''}${boost.toFixed(2)}]`
        : ev.reason
    };
    recordSymbolCandlePoint(companyHistory, sym, cList.at(-1), out);
    return out;
  }).sort((a, b) => b.score - a.score);

  state.lastEvaluations = evaluations;
  const bestEval = evaluations.find(e => e.signal === 'BUY' || e.signal === 'SELL') || evaluations[0] || {
    symbol: state.symbol || 'SAN', signal: 'HOLD', price: 4.85, score: 0, reason: 'Sin señal clara en las empresas analizadas'
  };

  state.lastSignal = {
    signal: bestEval.signal,
    symbol: bestEval.symbol,
    score: bestEval.score,
    reason: `${bestEval.symbol}: ${bestEval.reason}`,
    price: bestEval.price
  };
  state.lastCandles = candlesBySymbol[bestEval.symbol] || candlesBySymbol[state.symbol] || [];

  appendLog(logs, 'SCAN_SUMMARY', `Mejor oportunidad: ${bestEval.symbol} (${bestEval.signal} · score ${bestEval.score})`, {
    evaluatedCount: evaluations.length,
    top3: evaluations.slice(0, 3).map(x => `${x.symbol}:${x.signal}(${x.score})`)
  });

  const maxConcurrent = Math.max(1, Math.min(15, Number(state.maxConcurrentPositions ?? 1)));
  const alreadyOpenSymbols = new Set(openPositions.map(p => String(p.symbol || '').toUpperCase()));
  const candidates = evaluations
    .filter(e => (e.signal === 'BUY' || e.signal === 'SELL') && !alreadyOpenSymbols.has(e.symbol))
    .sort((a, b) => b.score - a.score);

  if (!clock.isOpen && openPositions.length < maxConcurrent && candidates.length > 0 && state.actionMode !== 'observer') {
    appendLog(logs, 'MARKET_CLOSED', `Mercado ${market} cerrado (${clock.label}); no se abren nuevas posiciones hasta la apertura`, { market, clock: clock.label });
  }

  if (clock.isOpen && openPositions.length < maxConcurrent && candidates.length > 0 && state.actionMode !== 'observer') {
    const preset = RISK_PRESETS[state.riskMode] || RISK_PRESETS.prudent;
    const equity = getEquity(state, userLedger);
    const maxLossDay = equity * preset.maxDailyLossPct;

    if (state.daily.pnl <= -maxLossDay || state.daily.tradesCount >= preset.maxTradesPerDay) {
      if (!state.daily.killTripped) {
        state.daily.killTripped = true;
        appendLog(logs, 'KILL_SWITCH', 'Cortafuegos diario activado', state.daily);
      }
    } else {
      const slotsAvailable = maxConcurrent - openPositions.length;
      const toOpen = candidates.slice(0, slotsAvailable);

      for (const pick of toOpen) {
        if (state.daily.tradesCount >= preset.maxTradesPerDay) break;
        const slDist = Math.max(pick.atr * preset.slMult, pick.price * 0.004);
        const riskEur = equity * preset.riskPct;
        let qty = Math.floor(riskEur / slDist);

        const currentCommitted = openPositions.reduce((acc, p) => acc + (Number(p.qty || 0) * Number(p.entryPrice || 0)), 0);
        const maxPortfolioBudget = Math.max(0, equity);
        const remainingPortfolioBudget = Math.max(0, maxPortfolioBudget - currentCommitted);
        const maxPerPositionPct = Math.min(1.0, Math.max(0.05, Number(state.maxPerPositionPct || 1.0)));
        const allowedNotional = Math.min(remainingPortfolioBudget, maxPortfolioBudget * maxPerPositionPct);

        const maxAffordableQty = Math.floor(allowedNotional / Math.max(0.01, pick.price));
        const allowSingleIfFits = state.allowSingleShareIfAffordable !== false;
        if (qty < 1 && allowSingleIfFits && maxAffordableQty >= 1) {
          qty = 1;
        }
        qty = Math.min(qty, maxAffordableQty);

        if (qty < 1) {
          appendLog(logs, 'CAPITAL_SKIP', `Precio/importe supera el saldo disponible de la cartera (${allowedNotional.toFixed(2)} € libres de ${maxPortfolioBudget.toFixed(2)} €)`, {
            symbol: pick.symbol, price: pick.price, equity: maxPortfolioBudget, currentCommitted, allowedNotional: Number(allowedNotional.toFixed(2))
          });
          continue;
        }

        const notional = qty * pick.price;
        if (currentCommitted + notional > maxPortfolioBudget + 1e-9) {
          appendLog(logs, 'CAPITAL_SKIP', `Operación bloqueada: excedería el valor actual de la cartera (${maxPortfolioBudget.toFixed(2)} €)`, {
            symbol: pick.symbol, notional: Number(notional.toFixed(2)), currentCommitted: Number(currentCommitted.toFixed(2)), equity: maxPortfolioBudget
          });
          continue;
        }
        const tpDist = slDist * preset.tpMult;
        const expectedGrossReward = tpDist * qty;
        const estimatedRoundTripCost = ((state.commissionPerSide || 1) * 2) + (notional * ((state.spreadPct || 0.05) / 100));

        const effectiveMinNotional = (allowSingleIfFits && qty === 1 && notional <= allowedNotional)
          ? Math.min(preset.minNotional, notional)
          : preset.minNotional;
        if (notional >= effectiveMinNotional && estimatedRoundTripCost <= expectedGrossReward * 0.25) {
          const spreadAdj = pick.price * (((state.spreadPct || 0.05) / 100) / 2);
          const fillPrice = pick.signal === 'BUY' ? pick.price + spreadAdj : pick.price - spreadAdj;
          const stopLoss = pick.signal === 'BUY' ? fillPrice - slDist : fillPrice + slDist;
          const takeProfit = pick.signal === 'BUY' ? fillPrice + tpDist : fillPrice - tpDist;

          const newPos = {
            id: 'GH-' + Date.now() + '-' + pick.symbol,
            openedAt: new Date().toISOString(),
            symbol: pick.symbol,
            side: pick.signal,
            qty,
            entryPrice: Number(fillPrice.toFixed(2)),
            stopLoss: Number(stopLoss.toFixed(2)),
            takeProfit: Number(takeProfit.toFixed(2)),
            score: pick.score,
            barsHeld: 0,
            maxBarsHold,
            initiatedBy: activeOperator
          };
          const alpacaRes = await submitAlpacaBracketOrder(newPos);
          if (alpacaRes) {
            newPos.brokerOrder = alpacaRes;
            appendLog(logs, alpacaRes.ok ? 'ALPACA_ORDER' : 'ALPACA_WARN',
              alpacaRes.ok ? `Orden Bracket enviada a Alpaca (${alpacaRes.id})` : `Aviso Alpaca: ${alpacaRes.error}`,
              alpacaRes
            );
          }
          openPositions.push(newPos);
          state.daily.tradesCount += 1;
          const expectedMarginPct = Number((((Math.abs(takeProfit - fillPrice)) / Math.max(0.01, fillPrice)) * 100).toFixed(2));
          recordSymbolTradeEvent(companyHistory, pick.symbol, {
            type: 'BUY_OPEN',
            ts: newPos.openedAt,
            side: newPos.side,
            qty: newPos.qty,
            price: newPos.entryPrice,
            stopLoss: newPos.stopLoss,
            takeProfit: newPos.takeProfit,
            targetMarginPct: expectedMarginPct,
            score: pick.score,
            initiatedBy: activeOperator
          });
          appendLog(logs, 'TRADE_OPEN', `Compra/Orden abierta (${pick.signal}) en mejor empresa ${pick.symbol}`, newPos);
          await sendTelegram(`*Orden ${pick.signal}* — ${qty} ${pick.symbol} @ ${fillPrice.toFixed(2)} € (Score ${pick.score}, SL ${stopLoss.toFixed(2)} / TP ${takeProfit.toFixed(2)})`);
        } else {
          appendLog(logs, 'COST_SKIP', `Candidato ${pick.symbol} descartado por ratio coste/beneficio o nocional mínimo`, {
            symbol: pick.symbol, notional, estimatedRoundTripCost, expectedGrossReward
          });
        }
      }
    }
  }

  const nowIso = new Date().toISOString();
  state.openPositions = openPositions;
  state.openPosition = openPositions[0] || null;
  state.lastRun = nowIso;

  // Keep state.json compact while persisting full datasets in dedicated files
  delete state.historyBySymbol;

  userLedger.openPositions = openPositions;
  userLedger.updatedAt = nowIso;
  companyHistory.updatedAt = nowIso;

  writeJson(STATE_PATH, state);
  writeJson(LOGS_PATH, logs);
  writeJson(COMPANY_HISTORY_PATH, companyHistory);
  writeJson(USER_LEDGER_PATH, userLedger);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
