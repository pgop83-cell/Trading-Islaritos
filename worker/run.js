const fs = require('fs');
const path = require('path');
// [1] ARRIBA DEL TODO: guarda de franja horaria y deduplicación para ejecuciones automáticas
const {
  getNewYorkClock,
  // shouldSkipDuplicateSlot,
  // Fix v1.9.5: se importan ambas guardas; run.js usa shouldSkipOutOfSessionSlot y shouldSkipDuplicateSlot
  shouldSkipOutOfSessionSlot,
  shouldSkipDuplicateSlot,
  markSlotEvaluated
} = require('./schedule-guard');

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

// Fix v1.9.5 (moneda): el capital está en EUR; las acciones de EE.UU. cotizan en USD, así que se convierten a EUR.
// fxEurPerUsd = EUR por 1 USD (1 para mercados en EUR). Las velas convertidas llevan ccy:'EUR'.
const FX_FALLBACK_EURUSD = Number(process.env.EURUSD_FALLBACK || 1.15);
let fxEurPerUsd = 1;

function fxApply(value, market) {
  return market === 'US_NYSE' ? Number((Number(value) * fxEurPerUsd).toFixed(4)) : Number(value);
}

function tagCandlesCcy(candles, market) {
  if (market !== 'US_NYSE') return candles;
  return candles.map(c => ({ ...c, ccy: 'EUR' }));
}

async function getEurUsdRate(state, logs) {
  try {
    const url = 'https://query1.finance.yahoo.com/v8/finance/chart/EURUSD%3DX?interval=1h&range=5d';
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; IslaritosFinantials-Worker/1.9.5)', 'Accept': 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const result = data?.chart?.result?.[0];
    const closes = (result?.indicators?.quote?.[0]?.close || []).filter(v => v != null);
    const rate = Number(result?.meta?.regularMarketPrice ?? closes.at(-1));
    if (!Number.isFinite(rate) || rate < 0.5 || rate > 2) throw new Error(`tipo fuera de rango (${rate})`);
    return { rate, source: 'Yahoo Finance (EURUSD=X)' };
  } catch (err) {
    const cached = Number(state?.fx?.rate);
    if (Number.isFinite(cached) && cached >= 0.5 && cached <= 2) {
      appendLog(logs, 'FX_FALLBACK', `EUR/USD: fallo al consultar Yahoo (${err.message}); se usa el último tipo guardado ${cached}`);
      return { rate: cached, source: 'último tipo guardado' };
    }
    appendLog(logs, 'FX_FALLBACK', `EUR/USD: fallo al consultar Yahoo (${err.message}) y sin tipo guardado; se usa el valor por defecto ${FX_FALLBACK_EURUSD}`);
    return { rate: FX_FALLBACK_EURUSD, source: 'valor por defecto' };
  }
}

function readJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return { data: fallback, ok: false, missing: true };
    return { data: JSON.parse(fs.readFileSync(filePath, 'utf8')), ok: true, missing: false };
  } catch (err) {
    return { data: fallback, ok: false, missing: false, error: err.message };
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
  if (logs.length > 800) logs.splice(0, logs.length - 800);
}

