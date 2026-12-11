/**
 * Backtest del motor de IslaritosFinantials (v1.9.5).
 *
 *   node tools/backtest.js --download   # descarga ~2 años de velas 1h de Yahoo a tools/data/hist.json (necesita internet)
 *   node tools/backtest.js              # backtest + búsqueda de parámetros sobre tools/data/hist.json
 *   node tools/backtest.js --synthetic  # SOLO prueba funcional con datos aleatorios (resultados sin valor)
 *
 * Reutiliza evaluateStrategy de worker/run.js. Datos partidos en entrenamiento (60%) y validación (40%):
 * una variante solo es fiable si es rentable en AMBOS tramos. Escribe tools/backtest-report.md.
 */
const fs = require('fs');
const path = require('path');
const { evaluateStrategy, calcEMA, RISK_PRESETS } = require('../worker/run.js');

const DATA_PATH = path.join(__dirname, 'data', 'hist.json');
const HISTORY_PATH = path.join(__dirname, '..', 'worker', 'data', 'company_history.json');
// Velas diarias (1 por día): no hay cierre intradía forzado y maxBars cuenta días
let DAILY = false;

// Lee worker/data/company_history.json ({symbols:{SYM:{points:[{ts,open,high,low,close}]}}}) y detecta si es diario
function loadCompanyHistory() {
  const raw = JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
  const out = {};
  for (const s of SYMBOLS) {
    const pts = raw.symbols?.[s]?.points || [];
    out[s] = pts.filter(p => [p.open, p.high, p.low, p.close].every(v => Number.isFinite(Number(v))))
      .map(p => ({ timestamp: new Date(p.ts).toISOString(), open: +p.open, high: +p.high, low: +p.low, close: +p.close }))
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  }
  const n = out.AAPL?.length || 0;
  const days = new Set((out.AAPL || []).map(c => c.timestamp.slice(0, 10))).size;
  DAILY = n > 0 && n / Math.max(days, 1) < 1.5;
  console.log(`Historial: ${n} velas AAPL en ${days} días → modo ${DAILY ? 'DIARIO' : 'HORARIO'}`);
  return out;
}

const REPORT_PATH = path.join(__dirname, 'backtest-report.md');
const SYMBOLS = ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'JPM', 'V', 'XOM', 'SPY', 'QQQ'];
const INITIAL_CAPITAL = 1000;
const COMMISSION_PER_SIDE = 0.05;
const SPREAD_PCT = 0.03;

