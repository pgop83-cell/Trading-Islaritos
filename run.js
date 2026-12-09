const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const STATE_PATH = path.join(DATA_DIR, 'state.json');
const LOGS_PATH = path.join(DATA_DIR, 'logs.json');

const TWELVE_DATA_KEY = process.env.TWELVE_DATA_KEY || '';
const TG_TOKEN = process.env.TG_BOT_TOKEN || '';
const TG_CHAT = process.env.TG_CHAT_ID || '';

const RISK_PRESETS = {
  prudent: { riskPct: 0.005, maxDailyLossPct: 0.015, maxTradesPerDay: 2, slMult: 1.5, tpMult: 2.0, minNotional: 100 },
  standard: { riskPct: 0.010, maxDailyLossPct: 0.025, maxTradesPerDay: 3, slMult: 1.5, tpMult: 1.8, minNotional: 100 },
  small_capital: { riskPct: 0.010, maxDailyLossPct: 0.020, maxTradesPerDay: 2, slMult: 1.25, tpMult: 2.0, minNotional: 120 }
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
  if (logs.length > 400) logs.splice(0, logs.length - 400);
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
    SPY: 595.0, QQQ: 510.0, AAPL: 245.0, MSFT: 440.0, NVDA: 142.0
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

async function loadCandles(state, logs) {
  const { symbol, timeframe, market, lastCandles } = state;
  if (TWELVE_DATA_KEY) {
    try {
      const interval = timeframe === '2h' ? '2h' : '1h';
      const querySymbol = market === 'ES_BME' && !symbol.includes(':') ? `${symbol}:BME` : symbol;
      const url = `https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(querySymbol)}&interval=${interval}&outputsize=32&apikey=${TWELVE_DATA_KEY}`;
      const res = await fetch(url);
      const data = await res.json();
      if (Array.isArray(data.values)) {
        appendLog(logs, 'MARKET_DATA', `Velas cargadas desde Twelve Data (${querySymbol})`);
        return data.values.reverse().map(v => ({
          symbol: symbol.toUpperCase(), timeframe, market,
          timestamp: new Date(v.datetime.replace(' ', 'T') + 'Z').toISOString(),
          open: Number(v.open), high: Number(v.high), low: Number(v.low), close: Number(v.close)
        }));
      }
      appendLog(logs, 'WARN', `Twelve Data sin valores útiles (${data.message || 'sin detalle'}), usando simulador`);
    } catch (err) {
      appendLog(logs, 'WARN', `Fallo en Twelve Data (${err.message}), usando simulador`);
    }
  } else {
    appendLog(logs, 'WARN', 'Sin TWELVE_DATA_KEY en secrets; avanzando vela en simulador horario');
  }
  return generateSyntheticCandles(lastCandles, symbol, timeframe, market, 32);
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
    if (emaFast >= emaSlow && last.close >= emaSlow * 0.998) {
      return { signal: 'BUY', price: last.close, atr, reason: 'Tendencia horaria favorable (Conservador)' };
    }
  } else if (profile === 'balanced') {
    const high4 = Math.max(...candles.slice(-5, -1).map(c => c.high));
    const low4 = Math.min(...candles.slice(-5, -1).map(c => c.low));
    if (last.close >= high4 * 0.999) return { signal: 'BUY', price: last.close, atr, reason: 'Ruptura alcista de rango (Equilibrado)' };
    if (last.close <= low4 * 1.001) return { signal: 'SELL', price: last.close, atr, reason: 'Ruptura bajista de rango (Equilibrado)' };
  } else if (profile === 'dynamic') {
    const dist = last.close - emaSlow;
    if (dist < -1.1 * atr) return { signal: 'BUY', price: last.close, atr, reason: 'Rebote tras extensión bajista (Dinámico)' };
    if (dist > 1.1 * atr) return { signal: 'SELL', price: last.close, atr, reason: 'Retroceso tras extensión alcista (Dinámico)' };
  }
  return { signal: 'HOLD', price: last.close, atr, reason: 'Sin señal clara en cierre de vela' };
}

function getEquity(state) {
  const realized = (state.trades || []).reduce((a, t) => a + Number(t.netPnl || 0), 0);
  return Number((Number(state.initialCapital || 1000) + realized).toFixed(2));
}