async function submitAlpacaBracketOrder(pos, usdPerEur = 1) {
  if (!ALPACA_KEY || !ALPACA_SECRET) return null;
  try {
    // Fix v1.9.5 (moneda): pos.* está en EUR; Alpaca opera en USD, se convierte de vuelta
    const body = {
      symbol: pos.symbol,
      qty: String(pos.qty),
      side: pos.side.toLowerCase(),
      type: 'market',
      time_in_force: 'day',
      order_class: 'bracket',
      // take_profit: { limit_price: Number(pos.takeProfit).toFixed(2) },
      // stop_loss: { stop_price: Number(pos.stopLoss).toFixed(2) }
      take_profit: { limit_price: (Number(pos.takeProfit) * usdPerEur).toFixed(2) },
      stop_loss: { stop_price: (Number(pos.stopLoss) * usdPerEur).toFixed(2) }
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
  if (!TG_TOKEN || !TG_CHAT) return { sent: false, reason: 'Sin TG_BOT_TOKEN o TG_CHAT_ID' };
  try {
    const res = await fetch(`https://api.telegram.org/bot${TG_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TG_CHAT, text, parse_mode: 'Markdown' })
    });
    if (!res.ok) return { sent: false, reason: `HTTP ${res.status}` };
    return { sent: true };
  } catch (e) {
    return { sent: false, reason: e.message };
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
    return {
      label: `${parts.hour}:${parts.minute} ET`,
      weekday: parts.weekday,
      isOpen,
      minsToClose: Math.max(0, (16 * 60) - mins),
      sessionWindow: '09:30 - 16:00 ET (15:30 - 22:00 ES)'
    };
  }
  const fmt = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map(p => [p.type, p.value]));
  const mins = Number(parts.hour) * 60 + Number(parts.minute);
  const dayLower = (parts.weekday || '').toLowerCase();
  const isWeekend = dayLower.startsWith('sáb') || dayLower.startsWith('dom') || dayLower.startsWith('sat') || dayLower.startsWith('sun');
  const isOpen = !isWeekend && mins >= (9 * 60) && mins <= (17 * 60 + 30);
  return {
    label: `${parts.hour}:${parts.minute} ES`,
    weekday: parts.weekday,
    isOpen,
    minsToClose: Math.max(0, (17 * 60 + 30) - mins),
    sessionWindow: '09:00 - 17:30 ES'
  };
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
    // let price = seedPrices[upper] || (market === 'ES_BME' ? 12.50 : 250.0);
    // Fix v1.9.5 (moneda): las semillas de EE.UU. están en USD
    let price = fxApply(seedPrices[upper] || (market === 'ES_BME' ? 12.50 : 250.0), market);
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
  // return candles;
  return tagCandlesCcy(candles, market);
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
      'User-Agent': 'Mozilla/5.0 (compatible; IslaritosFinantials-Worker/1.9.4)',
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
      // open: Number(Number(o).toFixed(4)),
      // high: Number(Number(h).toFixed(4)),
      // low: Number(Number(l).toFixed(4)),
      // close: Number(Number(c).toFixed(4))
      // Fix v1.9.5 (moneda): USD -> EUR en mercados de EE.UU.
      open: fxApply(o, market),
      high: fxApply(h, market),
      low: fxApply(l, market),
      close: fxApply(c, market)
    });
  }

  if (timeframe === '2h') {
    parsed = aggregateTo2hCandles(parsed);
  }
  if (parsed.length < 15) {
    throw new Error(`Velas insuficientes (${parsed.length})`);
  }
  // return { candles: parsed.slice(-32), source: `Yahoo Finance (${yahooTicker})` };
  return { candles: tagCandlesCcy(parsed.slice(-32), market), source: `Yahoo Finance (${yahooTicker})` };
}

function sleepMs(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function mergeCandlesSeries(prevCandles, freshCandles, limit = 32) {
  const map = new Map();
  for (const c of (Array.isArray(prevCandles) ? prevCandles : [])) {
    if (c && c.timestamp) map.set(c.timestamp, c);
  }
  for (const c of (Array.isArray(freshCandles) ? freshCandles : [])) {
    if (c && c.timestamp) map.set(c.timestamp, c);
  }
  return Array.from(map.values())
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .slice(-limit);
}

async function fetchTwelveDataCandles(symbol, timeframe, market, prevCandles = []) {
  const interval = timeframe === '2h' ? '2h' : '1h';
  const querySymbol = market === 'ES_BME' && !symbol.includes(':') ? `${symbol}:BME` : symbol;
  const hasWarmCache = Array.isArray(prevCandles) && prevCandles.length >= 26 && prevCandles.at(-1)?.symbol === symbol.toUpperCase();
  const outSize = hasWarmCache ? 4 : 32;
  const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(querySymbol)}&interval=${interval}&outputsize=${outSize}&apikey=${TWELVE_DATA_KEY}`;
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
    // open: Number(v.open),
    // high: Number(v.high),
    // low: Number(v.low),
    // close: Number(v.close)
    // Fix v1.9.5 (moneda): USD -> EUR en mercados de EE.UU.
    open: fxApply(v.open, market),
    high: fxApply(v.high, market),
    low: fxApply(v.low, market),
    close: fxApply(v.close, market)
  }));
  const slicedEur = tagCandlesCcy(sliced, market);
  // const merged = hasWarmCache ? mergeCandlesSeries(prevCandles, sliced, 32) : sliced;
  const merged = hasWarmCache ? mergeCandlesSeries(prevCandles, slicedEur, 32) : slicedEur;
  return { candles: merged, source: `Twelve Data (${querySymbol}${hasWarmCache ? ' · inc.' : ''})` };
}

let tdCallsInCurrentWindow = 0;
let tdWindowStartMs = 0;

async function loadSymbolCandles(symbol, timeframe, market, prevCandles, logs) {
  const attempts = [];
  if (market === 'US_NYSE' && TWELVE_DATA_KEY) {
    try {
      if (tdCallsInCurrentWindow === 0) tdWindowStartMs = Date.now();
      if (tdCallsInCurrentWindow >= 7) {
        const elapsed = Date.now() - tdWindowStartMs;
        const waitMs = Math.max(2000, 65000 - elapsed);
        appendLog(logs, 'TD_RATE_PACING', `Pausa inteligente Twelve Data (${Math.ceil(waitMs / 1000)}s) tras 7 consultas para respetar límite gratuito de 8/min antes de ${symbol}`);
        await sleepMs(waitMs);
        tdCallsInCurrentWindow = 0;
        tdWindowStartMs = Date.now();
      }
      tdCallsInCurrentWindow += 1;
      const r = await fetchTwelveDataCandles(symbol, timeframe, market, prevCandles);
      return {
        candles: r.candles,
        source: r.source,
        fallbackUsed: false,
        attempts: [...attempts, `${r.source}: OK (${r.candles.length} velas)`]
      };
    } catch (err) {
      attempts.push(`Twelve Data: FALLO (${err.message})`);
    }
  }

  try {
    const r = await fetchYahooCandles(symbol, timeframe, market);
    return {
      candles: r.candles,
      source: r.source,
      fallbackUsed: attempts.length > 0,
      attempts: [...attempts, `${r.source}: OK (${r.candles.length} velas)`]
    };
  } catch (err) {
    attempts.push(`Yahoo Finance: FALLO (${err.message})`);
  }

  const synth = generateSyntheticCandles(prevCandles, symbol, timeframe, market, 32);
  attempts.push(`Simulador horario: OK (${synth.length} velas)`);
  appendLog(logs, 'DATA_FALLBACK', `${symbol}: todas las fuentes externas fallaron (${attempts.slice(0, -1).join(' · ')}); usando simulador horario`, {
    symbol, attempts
  });
  return {
    candles: synth,
    source: 'Simulador horario (fallback)',
    fallbackUsed: true,
    attempts
  };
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
  const prev = candles.length >= 2 ? candles[candles.length - 2] : last;
  const atr = calcATR(candles, 14);
  const emaFast = calcEMA(closes.slice(-12), 9);
  const emaSlow = calcEMA(closes.slice(-24), 21);
  const candleChangePct = prev.close > 0 ? Number((((last.close - prev.close) / prev.close) * 100).toFixed(2)) : 0;
  const bodyChangePct = last.open > 0 ? Number((((last.close - last.open) / last.open) * 100).toFixed(2)) : 0;
  const emaSpreadPct = emaSlow > 0 ? Number((((emaFast - emaSlow) / emaSlow) * 100).toFixed(2)) : 0;
  const priceVsEmaPct = emaSlow > 0 ? Number((((last.close - emaSlow) / emaSlow) * 100).toFixed(2)) : 0;
  const atrPct = last.close > 0 ? Number(((atr / last.close) * 100).toFixed(2)) : 0;

  const metrics = {
    candleChangePct,
    bodyChangePct,
    emaFast: Number(emaFast.toFixed(4)),
    emaSlow: Number(emaSlow.toFixed(4)),
    emaSpreadPct,
    priceVsEmaPct,
    atrPct
  };

  if (profile === 'conservative') {
    const trendRatio = (emaFast - emaSlow) / Math.max(0.01, emaSlow);
    const condEma = emaFast >= emaSlow;
    const condPrice = last.close >= emaSlow * 0.998;
    if (condEma && condPrice) {
      const score = Number((1.0 + Math.max(0, trendRatio * 100) + ((last.close - emaSlow) / atr) * 0.25).toFixed(3));
      return {
        signal: 'BUY', price: last.close, atr, score,
        reason: `Tendencia horaria favorable (EMA9 ${emaSpreadPct >= 0 ? '+' : ''}${emaSpreadPct}% vs EMA21, precio ${priceVsEmaPct >= 0 ? '+' : ''}${priceVsEmaPct}% vs EMA21, vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
        metrics
      };
    }
    const reasonsNo = [];
    if (!condEma) reasonsNo.push(`EMA9 por debajo de EMA21 (${emaSpreadPct}%)`);
    if (!condPrice) reasonsNo.push(`precio bajo umbral EMA21 (${priceVsEmaPct}%)`);
    return {
      signal: 'HOLD', price: last.close, atr, score: 0,
      reason: `NO COMPRAR · ${reasonsNo.join(' y ')} (vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
      metrics
    };
  }

  if (profile === 'balanced') {
    const high4 = Math.max(...candles.slice(-5, -1).map(c => c.high));
    const low4 = Math.min(...candles.slice(-5, -1).map(c => c.low));
    const vsHigh4Pct = high4 > 0 ? Number((((last.close - high4) / high4) * 100).toFixed(2)) : 0;
    const vsLow4Pct = low4 > 0 ? Number((((last.close - low4) / low4) * 100).toFixed(2)) : 0;
    metrics.high4 = Number(high4.toFixed(4));
    metrics.low4 = Number(low4.toFixed(4));
    metrics.vsHigh4Pct = vsHigh4Pct;
    metrics.vsLow4Pct = vsLow4Pct;

    if (last.close >= high4 * 0.999) {
      const breakoutPct = ((last.close - high4) / Math.max(0.01, high4)) * 100;
      const score = Number((1.1 + Math.max(0, breakoutPct * 40) + ((last.close - high4) / atr) * 0.3).toFixed(3));
      return {
        signal: 'BUY', price: last.close, atr, score,
        reason: `Ruptura alcista de rango 4v (cierre ${vsHigh4Pct >= 0 ? '+' : ''}${vsHigh4Pct}% vs máx ${high4.toFixed(2)}, vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
        metrics
      };
    }
    if (last.close <= low4 * 1.001) {
      const breakdownPct = ((low4 - last.close) / Math.max(0.01, low4)) * 100;
      const score = Number((1.1 + Math.max(0, breakdownPct * 40) + ((low4 - last.close) / atr) * 0.3).toFixed(3));
      return {
        signal: 'SELL', price: last.close, atr, score,
        reason: `Ruptura bajista de rango 4v (cierre ${vsLow4Pct >= 0 ? '+' : ''}${vsLow4Pct}% vs mín ${low4.toFixed(2)}, vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
        metrics
      };
    }
    return {
      signal: 'HOLD', price: last.close, atr, score: 0,
      reason: `NO OPERAR · Dentro del rango 4v [${low4.toFixed(2)}..${high4.toFixed(2)}] (a ${vsHigh4Pct}% de romper techo y ${vsLow4Pct >= 0 ? '+' : ''}${vsLow4Pct}% de romper suelo; vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
      metrics
    };
  }

  if (profile === 'dynamic') {
    const dist = last.close - emaSlow;
    const atrUnits = Number((dist / atr).toFixed(2));
    metrics.atrUnitsFromEma21 = atrUnits;
    if (dist < -1.1 * atr) {
      const score = Number((1.2 + (Math.abs(dist) / atr) * 0.45).toFixed(3));
      return {
        signal: 'BUY', price: last.close, atr, score,
        reason: `Rebote tras extensión bajista (${atrUnits} ATR bajo EMA21, ${priceVsEmaPct}%, vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
        metrics
      };
    }
    if (dist > 1.1 * atr) {
      const score = Number((1.2 + (Math.abs(dist) / atr) * 0.45).toFixed(3));
      return {
        signal: 'SELL', price: last.close, atr, score,
        reason: `Retroceso tras extensión alcista (+${atrUnits} ATR sobre EMA21, +${priceVsEmaPct}%, vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
        metrics
      };
    }
    return {
      signal: 'HOLD', price: last.close, atr, score: 0,
      reason: `NO OPERAR · Distancia moderada a EMA21 (${atrUnits} ATR / ${priceVsEmaPct}%, umbral ±1.10 ATR; vela ${candleChangePct >= 0 ? '+' : ''}${candleChangePct}%)`,
      metrics
    };
  }

  return { signal: 'HOLD', price: last.close, atr, score: 0, reason: 'Sin señal clara en cierre de vela', metrics };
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
  const doc = (raw.ok && raw.data && typeof raw.data === 'object')
    ? raw.data
    : { schemaVersion: '1.8.0', updatedAt: null, symbols: {} };
  if (!doc.symbols || typeof doc.symbols !== 'object') doc.symbols = {};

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
  const doc = (raw.ok && raw.data && typeof raw.data === 'object')
    ? raw.data
    : {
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
  const stateRead = readJson(STATE_PATH, {});
  const logsRead = readJson(LOGS_PATH, []);
  const compRead = readJson(COMPANY_HISTORY_PATH, null);
  const ledgerRead = readJson(USER_LEDGER_PATH, null);

  const state = (stateRead.ok && stateRead.data && typeof stateRead.data === 'object') ? stateRead.data : {};
  const logs = (logsRead.ok && Array.isArray(logsRead.data)) ? logsRead.data : [];
  const companyHistory = loadCompanyHistory(state);
  const userLedger = loadUserLedger(state);
  const today = new Date().toISOString().slice(0, 10);

  // 1. Diagnóstico de integridad de ficheros y configuración al inicio del ciclo
  const fileHealth = [
    { file: 'state.json', ok: stateRead.ok, missing: stateRead.missing, error: stateRead.error || null },
    { file: 'logs.json', ok: logsRead.ok, missing: logsRead.missing, error: logsRead.error || null },
    { file: 'company_history.json', ok: compRead.ok, missing: compRead.missing, error: compRead.error || null },
    { file: 'user_ledger.json', ok: ledgerRead.ok, missing: ledgerRead.missing, error: ledgerRead.error || null }
  ];
  const badFiles = fileHealth.filter(f => !f.ok);
  if (badFiles.length > 0) {
    appendLog(logs, 'FILE_HEALTH_WARN', `Aviso en ficheros de datos: ${badFiles.map(f => `${f.file} (${f.error || (f.missing ? 'no existía aún' : 'error')})`).join(', ')}`, { fileHealth });
  } else {
    appendLog(logs, 'FILE_HEALTH_OK', 'Todos los ficheros persistentes (state, logs, company_history, user_ledger) leídos correctamente', {
      envSecrets: {
        hasTwelveDataKey: Boolean(TWELVE_DATA_KEY),
        hasAlpacaCredentials: Boolean(ALPACA_KEY && ALPACA_SECRET),
        hasTelegramConfig: Boolean(TG_TOKEN && TG_CHAT)
      }
    });
  }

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
  const maxConcurrent = Math.max(1, Math.min(15, Number(state.maxConcurrentPositions ?? 1)));
  const preset = RISK_PRESETS[state.riskMode] || RISK_PRESETS.prudent;
  const equity = getEquity(state, userLedger);
  const nyClock = getNewYorkClock();
  const forceManual = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  const scheduleCheck = shouldSkipOutOfSessionSlot(state, nyClock, forceManual);

  if (market === 'US_NYSE' && scheduleCheck.skip && openPositions.length === 0) {
    appendLog(logs, 'SKIP_OUT_OF_SESSION', scheduleCheck.reason, { nyClock });
    writeJson(LOGS_PATH, logs);
    return;
  }

  state.workerStatus = {
    phase: 'RUNNING',
    startedAt: new Date().toISOString(),
    slotKey: nyClock.slotKey,
    isOpeningRun: nyClock.isOpeningWindow && !scheduleCheck.isOpeningAlreadyDone,
    market,
    watchlistCount: watchlist.length
  };
  writeJson(STATE_PATH, state);

  // [2] AL INICIO DEL CICLO: evita repetir apertura/señal en la misma franja o fuera de hora US_NYSE
  // const nyClock = getNewYorkClock();
  // const forceManual = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  // Fix v1.9.5: nyClock y forceManual ya están declarados arriba (redeclaración = SyntaxError)
  const scheduleGuard = shouldSkipDuplicateSlot(state, nyClock, forceManual);
  if (market === 'US_NYSE' && scheduleGuard.skip && openPositions.length === 0) {
    appendLog(logs, 'SKIP_SLOT', scheduleGuard.reason, { nyClock, slotKey: nyClock.slotKey });
    writeJson(LOGS_PATH, logs);
    return;
  }

  appendLog(logs, 'CYCLE_START', `Inicio de ciclo · Mercado ${market} (${clock.label}, ${clock.sessionWindow}) · Abierta=${clock.isOpen} · Modo=${state.actionMode || 'autopilot'} · Perfil=${state.strategyProfile || 'conservative'}/${state.riskMode || 'prudent'} · Capital=${equity.toFixed(2)}€ · Posiciones=${openPositions.length}/${maxConcurrent}`, {
    market, timeframe, clock, actionMode: state.actionMode || 'autopilot',
    strategyProfile: state.strategyProfile || 'conservative', riskMode: state.riskMode || 'prudent',
    equity, maxConcurrent, maxBarsHold: Number(state.maxBarsHold || 4),
    allowSingleShareIfAffordable: state.allowSingleShareIfAffordable !== false,
    compoundProfits: state.compoundProfits !== false,
    watchlist
  });

  if (state.enabled === false) {
    appendLog(logs, 'WORKER_PAUSED', `DECISIÓN: NO OPERAR · Worker detenido manualmente (enabled=false); se omiten compras y cierres`, {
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

  // 2. Carga de velas con trazabilidad de fuente y posibles errores
  // Fix v1.9.5 (moneda): tipo EUR/USD para convertir precios de EE.UU. a EUR (capital en EUR)
  if (market === 'US_NYSE') {
    const fx = await getEurUsdRate(state, logs);
    fxEurPerUsd = 1 / fx.rate;
    state.fx = { pair: 'EURUSD', rate: Number(fx.rate.toFixed(5)), updatedAt: new Date().toISOString(), source: fx.source };
    appendLog(logs, 'FX_RATE', `Tipo EUR/USD = ${fx.rate.toFixed(4)} (${fx.source}); precios de EE.UU. convertidos a EUR`);
    // Posiciones abiertas heredadas (guardadas en USD): se convierten una sola vez a EUR
    for (const p of openPositions) {
      if (p.ccy !== 'EUR') {
        p.entryPrice = Number((Number(p.entryPrice) * fxEurPerUsd).toFixed(2));
        p.stopLoss = Number((Number(p.stopLoss) * fxEurPerUsd).toFixed(2));
        p.takeProfit = Number((Number(p.takeProfit) * fxEurPerUsd).toFixed(2));
        p.ccy = 'EUR';
        p.fxMigratedAt = new Date().toISOString();
        appendLog(logs, 'FX_MIGRATE_POSITION', `${p.symbol}: posición abierta heredada convertida de USD a EUR (tipo ${fx.rate.toFixed(4)}): entrada ${p.entryPrice}€ · SL ${p.stopLoss}€ · TP ${p.takeProfit}€`);
      }
    }
  } else {
    fxEurPerUsd = 1;
  }
  const candlesBySymbol = {};
  const symbolsToFetch = [...new Set([
    ...watchlist,
    ...openPositions.map(p => String(p.symbol || '').toUpperCase()).filter(Boolean)
  ])];

  for (const sym of symbolsToFetch) {
    // const prev = state.candlesBySymbol?.[sym] || (state.lastCandles?.at(-1)?.symbol === sym ? state.lastCandles : []);
    let prev = state.candlesBySymbol?.[sym] || (state.lastCandles?.at(-1)?.symbol === sym ? state.lastCandles : []);
    // Caché antigua en USD (sin ccy:'EUR'): se descarta para no mezclar monedas
    if (market === 'US_NYSE' && Array.isArray(prev) && prev.length && prev.at(-1)?.ccy !== 'EUR') prev = [];
    const fetchInfo = await loadSymbolCandles(sym, timeframe, market, prev, logs);
    candlesBySymbol[sym] = fetchInfo.candles;
    for (const c of candlesBySymbol[sym]) {
      recordSymbolCandlePoint(companyHistory, sym, c, null);
    }
    const lastC = candlesBySymbol[sym].at(-1);
    const prevC = candlesBySymbol[sym].length >= 2 ? candlesBySymbol[sym][candlesBySymbol[sym].length - 2] : lastC;
    const chgPct = (prevC && prevC.close > 0) ? (((lastC.close - prevC.close) / prevC.close) * 100).toFixed(2) : '0.00';
    appendLog(
      logs,
      fetchInfo.fallbackUsed ? 'CANDLES_FALLBACK' : 'CANDLES_LOADED',
      `${sym}: ${candlesBySymbol[sym].length} velas (${timeframe}) desde ${fetchInfo.source} · Último cierre=${Number(lastC.close).toFixed(2)} (${Number(chgPct) >= 0 ? '+' : ''}${chgPct}% vs vela ant.)`,
      { symbol: sym, source: fetchInfo.source, fallbackUsed: fetchInfo.fallbackUsed, lastClose: lastC.close, changePct: Number(chgPct), attempts: fetchInfo.attempts }
    );
  }
  state.candlesBySymbol = candlesBySymbol;

  // 3. Revisión detallada de posiciones abiertas (por qué se mantienen o por qué se cierran)
  const maxBarsHold = Number(state.maxBarsHold || 4);
  const stillOpen = [];

  for (const pos of openPositions) {
    const sym = String(pos.symbol || '').toUpperCase();
    const symCandles = candlesBySymbol[sym] || [];
    const lastCandle = symCandles.at(-1);
    const isBuy = pos.side === 'BUY';
    const curPrice = lastCandle ? Number(lastCandle.close) : Number(pos.entryPrice);
    const latentGross = isBuy ? (curPrice - pos.entryPrice) * pos.qty : (pos.entryPrice - curPrice) * pos.qty;
    const latentPct = (pos.entryPrice * pos.qty) > 0 ? Number(((latentGross / (pos.entryPrice * pos.qty)) * 100).toFixed(2)) : 0;

    let exitPrice = null;
    let exitReason = null;

    // Fix v1.9.5 (rentabilidad): SL/TP solo con precio posterior a la entrada. Las velas con inicio posterior a la apertura
    // usan su rango completo; la vela que contiene la apertura (incluye precio anterior a entrar) solo se evalúa con su cierre actual.
    const openedMs = Date.parse(pos.openedAt) || 0;
    const checkTouch = (hi, lo) => {
      if (isBuy) {
        if (lo <= pos.stopLoss) { exitPrice = pos.stopLoss; exitReason = 'STOP_LOSS'; }
        else if (hi >= pos.takeProfit) { exitPrice = pos.takeProfit; exitReason = 'TAKE_PROFIT'; }
      } else {
        if (hi >= pos.stopLoss) { exitPrice = pos.stopLoss; exitReason = 'STOP_LOSS'; }
        else if (lo <= pos.takeProfit) { exitPrice = pos.takeProfit; exitReason = 'TAKE_PROFIT'; }
      }
    };
    for (const c of symCandles) {
      if (!(Date.parse(c.timestamp) > openedMs)) continue;
      checkTouch(Number(c.high), Number(c.low));
      if (exitPrice !== null) break;
    }
    if (exitPrice === null && lastCandle && !(Date.parse(lastCandle.timestamp) > openedMs)) {
      checkTouch(Number(lastCandle.close), Number(lastCandle.close));
    }
    // if (lastCandle) {
    //   if (isBuy) {
    //     if (lastCandle.low <= pos.stopLoss) { exitPrice = pos.stopLoss; exitReason = 'STOP_LOSS'; }
    //     else if (lastCandle.high >= pos.takeProfit) { exitPrice = pos.takeProfit; exitReason = 'TAKE_PROFIT'; }
    //   } else {
    //     if (lastCandle.high >= pos.stopLoss) { exitPrice = pos.stopLoss; exitReason = 'STOP_LOSS'; }
    //     else if (lastCandle.low <= pos.takeProfit) { exitPrice = pos.takeProfit; exitReason = 'TAKE_PROFIT'; }
    //   }
    // }

    // const nextBarsHeld = (pos.barsHeld || 0) + 1;
    // pos.barsHeld = nextBarsHeld;
    // Fix v1.9.5 (rentabilidad): barsHeld contaba ejecuciones del worker (cada 5 min) y no velas; ahora solo suma velas nuevas
    const lastBarTs = lastCandle ? String(lastCandle.timestamp) : null;
    if (pos.lastBarTs === undefined) {
      pos.lastBarTs = lastBarTs; // posición heredada: se toma la vela actual como referencia sin sumar
    } else if (lastBarTs && lastBarTs !== pos.lastBarTs) {
      pos.barsHeld = (pos.barsHeld || 0) + 1;
      pos.lastBarTs = lastBarTs;
    }
    pos.barsHeld = pos.barsHeld || 0;
    if (!exitPrice && (pos.barsHeld >= maxBarsHold || clock.minsToClose <= 10)) {
      exitPrice = lastCandle ? lastCandle.close : pos.entryPrice;
      exitReason = pos.barsHeld >= maxBarsHold ? 'MAX_BARS_HOLD' : 'INTRADAY_CLOSE';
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
      appendLog(logs, 'TRADE_CLOSE', `CIERRE (${exitReason}) en ${closed.symbol}: ${closed.qty} acc. entrada ${closed.entryPrice.toFixed(2)} -> salida ${closed.exitPrice.toFixed(2)} | Margen=${marginPct >= 0 ? '+' : ''}${marginPct}% | PnL Neto=${netPnl >= 0 ? '+' : ''}${netPnl.toFixed(2)}€ (costes ${totalCost.toFixed(2)}€)`, closed);
      const tg = await sendTelegram(`*Cierre (${exitReason})* — ${closed.symbol} PnL Neto: *${netPnl >= 0 ? '+' : ''}${netPnl.toFixed(2)} €* (${marginPct >= 0 ? '+' : ''}${marginPct}%)`);
      if (TG_TOKEN && TG_CHAT && !tg.sent) appendLog(logs, 'TELEGRAM_WARN', `Error enviando alerta Telegram de cierre: ${tg.reason}`);
    } else {
      stillOpen.push(pos);
      appendLog(logs, 'POSITION_HOLD', `MANTIENE ABIERTA ${sym} (${pos.side} ${pos.qty} acc.): entrada ${Number(pos.entryPrice).toFixed(2)} vs actual ${curPrice.toFixed(2)} (${latentPct >= 0 ? '+' : ''}${latentPct}% / ${latentGross >= 0 ? '+' : ''}${latentGross.toFixed(2)}€) · Velas ${pos.barsHeld}/${maxBarsHold} · SL ${Number(pos.stopLoss).toFixed(2)} / TP ${Number(pos.takeProfit).toFixed(2)}`, {
        symbol: sym, qty: pos.qty, entryPrice: pos.entryPrice, curPrice, latentPct, barsHeld: pos.barsHeld, maxBarsHold, stopLoss: pos.stopLoss, takeProfit: pos.takeProfit
      });
    }
  }
  openPositions = stillOpen;

  // 4. Evaluación completa de CADA acción de la watchlist (porcentaje, puntuación, ajuste y motivo)
  const evaluations = watchlist.map(sym => {
    const cList = candlesBySymbol[sym] || [];
    const ev = evaluateStrategy(cList, state.strategyProfile || 'conservative');
    const symHist = ensureSymbolHistory(companyHistory, sym);
    const boost = Number(symHist.stats?.dynamicScoreBoost || 0);
    const calibratedScore = ev.signal !== 'HOLD'
      ? Number(Math.max(0, (ev.score || 0) + boost).toFixed(3))
      : 0;
    const reasonWithBoost = boost !== 0 && ev.signal !== 'HOLD'
      ? `${ev.reason} [Score base ${ev.score} + Ajuste hist. ${boost >= 0 ? '+' : ''}${boost.toFixed(3)} = ${calibratedScore}]`
      : ev.reason;

    const out = {
      symbol: sym,
      price: ev.price,
      signal: ev.signal,
      score: calibratedScore,
      baseScore: ev.score || 0,
      dynamicBoost: boost,
      atr: ev.atr,
      changePct: ev.metrics?.candleChangePct ?? 0,
      metrics: ev.metrics || {},
      reason: reasonWithBoost
    };
    recordSymbolCandlePoint(companyHistory, sym, cList.at(-1), out);

    appendLog(
      logs,
      ev.signal === 'HOLD' ? 'EVAL_HOLD' : 'EVAL_SIGNAL',
      `[${sym}] Precio=${Number(out.price).toFixed(2)} (${out.changePct >= 0 ? '+' : ''}${out.changePct}%) · Señal=${out.signal} · Score=${out.score.toFixed(3)} · ${out.reason}`,
      {
        symbol: sym,
        price: out.price,
        signal: out.signal,
        score: out.score,
        baseScore: out.baseScore,
        dynamicBoost: out.dynamicBoost,
        atr: out.atr,
        metrics: out.metrics
      }
    );

    return out;
  }).sort((a, b) => b.score - a.score);

  state.lastEvaluations = evaluations;
  const bestEval = evaluations.find(e => e.signal === 'BUY' || e.signal === 'SELL') || evaluations[0] || {
    symbol: state.symbol || 'SAN', signal: 'HOLD', price: 4.85, score: 0, changePct: 0, reason: 'Sin señal clara en las empresas analizadas'
  };

  state.lastSignal = {
    signal: bestEval.signal,
    symbol: bestEval.symbol,
    score: bestEval.score,
    reason: `${bestEval.symbol}: ${bestEval.reason}`,
    price: bestEval.price
  };
  state.lastCandles = candlesBySymbol[bestEval.symbol] || candlesBySymbol[state.symbol] || [];

  const buyCount = evaluations.filter(e => e.signal === 'BUY').length;
  const sellCount = evaluations.filter(e => e.signal === 'SELL').length;
  const holdCount = evaluations.filter(e => e.signal === 'HOLD').length;

  appendLog(logs, 'SCAN_SUMMARY', `Resumen escaneo (${evaluations.length} valores): ${buyCount} BUY, ${sellCount} SELL, ${holdCount} HOLD · Ganadora: ${bestEval.symbol} (${bestEval.signal} · score ${bestEval.score})`, {
    evaluatedCount: evaluations.length,
    buyCount, sellCount, holdCount,
    ranking: evaluations.map((x, idx) => `#${idx + 1} ${x.symbol}:${x.signal}(${x.score}, ${x.changePct >= 0 ? '+' : ''}${x.changePct}%)`)
  });

  // 5. Decisión de apertura: explicar con claridad por qué SÍ o por qué NO se compra
  const alreadyOpenSymbols = new Set(openPositions.map(p => String(p.symbol || '').toUpperCase()));
  const candidates = evaluations
    .filter(e => (e.signal === 'BUY' || e.signal === 'SELL') && !alreadyOpenSymbols.has(e.symbol))
    .sort((a, b) => b.score - a.score);

  if (state.actionMode === 'observer') {
    appendLog(logs, 'DECISION_NO_TRADE', `DECISIÓN: NO SE ABRE OPERACIÓN · Modo actuador en OBSERVADOR (solo evalúa; candidatos: ${candidates.length})`, {
      actionMode: 'observer', candidates: candidates.map(c => c.symbol)
    });
  } else if (!clock.isOpen) {
    appendLog(logs, 'DECISION_NO_TRADE', `DECISIÓN: NO SE ABRE OPERACIÓN · Mercado ${market} cerrado (${clock.label}, horario ${clock.sessionWindow}); ${candidates.length} candidato(s) listos para cuando abra`, {
      market, clock: clock.label, candidates: candidates.map(c => `${c.symbol}:${c.signal}(${c.score})`)
    });
  } else if (openPositions.length >= maxConcurrent) {
    appendLog(logs, 'DECISION_NO_TRADE', `DECISIÓN: NO SE ABRE OPERACIÓN · Cupo completo de posiciones simultáneas (${openPositions.length}/${maxConcurrent} abiertas)`, {
      openPositionsCount: openPositions.length, maxConcurrent, openSymbols: [...alreadyOpenSymbols]
    });
  } else if (candidates.length === 0) {
    appendLog(logs, 'DECISION_NO_TRADE', `DECISIÓN: NO SE ABRE OPERACIÓN · Ninguna empresa fuera de cartera ha superado el umbral de señal BUY/SELL en esta vela (${holdCount}/${evaluations.length} en HOLD)`, {
      market, clock: clock.label, evaluatedCount: evaluations.length
    });
  } else {
    const maxLossDay = equity * preset.maxDailyLossPct;
    if (state.daily.pnl <= -maxLossDay || state.daily.tradesCount >= preset.maxTradesPerDay) {
      if (!state.daily.killTripped) state.daily.killTripped = true;
      appendLog(logs, 'KILL_SWITCH', `DECISIÓN: NO SE ABRE OPERACIÓN · Cortafuegos diario activo (PnL hoy ${state.daily.pnl.toFixed(2)}€ vs límite -${maxLossDay.toFixed(2)}€ o trades ${state.daily.tradesCount}/${preset.maxTradesPerDay})`, state.daily);
    } else {
      const slotsAvailable = maxConcurrent - openPositions.length;
      const toOpen = candidates.slice(0, slotsAvailable);
      appendLog(logs, 'CANDIDATES_SELECTED', `Evaluando ${toOpen.length} candidato(s) para ${slotsAvailable} hueco(s) libre(s): ${toOpen.map(c => `${c.symbol} (${c.signal}, score ${c.score}, precio ${c.price})`).join(', ')}`, {
        slotsAvailable, riskMode: state.riskMode || 'prudent', preset, equity
      });

      for (const pick of toOpen) {
        if (state.daily.tradesCount >= preset.maxTradesPerDay) {
          appendLog(logs, 'TRADE_SKIP_LIMIT', `${pick.symbol}: DESCARTADA · Alcanzado máximo diario de operaciones (${preset.maxTradesPerDay})`, { symbol: pick.symbol });
          break;
        }
        const slDist = Math.max(pick.atr * preset.slMult, pick.price * 0.004);
        const riskEur = equity * preset.riskPct;
        const rawQtyByRisk = Math.floor(riskEur / slDist);
        let qty = rawQtyByRisk;

        const currentCommitted = openPositions.reduce((acc, p) => acc + (Number(p.qty || 0) * Number(p.entryPrice || 0)), 0);
        const maxPortfolioBudget = Math.max(0, equity);
        const remainingPortfolioBudget = Math.max(0, maxPortfolioBudget - currentCommitted);
        const maxPerPositionPct = Math.min(1.0, Math.max(0.05, Number(state.maxPerPositionPct || 1.0)));
        const allowedNotional = Math.min(remainingPortfolioBudget, maxPortfolioBudget * maxPerPositionPct);

        const maxAffordableQty = Math.floor(allowedNotional / Math.max(0.01, pick.price));
        const allowSingleIfFits = state.allowSingleShareIfAffordable !== false;
        let singleShareApplied = false;
        if (qty < 1 && allowSingleIfFits && maxAffordableQty >= 1) {
          qty = 1;
          singleShareApplied = true;
        }
        qty = Math.min(qty, maxAffordableQty);

        if (qty < 1) {
          appendLog(logs, 'CAPITAL_SKIP', `${pick.symbol}: DESCARTADA · Saldo disponible insuficiente (${allowedNotional.toFixed(2)}€ libres de ${maxPortfolioBudget.toFixed(2)}€) para comprar al menos 1 acción a ${Number(pick.price).toFixed(2)}€ (qtyPorRiesgo=${rawQtyByRisk}, allowSingleShare=${allowSingleIfFits})`, {
            symbol: pick.symbol, price: pick.price, equity: maxPortfolioBudget, currentCommitted: Number(currentCommitted.toFixed(2)),
            allowedNotional: Number(allowedNotional.toFixed(2)), rawQtyByRisk,
            // allowSingleShareIfFits
            // Fix v1.9.5: la variable se llama allowSingleIfFits; la forma abreviada lanzaba ReferenceError y abortaba el worker
            allowSingleShareIfFits: allowSingleIfFits
          });
          continue;
        }

        const notional = qty * pick.price;
        if (currentCommitted + notional > maxPortfolioBudget + 1e-9) {
          appendLog(logs, 'CAPITAL_SKIP', `${pick.symbol}: DESCARTADA · Excedería capital total de cartera (${(currentCommitted + notional).toFixed(2)}€ > ${maxPortfolioBudget.toFixed(2)}€)`, {
            symbol: pick.symbol, notional: Number(notional.toFixed(2)), currentCommitted: Number(currentCommitted.toFixed(2)), equity: maxPortfolioBudget
          });
          continue;
        }

        const tpDist = slDist * preset.tpMult;
        const expectedGrossReward = tpDist * qty;
        const estimatedRoundTripCost = ((state.commissionPerSide || 1) * 2) + (notional * ((state.spreadPct || 0.05) / 100));
        const costRatioPct = expectedGrossReward > 0 ? Number(((estimatedRoundTripCost / expectedGrossReward) * 100).toFixed(1)) : 999;

        const effectiveMinNotional = (allowSingleIfFits && qty === 1 && notional <= allowedNotional)
          ? Math.min(preset.minNotional, notional)
          : preset.minNotional;

        if (notional >= effectiveMinNotional && estimatedRoundTripCost <= expectedGrossReward * 0.25) {
          const spreadAdj = pick.price * (((state.spreadPct || 0.05) / 100) / 2);
          const fillPrice = pick.signal === 'BUY' ? pick.price + spreadAdj : pick.price - spreadAdj;
          const stopLoss = pick.signal === 'BUY' ? fillPrice - slDist : fillPrice + slDist;
          const takeProfit = pick.signal === 'BUY' ? fillPrice + tpDist : fillPrice - tpDist;
          const targetMarginPct = Number((((Math.abs(takeProfit - fillPrice)) / Math.max(0.01, fillPrice)) * 100).toFixed(2));
          const slPct = Number((((Math.abs(fillPrice - stopLoss)) / Math.max(0.01, fillPrice)) * 100).toFixed(2));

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
            reason: pick.reason,
            barsHeld: 0,
            lastBarTs: (candlesBySymbol[pick.symbol] || []).at(-1)?.timestamp ? String(candlesBySymbol[pick.symbol].at(-1).timestamp) : null,
            maxBarsHold,
            initiatedBy: activeOperator,
            ccy: 'EUR'
          };

          if (ALPACA_KEY && ALPACA_SECRET) {
            // const alpacaRes = await submitAlpacaBracketOrder(newPos);
            const alpacaRes = await submitAlpacaBracketOrder(newPos, market === 'US_NYSE' ? 1 / fxEurPerUsd : 1);
            if (alpacaRes) {
              newPos.brokerOrder = alpacaRes;
              appendLog(logs, alpacaRes.ok ? 'ALPACA_ORDER' : 'ALPACA_ERROR',
                alpacaRes.ok ? `${pick.symbol}: Orden Bracket enviada a Alpaca (id=${alpacaRes.id}, estado=${alpacaRes.status})` : `${pick.symbol}: Fallo al enviar orden a Alpaca (${alpacaRes.error})`,
                alpacaRes
              );
            }
          }

          openPositions.push(newPos);
          state.daily.tradesCount += 1;
          recordSymbolTradeEvent(companyHistory, pick.symbol, {
            type: 'BUY_OPEN',
            ts: newPos.openedAt,
            side: newPos.side,
            qty: newPos.qty,
            price: newPos.entryPrice,
            stopLoss: newPos.stopLoss,
            takeProfit: newPos.takeProfit,
            targetMarginPct,
            score: pick.score,
            initiatedBy: activeOperator
          });

          appendLog(
            logs,
            'TRADE_OPEN',
            `APERTURA APROBADA (${pick.signal}) en ${pick.symbol}: ${qty} acc. @ ${newPos.entryPrice.toFixed(2)}€ (nocional ${notional.toFixed(2)}€${singleShareApplied ? ', compra mínima 1 acc.' : `, riesgo teórico ${riskEur.toFixed(2)}€`}) · SL ${newPos.stopLoss.toFixed(2)}€ (-${slPct}%) / TP ${newPos.takeProfit.toFixed(2)}€ (+${targetMarginPct}%) · Score ${pick.score} · Coste est. ${estimatedRoundTripCost.toFixed(2)}€ (${costRatioPct}% del TP bruto)`,
            newPos
          );

          const tg = await sendTelegram(`*Orden ${pick.signal}* — ${qty} ${pick.symbol} @ ${fillPrice.toFixed(2)} € (Score ${pick.score}, SL ${stopLoss.toFixed(2)} / TP ${takeProfit.toFixed(2)})`);
          if (TG_TOKEN && TG_CHAT && !tg.sent) appendLog(logs, 'TELEGRAM_WARN', `Error enviando alerta Telegram de apertura: ${tg.reason}`);
        } else {
          const reasonsSkip = [];
          if (notional < effectiveMinNotional) reasonsSkip.push(`nocional ${notional.toFixed(2)}€ < mínimo ${effectiveMinNotional.toFixed(2)}€`);
          if (estimatedRoundTripCost > expectedGrossReward * 0.25) reasonsSkip.push(`coste est. ${estimatedRoundTripCost.toFixed(2)}€ (${costRatioPct}%) supera el 25% del TP bruto (${expectedGrossReward.toFixed(2)}€)`);
          appendLog(logs, 'COST_SKIP', `${pick.symbol}: DESCARTADA · ${reasonsSkip.join(' y ')} (qty=${qty}, precio=${Number(pick.price).toFixed(2)}€)`, {
            symbol: pick.symbol, qty, price: pick.price, notional: Number(notional.toFixed(2)),
            effectiveMinNotional: Number(effectiveMinNotional.toFixed(2)),
            estimatedRoundTripCost: Number(estimatedRoundTripCost.toFixed(2)),
            expectedGrossReward: Number(expectedGrossReward.toFixed(2)),
            costRatioPct
          });
        }
      }
    }
  }

  const nowIso = new Date().toISOString();
  const loadedSymbolsCount = Object.values(candlesBySymbol).filter(arr => Array.isArray(arr) && arr.length > 0).length;
  const recentFallbackUsed = logs.slice(-Math.max(15, symbolsToFetch.length + 5)).some(
    l => l.category === 'CANDLES_FALLBACK' || l.category === 'DATA_FALLBACK'
  );
  const resolvedActionLabel = openPositions.length > 0
    ? `${openPositions[0].side === 'BUY' ? 'COMPRA' : 'VENTA'} EN JUEGO (${openPositions.map(p => p.symbol).join(', ')})`
    : (bestEval.signal === 'BUY'
        ? `COMPRA (${bestEval.symbol})`
        : bestEval.signal === 'SELL'
          ? `VENTA (${bestEval.symbol})`
          : 'A LA ESPERA (HOLD)');

  state.openPositions = openPositions;
  state.openPosition = openPositions[0] || null;
  state.lastRun = nowIso;
  state.workerStatus = {
    phase: 'ACTIVE',
    finishedAt: nowIso,
    slotKey: nyClock.slotKey,
    isOpeningRun: Boolean(state.workerStatus?.isOpeningRun),
    dataSourceOk: loadedSymbolsCount > 0,
    loadedSymbols: loadedSymbolsCount,
    totalSymbols: symbolsToFetch.length,
    fallbackUsed: recentFallbackUsed,
    actionSummary: resolvedActionLabel,
    openPositionsCount: openPositions.length
  };
  // Object.assign(state, markSlotEvaluated(state, nyClock)); // Fix v1.9.5: llamada duplicada (idempotente), se mantiene la de [3]
  // [3] AL FINAL DEL CICLO: registra la franja evaluada para no duplicar en el cron de respaldo
  Object.assign(state, markSlotEvaluated(state, nyClock));
  delete state.historyBySymbol;

  userLedger.openPositions = openPositions;
  userLedger.updatedAt = nowIso;
  companyHistory.updatedAt = nowIso;

  try {
    writeJson(STATE_PATH, state);
    writeJson(LOGS_PATH, logs);
    writeJson(COMPANY_HISTORY_PATH, companyHistory);
    writeJson(USER_LEDGER_PATH, userLedger);
    appendLog(logs, 'CYCLE_END', `Fin de ciclo OK · Posiciones abiertas al cerrar: ${openPositions.length}/${maxConcurrent} · Trades cerrados acumulados: ${(userLedger.trades || []).length}`, {
      openCount: openPositions.length, maxConcurrent, totalClosedTrades: (userLedger.trades || []).length, finishedAt: nowIso
    });
    // Rewrite logs.json once more so CYCLE_END is included in the persisted log
    writeJson(LOGS_PATH, logs);
  } catch (writeErr) {
    console.error('Error escribiendo ficheros de salida:', writeErr);
    process.exit(1);
  }
}

// run().catch(err => {
//   console.error('Error fatal en worker:', err);
//   process.exit(1);
// });
// Fix v1.9.5: permite reutilizar el motor desde tools/backtest.js sin ejecutar el worker al importarlo
if (require.main === module) {
  run().catch(err => {
    console.error('Error fatal en worker:', err);
    process.exit(1);
  });
}

module.exports = { evaluateStrategy, calcEMA, calcATR, RISK_PRESETS };