async function downloadHistory() {
  const out = {};
  for (const s of SYMBOLS) {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${s}?interval=1h&range=730d`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
    if (!res.ok) throw new Error(`${s}: HTTP ${res.status}`);
    const r = (await res.json()).chart.result[0];
    const q = r.indicators.quote[0];
    const candles = [];
    r.timestamp.forEach((t, i) => {
      if ([q.open[i], q.high[i], q.low[i], q.close[i]].some(v => v == null)) return;
      candles.push({ timestamp: new Date(t * 1000).toISOString(), open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i] });
    });
    out[s] = candles;
    console.log(`${s}: ${candles.length} velas (${candles[0]?.timestamp.slice(0, 10)} → ${candles.at(-1)?.timestamp.slice(0, 10)})`);
  }
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(out));
}

function syntheticHistory() {
  const out = {};
  for (const s of SYMBOLS) {
    let price = 100 + Math.random() * 300;
    const candles = [];
    for (let d = 0; d < 250; d++) {
      const day = new Date(Date.UTC(2025, 0, 1) + d * 86400000);
      if ([0, 6].includes(day.getUTCDay())) continue;
      for (let h = 0; h < 7; h++) {
        const t = new Date(day.getTime() + (14.5 + h) * 3600000);
        const open = price;
        const close = open * (1 + (Math.random() - 0.5) * 0.012);
        candles.push({ timestamp: t.toISOString(), open, high: Math.max(open, close) * (1 + Math.random() * 0.003), low: Math.min(open, close) * (1 - Math.random() * 0.003), close });
        price = close;
      }
    }
    out[s] = candles;
  }
  return out;
}

// opts: profile, trend (EMA larga), atrMin (% ATR/precio), skipFirst (barras iniciales del día a ignorar)
function signalFor(candles, barOfDay, opts) {
  const win = candles.slice(-32);
  if (win.length < 26) return null;
  const ev = evaluateStrategy(win, opts.profile);
  if (ev.signal === 'HOLD') return null;
  if (opts.atrMin && (ev.atr / ev.price) * 100 < opts.atrMin) return null;
  if (opts.skipFirst && barOfDay < opts.skipFirst) return null;
  if (opts.trend) {
    const closes = candles.slice(-opts.trend * 3).map(c => c.close);
    if (closes.length < opts.trend) return null;
    const ema = calcEMA(closes, opts.trend);
    if (ev.signal === 'BUY' && ev.price < ema) return null;
    if (ev.signal === 'SELL' && ev.price > ema) return null;
  }
  return ev;
}

function simulate(data, from, to, opts) {
  const preset = { ...RISK_PRESETS[opts.risk || 'standard'] };
  if (opts.slMult) preset.slMult = opts.slMult;
  if (opts.tpMult) preset.tpMult = opts.tpMult;
  const maxBars = opts.maxBars || 7;
  const maxConcurrent = opts.maxConcurrent || 5;
  const timeline = new Map();
  for (const s of SYMBOLS) (data[s] || []).forEach((c, idx) => {
    if (!timeline.has(c.timestamp)) timeline.set(c.timestamp, []);
    timeline.get(c.timestamp).push({ s, idx });
  });
  const stamps = [...timeline.keys()].sort();
  const slice = stamps.slice(Math.floor(stamps.length * from), Math.floor(stamps.length * to));
  const dayBars = new Map();
  for (const ts of slice) { const k = ts.slice(0, 10); dayBars.set(k, (dayBars.get(k) || 0) + 1); }
  const dayCounter = new Map();

  let equity = INITIAL_CAPITAL, peak = equity, maxDD = 0, open = [];
  let dayKey = '', dayPnl = 0, dayTrades = 0;
  const trades = [];

  for (const ts of slice) {
    const k = ts.slice(0, 10);
    if (k !== dayKey) { dayKey = k; dayPnl = 0; dayTrades = 0; }
    const barOfDay = dayCounter.get(k) || 0;
    dayCounter.set(k, barOfDay + 1);
    const barsInDay = dayBars.get(k);
    const here = new Map(timeline.get(ts).map(e => [e.s, e.idx]));

    const still = [];
    for (const p of open) {
      const idx = here.get(p.symbol);
      if (idx === undefined) { still.push(p); continue; }
      const bar = data[p.symbol][idx];
      const buy = p.side === 'BUY';
      let exit = null;
      if (buy ? bar.low <= p.sl : bar.high >= p.sl) exit = p.sl;
      else if (buy ? bar.high >= p.tp : bar.low <= p.tp) exit = p.tp;
      p.bars += 1;
      if (exit === null && (p.bars >= maxBars || (!DAILY && barOfDay === barsInDay - 1))) exit = bar.close;
      if (exit === null) { still.push(p); continue; }
      const net = (buy ? exit - p.entry : p.entry - exit) * p.qty - COMMISSION_PER_SIDE * 2;
      equity += net; dayPnl += net;
      trades.push({ net });
      peak = Math.max(peak, equity); maxDD = Math.max(maxDD, (peak - equity) / peak);
    }
    open = still;

    if (dayPnl <= -equity * preset.maxDailyLossPct || dayTrades >= preset.maxTradesPerDay) continue;
    if (!DAILY && barOfDay >= barsInDay - 1) continue;
    const cands = [];
    for (const [s, idx] of here) {
      if (open.some(p => p.symbol === s)) continue;
      const ev = signalFor(data[s].slice(Math.max(0, idx - 120), idx + 1), barOfDay, opts);
      if (ev) cands.push({ s, ev });
    }
    cands.sort((a, b) => b.ev.score - a.ev.score);
    for (const c of cands) {
      if (open.length >= maxConcurrent || dayTrades >= preset.maxTradesPerDay) break;
      const price = c.ev.price;
      const slDist = Math.max(c.ev.atr * preset.slMult, price * 0.004);
      const committed = open.reduce((a, p) => a + p.qty * p.entry, 0);
      const maxQty = Math.floor(Math.max(0, equity - committed) / price);
      let qty = Math.floor((equity * preset.riskPct) / slDist);
      if (qty < 1 && maxQty >= 1) qty = 1;
      qty = Math.min(qty, maxQty);
      if (qty < 1) continue;
      const buy = c.ev.signal === 'BUY';
      const adj = price * (SPREAD_PCT / 100 / 2);
      const entry = buy ? price + adj : price - adj;
      const tpDist = slDist * preset.tpMult;
      if (COMMISSION_PER_SIDE * 2 > tpDist * qty * 0.25) continue;
      open.push({ symbol: c.s, side: c.ev.signal, qty, entry, sl: buy ? entry - slDist : entry + slDist, tp: buy ? entry + tpDist : entry - tpDist, bars: 0 });
      dayTrades += 1;
    }
  }
  const wins = trades.filter(t => t.net > 0);
  const gp = wins.reduce((a, t) => a + t.net, 0);
  const gl = -trades.filter(t => t.net <= 0).reduce((a, t) => a + t.net, 0);
  return {
    trades: trades.length,
    net: Number((equity - INITIAL_CAPITAL).toFixed(2)),
    pf: gl > 0 ? Number((gp / gl).toFixed(2)) : (gp > 0 ? 99 : 0),
    dd: Number((maxDD * 100).toFixed(1))
  };
}

function buildGrid() {
  const grid = [];
  for (const profile of ['conservative', 'balanced', 'dynamic'])
    for (const slMult of [1.0, 1.5, 2.0])
      for (const tpMult of [1.5, 2.0, 3.0])
        for (const maxBars of [3, 5, 7])
          for (const trend of [0, 50])
            for (const atrMin of [0, 0.25])
              grid.push({ profile, slMult, tpMult, maxBars, trend, atrMin, risk: 'standard' });
  return grid;
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--download')) { downloadHistory().catch(e => { console.error(e); process.exit(1); }); return; }
  const synthetic = args.includes('--synthetic');
  let data;
  if (synthetic) data = syntheticHistory();
  else if (fs.existsSync(HISTORY_PATH)) data = loadCompanyHistory();
  else if (fs.existsSync(DATA_PATH)) data = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  else { console.error('Falta tools/data/hist.json: ejecuta antes "node tools/backtest.js --download" (necesita internet).'); process.exit(1); }

  const baseline = { profile: 'balanced', slMult: 1.5, tpMult: 1.8, maxBars: 7, trend: 0, atrMin: 0, risk: 'standard' };
  const rows = buildGrid().map(o => ({ o, train: simulate(data, 0, 0.6, o), test: simulate(data, 0.6, 1, o) }));
  const base = { train: simulate(data, 0, 0.6, baseline), test: simulate(data, 0.6, 1, baseline) };
  const robust = rows.filter(r => r.train.net > 0 && r.test.net > 0 && r.train.pf > 1.1 && r.test.pf > 1.1 && r.train.trades >= 30 && r.test.trades >= 20)
    .sort((a, b) => (b.train.net + b.test.net) - (a.train.net + a.test.net)).slice(0, 15);

  const fmt = o => `${o.profile} SL${o.slMult} TP${o.tpMult} barras${o.maxBars} tend${o.trend || '-'} atr≥${o.atrMin || '-'}`;
  const line = (n, r) => `| ${n} | ${r.train.trades}/${r.train.net}/${r.train.pf}/${r.train.dd}% | ${r.test.trades}/${r.test.net}/${r.test.pf}/${r.test.dd}% |`;
  const md = [
    `# Informe de backtest ${synthetic ? '(DATOS SINTÉTICOS: SOLO PRUEBA FUNCIONAL, SIN VALOR)' : ''}`,
    `Generado: ${new Date().toISOString()} · Capital ${INITIAL_CAPITAL} · comisión ${COMMISSION_PER_SIDE}/lado · spread ${SPREAD_PCT}%`,
    'Formato: operaciones / PnL neto / profit factor / drawdown máx.',
    '\n## Línea base (configuración actual)\n| Variante | Entrenamiento 60% | Validación 40% |\n|---|---|---|',
    line(fmt(baseline), base),
    '\n## Variantes robustas (rentables en ambos tramos, PF>1.1)\n| Variante | Entrenamiento 60% | Validación 40% |\n|---|---|---|',
    ...(robust.length ? robust.map(r => line(fmt(r.o), r)) : ['| (ninguna supera los filtros) | | |']),
    `\nVariantes probadas: ${rows.length}. Con tantas combinaciones algunas salen bien por azar: confirmar con operativa simulada real antes de adoptar cambios.`
  ].join('\n');
  fs.writeFileSync(REPORT_PATH, md);
  console.log(md);
}

main();