async function run() {
  const state = readJson(STATE_PATH, {});
  const logs = readJson(LOGS_PATH, []);
  const today = new Date().toISOString().slice(0, 10);

  if (!state.daily || state.daily.date !== today) {
    state.daily = { date: today, tradesCount: 0, pnl: 0, killTripped: false };
  }

  let openPositions = Array.isArray(state.openPositions)
    ? state.openPositions.slice()
    : (state.openPosition ? [state.openPosition] : []);

  const clock = getMarketClockInfo(state.market || 'ES_BME');

  if (state.enabled === false) {
    appendLog(logs, 'WORKER_PAUSED', 'Worker detenido desde la PWA (enabled = false); no se abren ni cierran operaciones', {
      market: state.market, symbol: state.symbol, clock: clock.label
    });
    state.openPositions = openPositions;
    state.openPosition = openPositions[0] || null;
    state.lastRun = new Date().toISOString();
    writeJson(STATE_PATH, state);
    writeJson(LOGS_PATH, logs);
    return;
  }

  appendLog(logs, 'CYCLE', 'Ejecución activa en GitHub Actions', {
    market: state.market, symbol: state.symbol, clock: clock.label, marketOpen: clock.isOpen
  });

  const candles = await loadCandles(state, logs);
  state.lastCandles = candles;
  const lastCandle = candles.at(-1);
  const maxBarsHold = Number(state.maxBarsHold || 4);

  const stillOpen = [];
  for (const pos of openPositions) {
    const isBuy = pos.side === 'BUY';
    let exitPrice = null;
    let exitReason = null;

    if (pos.symbol === state.symbol) {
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
      exitPrice = pos.symbol === state.symbol ? lastCandle.close : pos.entryPrice;
      exitReason = 'INTRADAY_CLOSE';
    }

    if (exitPrice !== null) {
      const grossPnl = isBuy ? (exitPrice - pos.entryPrice) * pos.qty : (pos.entryPrice - exitPrice) * pos.qty;
      const totalCost = Number(((state.commissionPerSide || 1) * 2).toFixed(2));
      const netPnl = Number((grossPnl - totalCost).toFixed(2));
      const closed = {
        id: pos.id, closedAt: new Date().toISOString(), symbol: pos.symbol, side: pos.side,
        qty: pos.qty, entryPrice: pos.entryPrice, exitPrice: Number(exitPrice.toFixed(2)),
        reason: exitReason, cost: totalCost, netPnl
      };
      state.trades.push(closed);
      state.daily.pnl = Number((state.daily.pnl + netPnl).toFixed(2));
      appendLog(logs, 'TRADE_CLOSE', `Venta/Cierre (${exitReason}) en ${closed.symbol}`, closed);
      await sendTelegram(`*Cierre (${exitReason})* — ${closed.symbol} PnL Neto: *${netPnl >= 0 ? '+' : ''}${netPnl.toFixed(2)} €*`);
    } else {
      stillOpen.push(pos);
    }
  }
  openPositions = stillOpen;

  const maxConcurrent = Math.max(1, Math.min(15, Number(state.maxConcurrentPositions || 1)));
  const sig = evaluateStrategy(candles, state.strategyProfile || 'conservative');
  state.lastSignal = { signal: sig.signal, reason: sig.reason, price: sig.price };
  appendLog(logs, 'STRATEGY', `Señal: ${sig.signal}`, { profile: state.strategyProfile, reason: sig.reason, price: sig.price });

  if (openPositions.length < maxConcurrent && (sig.signal === 'BUY' || sig.signal === 'SELL') && state.actionMode !== 'observer') {
    const preset = RISK_PRESETS[state.riskMode] || RISK_PRESETS.prudent;
    const equity = getEquity(state);
    const maxLossDay = equity * preset.maxDailyLossPct;

    if (state.daily.pnl <= -maxLossDay || state.daily.tradesCount >= preset.maxTradesPerDay) {
      if (!state.daily.killTripped) {
        state.daily.killTripped = true;
        appendLog(logs, 'KILL_SWITCH', 'Cortafuegos diario activado', state.daily);
      }
    } else {
      const slDist = Math.max(sig.atr * preset.slMult, sig.price * 0.004);
      const riskEur = equity * preset.riskPct;
      const qty = Math.max(1, Math.floor(riskEur / slDist));
      const notional = qty * sig.price;
      const tpDist = slDist * preset.tpMult;
      const expectedGrossReward = tpDist * qty;
      const estimatedRoundTripCost = ((state.commissionPerSide || 1) * 2) + (notional * ((state.spreadPct || 0.05) / 100));

      if (notional >= preset.minNotional && estimatedRoundTripCost <= expectedGrossReward * 0.25) {
        const spreadAdj = sig.price * (((state.spreadPct || 0.05) / 100) / 2);
        const fillPrice = sig.signal === 'BUY' ? sig.price + spreadAdj : sig.price - spreadAdj;
        const stopLoss = sig.signal === 'BUY' ? fillPrice - slDist : fillPrice + slDist;
        const takeProfit = sig.signal === 'BUY' ? fillPrice + tpDist : fillPrice - tpDist;

        const newPos = {
          id: 'GH-' + Date.now(), openedAt: new Date().toISOString(), symbol: state.symbol,
          side: sig.signal, qty, entryPrice: Number(fillPrice.toFixed(2)),
          stopLoss: Number(stopLoss.toFixed(2)), takeProfit: Number(takeProfit.toFixed(2)),
          barsHeld: 0, maxBarsHold
        };
        openPositions.push(newPos);
        state.daily.tradesCount += 1;
        appendLog(logs, 'TRADE_OPEN', `Compra/Orden abierta (${sig.signal})`, newPos);
        await sendTelegram(`*Orden ${sig.signal}* — ${qty} ${state.symbol} @ ${fillPrice.toFixed(2)} € (SL ${stopLoss.toFixed(2)} / TP ${takeProfit.toFixed(2)})`);
      } else {
        appendLog(logs, 'COST_SKIP', 'Operación descartada por ratio coste/beneficio o nocional mínimo', {
          notional, estimatedRoundTripCost, expectedGrossReward
        });
      }
    }
  }

  state.openPositions = openPositions;
  state.openPosition = openPositions[0] || null;
  state.lastRun = new Date().toISOString();
  writeJson(STATE_PATH, state);
  writeJson(LOGS_PATH, logs);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
