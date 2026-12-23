/**
 * Estudio nocturno de reglas de compra y venta de Trading Islaritos.
 *
 *   node tools/estudio-nocturno.mjs --download   # baja ~2 años de velas 1h de Yahoo (25 empresas + SPY) y hace el estudio
 *   node tools/estudio-nocturno.mjs              # reutiliza tools/data/estudio-velas.json si ya existe
 *   node tools/estudio-nocturno.mjs --synthetic  # SOLO prueba funcional con datos aleatorios (resultados sin valor)
 *
 * Simula el motor real (worker/run.js): ruptura con velas cerradas, filtro de tendencia EMA21 y de mercado (SPY),
 * stop por ATR con tope, tamaño por riesgo, break-even y stop de seguimiento, objetivo en R, máximo de velas,
 * señal bajista, freno diario y pausa tras stop. Usa las funciones evaluateExit/evaluateBreakout del propio worker
 * (la ruptura se precalcula con una copia rápida que se comprueba contra la original al arrancar).
 *
 * Para no engañarse con el azar, las variantes se eligen con el tramo de entrenamiento (los primeros 3/4 del
 * histórico) y solo se recomiendan si TAMBIÉN mejoran en el tramo de validación (el último 1/4, el más reciente),
 * que el buscador no ha visto. Escribe estudio/ultimo.md, estudio/ultimo.json y estudio/AAAA-MM-DD.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateExit, evaluateBreakout, RISK_PROFILES, DEFAULT_WATCHLIST } from '../worker/run.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_PATH = path.join(ROOT, 'tools', 'data', 'estudio-velas.json');
const OUT_DIR = path.join(ROOT, 'estudio');
const SYMBOLS = [...new Set([...DEFAULT_WATCHLIST, 'SPY'])];
const readJson = (...p) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, ...p), 'utf8')); } catch { return null; } };
// Capital con el que trabaja el bot (worker/reinicio.json). Los límites en euros se pensaron para 1000 € y se escalan.
const INITIAL_CAPITAL = Number(readJson('worker', 'reinicio.json')?.capital || readJson('state.json')?.initialCapital || 1000);
const scaleEur = (x) => Number((x * INITIAL_CAPITAL / 1000).toFixed(2));
const SLIPPAGE_PCT = Number(process.env.ESTUDIO_SLIPPAGE_PCT || 0.05); // por lado (Alpaca no cobra comisión)
const RANDOM_TRIALS = Number(process.env.ESTUDIO_TRIALS || 1500);
const WINDOW = 39; // el worker pide 40 velas y descarta la que está en curso
const args = process.argv.slice(2);

// ---------- datos ----------
async function yahoo(symbol, interval, range) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = (await res.json()).chart.result[0];
      const q = r.indicators.quote[0];
      const out = [];
      r.timestamp.forEach((t, i) => {
        if ([q.open[i], q.high[i], q.low[i], q.close[i]].some((v) => v == null || Number.isNaN(v))) return;
        out.push({ ts: new Date(t * 1000).toISOString(), open: q.open[i], high: q.high[i], low: q.low[i], close: q.close[i] });
      });
      return out;
    } catch (err) {
      if (attempt === 4) throw new Error(`${symbol}: ${err.message}`);
      await new Promise((r) => setTimeout(r, attempt * 3000));
    }
  }
}

async function download() {
  const candles = {};
  for (const s of SYMBOLS) {
    candles[s] = await yahoo(s, '1h', '730d');
    console.log(`${s}: ${candles[s].length} velas (${candles[s][0]?.ts.slice(0, 10)} → ${candles[s].at(-1)?.ts.slice(0, 10)})`);
    await new Promise((r) => setTimeout(r, 400));
  }
  let fx = [];
  try { fx = (await yahoo('EURUSD=X', '1d', '2y')).map((c) => ({ day: c.ts.slice(0, 10), rate: c.close })); } catch (e) { console.log('EURUSD:', e.message); }
  const data = { downloadedAt: new Date().toISOString(), candles, fx };
  fs.mkdirSync(path.dirname(DATA_PATH), { recursive: true });
  fs.writeFileSync(DATA_PATH, JSON.stringify(data));
  return data;
}

function synthetic() {
  const candles = {};
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const s of SYMBOLS) {
    let price = 50 + rnd() * 400;
    const arr = [];
    for (let d = 0; d < 500; d++) {
      const day = new Date(Date.UTC(2025, 0, 2) + d * 86400000);
      if ([0, 6].includes(day.getUTCDay())) continue;
      for (let h = 0; h < 7; h++) {
        const t = new Date(day.getTime() + (14.5 + h) * 3600000);
        const open = price * (1 + (h === 0 ? (rnd() - 0.5) * 0.01 : 0));
        const close = open * (1 + (rnd() - 0.49) * 0.012);
        arr.push({ ts: t.toISOString(), open, high: Math.max(open, close) * (1 + rnd() * 0.003), low: Math.min(open, close) * (1 - rnd() * 0.003), close });
        price = close;
      }
    }
    candles[s] = arr;
  }
  return { downloadedAt: new Date().toISOString(), candles, fx: [] };
}

// ---------- preparación (todo lo que no depende de los parámetros) ----------
const nyFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const nyTimeFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hour12: false });

function calcEma(values) { // copia exacta de worker/run.js (EMA21 sembrada con el primer valor y redondeada)
  if (!values.length) return 0;
  const k = 2 / 22;
  let ema = values[0];
  for (let i = 1; i < values.length; i++) ema = values[i] * k + ema * (1 - k);
  return Number(ema.toFixed(2));
}

function prepare(raw) {
  const fxByDay = new Map(raw.fx.map((f) => [f.day, f.rate]));
  const fxDays = [...fxByDay.keys()].sort();
  const fxFor = (day) => {
    if (fxByDay.has(day)) return fxByDay.get(day);
    let best = null;
    for (const d of fxDays) { if (d <= day) best = d; else break; }
    return best ? fxByDay.get(best) : 1.15;
  };
  const series = {};
  for (const s of SYMBOLS) {
    const src = (raw.candles[s] || []).slice().sort((a, b) => a.ts.localeCompare(b.ts));
    if (src.length < 60) continue;
    const c = src.map((x) => {
      const r = fxFor(x.ts.slice(0, 10));
      return { ts: x.ts, open: x.open / r, high: x.high / r, low: x.low / r, close: x.close / r };
    });
    const n = c.length;
    const ms = new Float64Array(n), dayNum = new Int32Array(n), nyDay = new Array(n), etMin = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      ms[i] = Date.parse(c[i].ts);
      nyDay[i] = nyFmt.format(new Date(ms[i]));
      dayNum[i] = Math.round(Date.parse(nyDay[i] + 'T12:00:00Z') / 86400000);
      const [h, m] = nyTimeFmt.format(new Date(ms[i])).split(':').map(Number);
      etMin[i] = (h % 24) * 60 + m;
    }
    const firstOfDay = new Uint8Array(n), lastOfDay = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      firstOfDay[i] = i === 0 || dayNum[i] !== dayNum[i - 1] ? 1 : 0;
      lastOfDay[i] = i === n - 1 || dayNum[i] !== dayNum[i + 1] ? 1 : 0;
    }
    // EMA21 y ATR14 sobre la ventana de velas cerradas que vería el worker (39 velas que terminan en i)
    const ema = new Float64Array(n), atr = new Float64Array(n), enough = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const from = Math.max(0, i - WINDOW + 1);
      const closes = [];
      for (let j = from; j <= i; j++) closes.push(c[j].close);
      ema[i] = calcEma(closes);
      enough[i] = i - from + 1 >= 21 ? 1 : 0;
      const trs = [];
      for (let j = Math.max(from + 1, i - 13); j <= i; j++) {
        trs.push(Math.max(c[j].high - c[j].low, Math.abs(c[j].high - c[j - 1].close), Math.abs(c[j].low - c[j - 1].close)));
      }
      atr[i] = trs.length ? trs.reduce((a, b) => a + b, 0) / trs.length : 0;
    }
    const crossesWeekend = (a, b) => {
      for (let d = dayNum[a] + 1; d < dayNum[b]; d++) { const wd = ((d % 7) + 11) % 7; if (wd === 0 || wd === 6) return true; }
      return false;
    };
    // Ruptura con sesgo 0 para 2, 3 y 4 velas: dir (+1 alcista, -1 bajista, 0 nada) y puntuación.
    const brk = {};
    for (const bb of [2, 3, 4]) {
      const dir = new Int8Array(n), score = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const from = Math.max(0, i - WINDOW + 1);
        if (i - from + 1 < bb + 1) continue;
        let weekend = false, hi = -Infinity, lo = Infinity;
        for (let j = i - bb; j < i; j++) { if (crossesWeekend(j, i)) weekend = true; hi = Math.max(hi, c[j].high); lo = Math.min(lo, c[j].low); }
        if (weekend) continue;
        const last = c[i];
        const chg = last.open ? ((last.close - last.open) / last.open) * 100 : 0;
        if (last.close > hi && chg > 0) {
          const bp = ((last.close - hi) / hi) * 100;
          dir[i] = 1; score[i] = Number((Math.abs(chg) + Math.max(0.1, bp) * 10).toFixed(3));
        } else if (last.close < lo && chg < 0) {
          const bp = ((last.close - lo) / lo) * 100;
          dir[i] = -1; score[i] = Number((Math.abs(chg) + Math.abs(Math.min(-0.1, bp)) * 10).toFixed(3));
        }
      }
      brk[bb] = { dir, score };
    }
    series[s] = { c, ms, nyDay, etMin, firstOfDay, lastOfDay, ema, atr, enough, brk };
  }
  return series;
}

// Comprueba que la ruptura precalculada coincide con evaluateBreakout del worker.
function selfCheck(series) {
  let checked = 0, bad = 0;
  for (const s of Object.keys(series).slice(0, 6)) {
    const S = series[s];
    for (let i = 40; i < S.c.length; i += 37) {
      for (const bb of [2, 3]) {
        const cfg = { breakoutBars: bb, minSignalScore: 0.8, profileLabel: 'x' };
        const win = S.c.slice(Math.max(0, i - WINDOW + 1), i + 1);
        const ref = evaluateBreakout(win, cfg, 0);
        const mine = S.brk[bb].dir[i] === 1 && S.brk[bb].score[i] >= 0.8 ? 'BUY' : S.brk[bb].dir[i] === -1 && S.brk[bb].score[i] >= 0.8 ? 'SELL' : 'HOLD';
        checked++;
        if (ref.signal !== mine) bad++;
      }
    }
  }
  return { checked, bad };
}

// ---------- simulador ----------
const DAY_MS = 86400000;

function simulate(series, P, timeline, splitMs) {
  const syms = Object.keys(series);
  const spy = series.SPY;
  let cash = INITIAL_CAPITAL;
  const open = []; // posiciones
  const trades = [];
  const lastStop = {}; // símbolo -> ms del último STOP_LOSS
  const closedByDay = new Map();
  let peak = INITIAL_CAPITAL, maxDD = 0, peakTest = null, maxDDTest = 0, peakTrain = INITIAL_CAPITAL, maxDDTrain = 0;
  const idxOf = {}; // símbolo -> índice actual
  for (const s of syms) idxOf[s] = -1;
  const slip = SLIPPAGE_PCT / 100;
  const bb = P.breakoutBars;
  const sigAt = (S, i) => {
    if (i < 0) return 'HOLD';
    const d = S.brk[bb].dir[i], sc = S.brk[bb].score[i];
    if (d === 1 && sc >= P.minSignalScore) return 'BUY';
    if (d === -1 && sc >= P.minSignalScore) return 'SELL';
    return 'HOLD';
  };
  const posCandles = (pos, S, i, partialOpen) => {
    const arr = S.c.slice(pos.entryIdx, i);
    if (partialOpen) { const o = S.c[i].open; arr.push({ ts: S.c[i].ts, open: o, high: o, low: o, close: o }); } else arr.push(S.c[i]);
    return arr;
  };
  const close = (k, S, s, exit, i) => {
    const pos = open[k];
    const price = exit.price * (1 - slip);
    const proceeds = pos.qty * price;
    const pnl = proceeds - pos.notional;
    cash += proceeds;
    open.splice(k, 1);
    const t = { symbol: s, openMs: pos.openMs, closeMs: S.ms[i], pnl, r: pos.riskAmount > 0 ? pnl / pos.riskAmount : 0, reason: exit.reason.replace(/ \(.*\)$/, ''), gap: /hueco/.test(exit.reason), etMinEntry: pos.etMinEntry, nightsHeld: Math.round((S.ms[i] - pos.openMs) / DAY_MS) };
    trades.push(t);
    const dk = S.nyDay[i];
    closedByDay.set(dk, (closedByDay.get(dk) || 0) + pnl);
    if (/^STOP_LOSS/.test(exit.reason)) lastStop[s] = S.ms[i];
  };

  for (const ts of timeline) {
    // avanzar índices
    const here = [];
    for (const s of syms) {
      const S = series[s];
      const j = idxOf[s] + 1;
      if (j < S.c.length && S.c[j].ts === ts) { idxOf[s] = j; here.push(s); }
    }
    if (!here.length) continue;
    const tsMs = Date.parse(ts);

    // 1) Inicio de la vela: salidas por hueco, máximo de velas y señal bajista (con la vela anterior ya cerrada)
    for (let k = open.length - 1; k >= 0; k--) {
      const pos = open[k];
      if (!here.includes(pos.symbol)) continue;
      const S = series[pos.symbol], i = idxOf[pos.symbol];
      const ex = evaluateExit(pos, posCandles(pos, S, i, true), S.c[i].open, sigAt(S, i - 1), P);
      if (ex.reason) close(k, S, pos.symbol, ex, i);
    }
    // 2) Entradas al inicio de la vela con la señal de la vela anterior cerrada
    const firstHere = here.find((s) => series[s].c[idxOf[s]]);
    const Sref = series[firstHere];
    const iref = idxOf[firstHere];
    const today = Sref.nyDay[iref];
    const equity = cash + open.reduce((a, p) => { const S = series[p.symbol]; return a + p.qty * S.c[Math.max(0, idxOf[p.symbol])].open; }, 0);
    const dailyStop = P.maxDailyLossPct > 0 && (closedByDay.get(today) || 0) <= -equity * (P.maxDailyLossPct / 100);
    let marketDown = false;
    if (P.trendFilter && spy && idxOf.SPY >= 1 && here.includes('SPY')) {
      const k = idxOf.SPY - 1;
      marketDown = spy.enough[k] && spy.c[k].close < spy.ema[k];
    }
    const cands = [];
    if (!dailyStop && !marketDown) {
      for (const s of here) {
        if (s === 'SPY' && !DEFAULT_WATCHLIST.includes('SPY')) continue;
        if (open.some((p) => p.symbol === s)) continue;
        const S = series[s], i = idxOf[s], k = i - 1;
        if (k < 0 || sigAt(S, k) !== 'BUY') continue;
        if (lastStop[s] !== undefined && tsMs - lastStop[s] < P.cooldownHours * 3600000) continue;
        if (P.trendFilter && (!S.enough[k] || S.c[k].close <= S.ema[k])) continue;
        if (P.skipFirstBar && S.firstOfDay[k]) continue; // ruptura hecha con la primera vela del día
        if (P.skipLastBar && S.lastOfDay[i]) continue; // comprar en la última media hora
        if (P.minAtrPct && (S.atr[k] / S.c[k].close) * 100 < P.minAtrPct) continue;
        cands.push({ s, score: S.brk[bb].score[k], atr: S.atr[k], i });
      }
      cands.sort((a, b) => b.score - a.score);
    }
    for (const cand of cands) {
      if (open.length >= P.maxConcurrent) break;
      const S = series[cand.s], i = cand.i;
      const unitPrice = S.c[i].open * (1 + slip);
      const maxStopDist = unitPrice * (P.stopLossPct / 100);
      const atrStopDist = cand.atr > 0 ? cand.atr * P.stopAtrMult : maxStopDist;
      const stopDist = Math.max(unitPrice * 0.003, Math.min(atrStopDist, maxStopDist));
      const riskBudget = equity * (P.riskPerTradePct / 100);
      const allowedCash = Math.min(cash, Math.max(P.minNotional, cash * P.maxPositionCashPct));
      let qty = Math.min(Math.floor(allowedCash / unitPrice), Math.floor(riskBudget / stopDist));
      if (qty < 1 && unitPrice <= cash && stopDist <= riskBudget) qty = 1;
      const notional = qty * unitPrice;
      if (qty < 1 || notional > cash || notional < P.minNotional) continue;
      const stop = unitPrice - stopDist;
      open.push({
        symbol: cand.s, qty, entryPrice: unitPrice, entryBarTs: S.c[i].ts, entryIdx: i + 1, openMs: S.ms[i], etMinEntry: S.etMin[i],
        notional, initialStopPrice: stop, stopLossPrice: stop, atrAtEntry: cand.atr, riskAmount: qty * stopDist,
        takeProfitPrice: unitPrice + stopDist * P.takeProfitR
      });
      cash -= notional;
    }
    // 3) Durante la vela: stops y objetivo con la vela completa
    for (let k = open.length - 1; k >= 0; k--) {
      const pos = open[k];
      if (!here.includes(pos.symbol)) continue;
      const S = series[pos.symbol], i = idxOf[pos.symbol];
      if (S.c[i].ts === pos.entryBarTs) continue; // la vela de entrada no cuenta (igual que el worker)
      const ex = evaluateExit(pos, S.c.slice(pos.entryIdx, i + 1), S.c[i].close, 'HOLD', { ...P, maxBarsHold: 1e9 });
      if (ex.reason) { close(k, S, pos.symbol, ex, i); continue; }
      if (P.flatAtClose && S.lastOfDay[i]) close(k, S, pos.symbol, { reason: 'CIERRE_DIA', price: S.c[i].close }, i);
    }
    // curva de capital al cierre de la vela
    const eq = cash + open.reduce((a, p) => a + p.qty * series[p.symbol].c[Math.max(0, idxOf[p.symbol])].close, 0);
    if (tsMs < splitMs) { peakTrain = Math.max(peakTrain, eq); maxDDTrain = Math.max(maxDDTrain, (peakTrain - eq) / peakTrain); }
    else { if (peakTest === null) peakTest = eq; peakTest = Math.max(peakTest, eq); maxDDTest = Math.max(maxDDTest, (peakTest - eq) / peakTest); }
    peak = Math.max(peak, eq); maxDD = Math.max(maxDD, (peak - eq) / peak);
  }
  // cerrar lo que quede abierto al último precio
  for (let k = open.length - 1; k >= 0; k--) {
    const pos = open[k], S = series[pos.symbol], i = idxOf[pos.symbol];
    close(k, S, pos.symbol, { reason: 'FIN_DATOS', price: S.c[i].close }, i);
  }
  const stats = (list, dd) => {
    const wins = list.filter((t) => t.pnl > 0);
    const gp = wins.reduce((a, t) => a + t.pnl, 0);
    const gl = -list.filter((t) => t.pnl <= 0).reduce((a, t) => a + t.pnl, 0);
    return {
      trades: list.length,
      net: round(gp - gl),
      pf: gl > 0 ? round(gp / gl) : (gp > 0 ? 99 : 0),
      winRate: list.length ? round((wins.length / list.length) * 100, 1) : 0,
      avgWin: wins.length ? round(gp / wins.length) : 0,
      avgLoss: list.length - wins.length ? round(-gl / (list.length - wins.length)) : 0,
      avgR: list.length ? round(list.reduce((a, t) => a + t.r, 0) / list.length) : 0,
      maxDD: round(dd * 100, 1)
    };
  };
  const train = trades.filter((t) => t.closeMs < splitMs), test = trades.filter((t) => t.closeMs >= splitMs);
  const midMs = splitMs + (Date.parse(timeline[timeline.length - 1]) - splitMs) / 2;
  const half = (list) => round(list.reduce((a, t) => a + t.pnl, 0));
  return {
    all: stats(trades, maxDD), train: stats(train, maxDDTrain), test: stats(test, maxDDTest),
    testHalves: [half(test.filter((t) => t.closeMs < midMs)), half(test.filter((t) => t.closeMs >= midMs))], trades
  };
}

const round = (x, d = 2) => Number(Number(x).toFixed(d));

// ---------- búsqueda ----------
const SPACE = {
  breakoutBars: [2, 3, 4],
  minSignalScore: [0.55, 0.8, 1.0, 1.25, 1.5, 2.0],
  stopAtrMult: [1.0, 1.5, 2.0, 2.5, 3.0],
  stopLossPct: [2.0, 3.5, 5.0],
  takeProfitR: [1.5, 2.0, 2.5, 3.0, 4.0],
  trailAtrMult: [0, 1.0, 1.5, 2.0, 2.5, 3.0],
  maxBarsHold: [4, 7, 10, 14, 21],
  riskPerTradePct: [0.5, 1.0, 1.5],
  maxConcurrent: [3, 5, 8],
  maxPositionCashPct: [0.25, 0.4, 0.6],
  maxDailyLossPct: [0, 1.0, 2.0, 3.0],
  cooldownHours: [0, 12, 24, 48],
  trendFilter: [true, false],
  skipFirstBar: [false, true],
  skipLastBar: [false, true],
  minAtrPct: [0, 0.3, 0.5],
  flatAtClose: [false, true]
};
const NEW_RULES = { skipFirstBar: 'No comprar con la ruptura de la primera vela del día', skipLastBar: 'No comprar en la última media hora', minAtrPct: 'Exigir un mínimo de movimiento (ATR % del precio)', flatAtClose: 'Vender todo al cierre (no dormir con acciones)' };
const LABELS = {
  breakoutBars: 'Velas de ruptura', minSignalScore: 'Puntuación mínima', stopAtrMult: 'Stop (× ATR)', stopLossPct: 'Stop máximo %',
  takeProfitR: 'Objetivo (R)', trailAtrMult: 'Seguimiento (× ATR, 0 = sin)', maxBarsHold: 'Máx. velas en cartera', riskPerTradePct: 'Riesgo por operación %',
  maxConcurrent: 'Posiciones a la vez', maxPositionCashPct: 'Máx. caja por posición', maxDailyLossPct: 'Freno diario % (0 = sin)', cooldownHours: 'Pausa tras stop (h)',
  trendFilter: 'Filtro de tendencia y SPY', ...NEW_RULES
};

// Nota para elegir: ganar más, pero castigando las caídas fuertes y exigiendo un mínimo de operaciones.
function fitness(m) {
  if (m.trades < 25) return -1e9 + m.trades;
  return m.net - 0.5 * (m.maxDD / 100) * INITIAL_CAPITAL;
}

const RULES_PATH = path.join(ROOT, 'worker', 'reglas-estudio.json');
function readRulesFile() { try { return JSON.parse(fs.readFileSync(RULES_PATH, 'utf8')); } catch { return null; } }

// Reglas con las que trabaja el bot: perfil < state.riskConfig < worker/reglas-estudio.json (igual que worker/run.js).
function currentConfig() {
  let saved = {};
  try { saved = JSON.parse(fs.readFileSync(path.join(ROOT, 'state.json'), 'utf8')).riskConfig || {}; } catch {}
  const file = readRulesFile();
  if (file && file.activo !== false && file.reglas) saved = { ...saved, ...file.reglas };
  const profile = RISK_PROFILES[saved.profile] ? saved.profile : 'moderado';
  const base = { ...RISK_PROFILES[profile], minAtrPct: 0 };
  for (const k of Object.keys(base)) if (saved[k] !== undefined && saved[k] !== null && saved[k] !== '') base[k] = saved[k];
  return { ...base, profile, skipFirstBar: false, skipLastBar: false, flatAtClose: false };
}

function rng(seed) { let x = seed >>> 0 || 1; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296); }

function main_search(series, base, timeline, splitMs) {
  const cache = new Map();
  const key = (P) => Object.keys(SPACE).map((k) => P[k]).join('|');
  const run = (P) => { const k = key(P); if (!cache.has(k)) { const r = simulate(series, P, timeline, splitMs); delete r.trades; cache.set(k, { P, ...r }); } return cache.get(k); };
  const baseline = run(base);

  // a) Sensibilidad: cambiar una sola regla cada vez respecto a la configuración actual
  const sensitivity = [];
  for (const [k, vals] of Object.entries(SPACE)) for (const v of vals) {
    if (v === base[k]) continue;
    const r = run({ ...base, [k]: v });
    sensitivity.push({ param: k, from: base[k], to: v, ...r });
  }
  // b) Búsqueda aleatoria (la semilla cambia cada noche para explorar zonas nuevas)
  const daySeed = Math.floor(Date.now() / DAY_MS);
  const rand = rng(daySeed);
  for (let t = 0; t < RANDOM_TRIALS; t++) {
    const P = { ...base };
    for (const [k, vals] of Object.entries(SPACE)) if (rand() < 0.5) P[k] = vals[Math.floor(rand() * vals.length)];
    run(P);
  }
  // c) Afinado local de las 5 mejores (solo con el tramo de entrenamiento)
  let tops = [...cache.values()].sort((a, b) => fitness(b.train) - fitness(a.train)).slice(0, 5);
  for (const start of tops) {
    let cur = start;
    for (let pass = 0; pass < 2; pass++) {
      let improved = false;
      for (const [k, vals] of Object.entries(SPACE)) for (const v of vals) {
        if (v === cur.P[k]) continue;
        const r = run({ ...cur.P, [k]: v });
        if (fitness(r.train) > fitness(cur.train)) { cur = r; improved = true; }
      }
      if (!improved) break;
    }
  }
  const all = [...cache.values()];
  const ranked = all.sort((a, b) => fitness(b.train) - fitness(a.train));
  return { baseline, sensitivity, ranked, tried: cache.size };
}

// ---------- operaciones reales ----------
function realTrades() {
  const p = path.join(ROOT, 'worker', 'data', 'diario_operaciones.jsonl');
  if (!fs.existsSync(p)) return null;
  const lines = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const ventas = lines.filter((l) => l.tipo === 'VENTA');
  const compras = lines.filter((l) => l.tipo === 'COMPRA');
  const skips = lines.filter((l) => l.tipo === 'SEÑAL_DESCARTADA');
  const since = Date.now() - 36 * 3600000;
  const recent = (l) => Date.parse(l.ts) >= since;
  const skipBy = {};
  for (const s of skips.filter(recent)) { const k = String(s.porQue || '').split(':')[0]; skipBy[k] = (skipBy[k] || 0) + 1; }
  const sum = (arr) => round(arr.reduce((a, t) => a + Number(t.pnl || 0), 0));
  return {
    total: { ventas: ventas.length, pnl: sum(ventas), ganadoras: ventas.filter((v) => v.pnl > 0).length },
    ultimas: { compras: compras.filter(recent), ventas: ventas.filter(recent), pnl: sum(ventas.filter(recent)), skipBy }
  };
}

// ---------- informe ----------
const eur = (x) => `${x >= 0 ? '+' : ''}${Number(x).toFixed(2).replace('.', ',')} €`;
const fmtVal = (k, v) => typeof v === 'boolean' ? (v ? 'sí' : 'no') : k === 'maxPositionCashPct' ? `${Math.round(v * 100)}%` : String(v).replace('.', ',');
const line = (name, m) => `| ${name} | ${m.trades} | ${eur(m.net)} | ${String(m.pf).replace('.', ',')} | ${String(m.winRate).replace('.', ',')}% | ${String(m.maxDD).replace('.', ',')}% | ${String(m.avgR).replace('.', ',')} |`;
const HEAD = '| | Operaciones | Resultado | Factor beneficio | Aciertos | Caída máx. | R medio |\n|---|---|---|---|---|---|---|';

function report({ raw, series, base, res, splitMs, check, real, synthetic: synth, extra }) {
  const today = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(0, 16);
  const days = new Set(series.SPY ? series.SPY.nyDay : []);
  const first = series.SPY?.nyDay[0], last = series.SPY?.nyDay.at(-1);
  const splitDay = new Date(splitMs).toISOString().slice(0, 10);
  const B = res.baseline;

  // Recomendación: mejor en entrenamiento que además mejora en validación (que no se usó para elegir)
  const robust = res.ranked.filter((r) => r.train.trades >= 25 && r.test.trades >= 8 && r.train.net > B.train.net && r.test.net > B.test.net
    && r.test.maxDD <= Math.max(B.test.maxDD * 1.25, B.test.maxDD + 1) && r.test.pf >= 1
    && r.testHalves[0] > B.testHalves[0] && r.testHalves[1] > B.testHalves[1]);
  const best = robust[0] || null;
  const diff = best ? Object.keys(SPACE).filter((k) => best.P[k] !== base[k]) : [];

  // Sensibilidad: las reglas sueltas que mejoran en los dos tramos
  const singles = res.sensitivity
    .filter((s) => s.train.net > B.train.net && s.test.net > B.test.net && s.test.trades >= 8)
    .sort((a, b) => (b.test.net + b.train.net) - (a.test.net + a.train.net));
  const seenParam = new Set();
  const topSingles = singles.filter((s) => (seenParam.has(s.param) ? false : seenParam.add(s.param))).slice(0, 6);
  const worst = res.sensitivity.filter((s) => s.test.net < B.test.net && s.train.net < B.train.net)
    .sort((a, b) => (a.test.net + a.train.net) - (b.test.net + b.train.net));
  const seenW = new Set();
  const topWorst = worst.filter((s) => (seenW.has(s.param) ? false : seenW.add(s.param))).slice(0, 4);

  const exits = {};
  for (const t of extra.baselineTrades) { exits[t.reason] = exits[t.reason] || { n: 0, pnl: 0 }; exits[t.reason].n++; exits[t.reason].pnl += t.pnl; }
  const gaps = extra.baselineTrades.filter((t) => t.gap);

  const md = [];
  md.push(`# Estudio nocturno de reglas · ${today} (hora de España)`);
  if (synth) md.push('\n> **DATOS SINTÉTICOS: solo prueba de funcionamiento, los resultados no valen para decidir.**');
  md.push(`\nHistórico simulado: velas de 1 hora de ${Object.keys(series).length} valores entre ${first} y ${last} (${days.size} sesiones), capital inicial ${INITIAL_CAPITAL} €, deslizamiento ${String(SLIPPAGE_PCT).replace('.', ',')}% por lado. Las variantes se eligen con el tramo **hasta ${splitDay}** (entrenamiento) y se comprueban con el tramo **desde ${splitDay}** (validación, lo más reciente, que el buscador no ve). Se han probado **${res.tried}** combinaciones de reglas.`);

  md.push('\n## Resumen');
  if (best) {
    md.push(`- **Hay una combinación que mejora en los dos tramos.** En validación pasa de ${eur(B.test.net)} a ${eur(best.test.net)} y la caída máxima de ${B.test.maxDD}% a ${best.test.maxDD}%.`);
    md.push(`- Cambios que propone: ${diff.map((k) => `${LABELS[k]} ${fmtVal(k, base[k])} → **${fmtVal(k, best.P[k])}**`).join(' · ')}.`);
  } else {
    md.push('- **Ninguna combinación mejora a la actual en los dos tramos a la vez**, así que hoy no se recomienda cambiar nada en bloque.');
  }
  if (best) md.push(`- Por mitades de la validación: ${eur(B.testHalves[0])} → ${eur(best.testHalves[0])} y ${eur(B.testHalves[1])} → ${eur(best.testHalves[1])}.`);
  md.push(`- Configuración actual (perfil ${base.profile}) en todo el histórico: ${eur(B.all.net)} en ${B.all.trades} operaciones, ${B.all.winRate}% de aciertos, caída máxima ${B.all.maxDD}%.`);
  if (topSingles.length) md.push(`- Cambio suelto más claro: ${LABELS[topSingles[0].param]} ${fmtVal(topSingles[0].param, topSingles[0].from)} → **${fmtVal(topSingles[0].param, topSingles[0].to)}** (validación ${eur(B.test.net)} → ${eur(topSingles[0].test.net)}).`);

  md.push('\n## Configuración actual frente a la mejor encontrada');
  md.push(HEAD);
  md.push(line('Actual · entrenamiento', B.train));
  md.push(line('Actual · validación', B.test));
  if (best) { md.push(line('Propuesta · entrenamiento', best.train)); md.push(line('Propuesta · validación', best.test)); }
  md.push('\nFactor beneficio = lo ganado entre lo perdido (más de 1 es ganar). R = resultado medido en lo que se arriesgaba hasta el stop.');

  if (best) {
    md.push('\n### Reglas de la propuesta');
    md.push('| Regla | Actual | Propuesta |\n|---|---|---|');
    for (const k of Object.keys(SPACE)) md.push(`| ${LABELS[k]} | ${fmtVal(k, base[k])} | ${diff.includes(k) ? '**' + fmtVal(k, best.P[k]) + '**' : fmtVal(k, best.P[k])} |`);
  }

  md.push('\n## Cambios de una sola regla que mejoran en los dos tramos');
  if (topSingles.length) {
    md.push('| Cambio | Validación: resultado | Validación: caída máx. | Entrenamiento: resultado |\n|---|---|---|---|');
    for (const s of topSingles) md.push(`| ${LABELS[s.param]}: ${fmtVal(s.param, s.from)} → ${fmtVal(s.param, s.to)} | ${eur(B.test.net)} → ${eur(s.test.net)} | ${B.test.maxDD}% → ${s.test.maxDD}% | ${eur(B.train.net)} → ${eur(s.train.net)} |`);
  } else md.push('Ninguno.');
  if (topWorst.length) {
    md.push('\n**Cambios que empeoran en los dos tramos (mejor no tocarlos así):** ' + topWorst.map((s) => `${LABELS[s.param]} → ${fmtVal(s.param, s.to)} (${eur(s.all.net - B.all.net)})`).join(' · ') + '.');
  }

  md.push('\n## Reglas nuevas probadas (aún no están en el bot)');
  md.push('| Regla | Validación | Entrenamiento | ¿Ayuda? |\n|---|---|---|---|');
  for (const [k, label] of Object.entries(NEW_RULES)) {
    const opts = res.sensitivity.filter((s) => s.param === k);
    for (const s of opts) {
      const helps = s.train.net > B.train.net && s.test.net > B.test.net ? 'sí, en los dos tramos' : s.test.net > B.test.net ? 'solo en lo reciente' : s.train.net > B.train.net ? 'solo en lo antiguo' : 'no';
      md.push(`| ${label}${k === 'minAtrPct' ? ' ≥ ' + String(s.to).replace('.', ',') + '%' : ''} | ${eur(s.test.net - B.test.net)} | ${eur(s.train.net - B.train.net)} | ${helps} |`);
    }
  }

  md.push('\n## Por dónde se pierde con la configuración actual (simulación, todo el histórico)');
  md.push('| Motivo de venta | Operaciones | Resultado |\n|---|---|---|');
  for (const [k, v] of Object.entries(exits).sort((a, b) => a[1].pnl - b[1].pnl)) md.push(`| ${k} | ${v.n} | ${eur(v.pnl)} |`);
  if (gaps.length) md.push(`\nVentas por hueco (la acción abrió por debajo del stop): ${gaps.length}, con ${eur(gaps.reduce((a, t) => a + t.pnl, 0))}.`);
  const bySym = {};
  for (const t of extra.baselineTrades) { bySym[t.symbol] = bySym[t.symbol] || { n: 0, pnl: 0 }; bySym[t.symbol].n++; bySym[t.symbol].pnl += t.pnl; }
  const symSorted = Object.entries(bySym).sort((a, b) => a[1].pnl - b[1].pnl);
  if (symSorted.length) md.push(`\nEmpresas que más restan: ${symSorted.slice(0, 4).map(([s, v]) => `${s} ${eur(v.pnl)} (${v.n})`).join(' · ')}. Las que más suman: ${symSorted.slice(-4).reverse().map(([s, v]) => `${s} ${eur(v.pnl)} (${v.n})`).join(' · ')}.`);

  md.push('\n## Operaciones reales del bot');
  if (real) {
    const u = real.ultimas;
    md.push(`- Últimas 36 h: ${u.compras.length} compra(s) y ${u.ventas.length} venta(s), resultado ${eur(u.pnl)}.`);
    for (const v of u.ventas) md.push(`  - ${v.symbol}: ${eur(v.pnl)} · ${v.exitReason || v.porQue} · ${Number(v.horasEnCartera || 0).toFixed(1)} h${v.diagnostico ? ' · ' + v.diagnostico : ''}`);
    for (const c of u.compras) md.push(`  - Compra ${c.symbol} a ${c.precioEntrada} € · ${c.porQue || ''}`);
    const sk = Object.entries(u.skipBy);
    if (sk.length) md.push(`- Compras frenadas por los filtros: ${sk.map(([k, n]) => `${k} ${n}`).join(' · ')}.`);
    md.push(`- Desde el inicio del diario: ${real.total.ventas} venta(s), ${real.total.ganadoras} ganadora(s), resultado ${eur(real.total.pnl)}.`);
  } else md.push('Aún no hay diario de operaciones.');

  md.push('\n## Límites del estudio');
  md.push(`- No se puede reconstruir el sesgo de noticias, insiders ni el calendario de resultados del pasado: la simulación usa sesgo 0. El bot real puede comprar algo menos o algo más.`);
  md.push('- Se compra y se vende a la apertura de la vela siguiente a la señal (el bot real lo hace en los 15 minutos siguientes) y los stops se comprueban con el máximo y el mínimo de cada vela.');
  md.push('- Con cientos de combinaciones alguna sale bien por suerte; por eso solo cuenta lo que mejora también en validación, y conviene ver la misma propuesta varias noches seguidas antes de aplicarla.');
  md.push(`- Comprobación del motor: ${check.checked - check.bad} de ${check.checked} señales de ruptura coinciden con las del bot.`);

  const json = {
    generadoEn: new Date().toISOString(), sintetico: !!synth, periodo: { desde: first, hasta: last, corte: splitDay }, combinaciones: res.tried,
    actual: { reglas: base, ...strip(B) }, propuesta: best ? { reglas: best.P, cambios: diff, ...strip(best) } : null,
    cambiosSueltos: topSingles.map((s) => ({ regla: s.param, de: s.from, a: s.to, ...strip(s) })),
    top10: res.ranked.slice(0, 10).map((r) => ({ reglas: r.P, ...strip(r) })),
    comprobacionMotor: check, datosDescargados: raw.downloadedAt
  };
  return { md: md.join('\n') + '\n', json };
}
const strip = (r) => ({ todo: r.all, entrenamiento: r.train, validacion: r.test });

// ---------- principal ----------
// ---------- ajuste automático con los últimos 6 meses ----------
// Solo reglas que el bot ya sabe aplicar, y con límites de riesgo que el ajuste no puede saltarse.
const AUTO_KEYS = ['breakoutBars', 'minSignalScore', 'stopAtrMult', 'stopLossPct', 'takeProfitR', 'trailAtrMult', 'maxBarsHold',
  'riskPerTradePct', 'maxConcurrent', 'maxPositionCashPct', 'maxDailyLossPct', 'cooldownHours', 'minAtrPct'];
const AUTO_SPACE = {
  ...Object.fromEntries(AUTO_KEYS.map((k) => [k, SPACE[k]])),
  riskPerTradePct: [0.25, 0.5, 0.75, 1.0], // nunca más del 1% por operación
  maxConcurrent: [2, 3, 4, 5],
  maxDailyLossPct: [0.75, 1.0, 1.5, 2.0], // el freno diario nunca se quita
  minAtrPct: [0, 0.2, 0.3, 0.4, 0.5, 0.6]
};
const AUTO = {
  months: Number(process.env.AJUSTE_MESES || 6),
  maxChanges: 3, // como mucho 3 reglas cambiadas por noche: el bot se mueve poco a poco
  minGainEur: scaleEur(5), // mejora mínima en el tramo de comprobación: 5 € por cada 1000 € de capital
  maxLongLossEur: scaleEur(30), // lo máximo que puede empeorar en los casi 3 años
  minCheckTrades: 10,
  rollbackLossPct: 3, // si en real se pierde más del 3% del capital desde el último cambio, se vuelve atrás
  rollbackMinTrades: 4
};

function trimSeries(series, fromMs) {
  const out = {};
  for (const [s, S] of Object.entries(series)) {
    let i0 = 0;
    while (i0 < S.c.length && S.ms[i0] < fromMs) i0++;
    i0 = Math.max(0, i0 - 45); // velas previas para que EMA21 y ATR estén calientes
    const cut = (a) => (Array.isArray(a) ? a.slice(i0) : a.subarray(i0));
    out[s] = {
      c: S.c.slice(i0), ms: cut(S.ms), nyDay: S.nyDay.slice(i0), etMin: cut(S.etMin), firstOfDay: cut(S.firstOfDay), lastOfDay: cut(S.lastOfDay),
      ema: cut(S.ema), atr: cut(S.atr), enough: cut(S.enough), brk: Object.fromEntries(Object.entries(S.brk).map(([k, v]) => [k, { dir: cut(v.dir), score: cut(v.score) }]))
    };
  }
  return out;
}

function realSince(iso) {
  const p = path.join(ROOT, 'worker', 'data', 'diario_operaciones.jsonl');
  if (!iso || !fs.existsSync(p)) return { trades: 0, pnl: 0 };
  const since = Date.parse(iso);
  const v = fs.readFileSync(p, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } })
    .filter((l) => l && l.tipo === 'VENTA' && Date.parse(l.openedAt || l.ts) >= since);
  return { trades: v.length, pnl: round(v.reduce((a, t) => a + Number(t.pnl || 0), 0)) };
}

function autoTune(fullSeries, fullTimeline, base, fijas = []) {
  const tunable = AUTO_KEYS.filter((k) => !fijas.includes(k)); // las reglas fijadas a mano no se tocan
  const lastMs = Date.parse(fullTimeline.at(-1));
  const fromMs = lastMs - AUTO.months * 30.44 * DAY_MS;
  const series = trimSeries(fullSeries, fromMs);
  // La línea de tiempo empieza en la primera vela recortada: si empezase después (p. ej. con un festivo en las
  // 45 velas de calentamiento), el simulador no encontraría esa vela y no avanzaría nunca (0 operaciones).
  const startMs = Math.min(...Object.values(series).filter((S) => S.ms.length).map((S) => S.ms[0]));
  const timeline = fullTimeline.filter((t) => Date.parse(t) >= startMs);
  const splitMs = fromMs + (lastMs - fromMs) * (2 / 3); // 4 meses para elegir, los 2 últimos para comprobar
  const cache = new Map();
  const key = (P) => AUTO_KEYS.map((k) => P[k]).join('|');
  const run = (P) => { const k = key(P); if (!cache.has(k)) { const r = simulate(series, P, timeline, splitMs); delete r.trades; cache.set(k, { P, ...r }); } return cache.get(k); };
  const B = run(base);
  const changes = (P) => AUTO_KEYS.filter((k) => P[k] !== base[k]);
  const singles = [];
  for (const k of tunable) for (const v of AUTO_SPACE[k]) if (v !== base[k]) singles.push([k, v]);
  for (const [k, v] of singles) run({ ...base, [k]: v });
  for (let a = 0; a < singles.length; a++) for (let b = a + 1; b < singles.length; b++) {
    if (singles[a][0] === singles[b][0]) continue;
    run({ ...base, [singles[a][0]]: singles[a][1], [singles[b][0]]: singles[b][1] });
  }
  const rand = rng(Math.floor(Date.now() / DAY_MS) * 7 + 3);
  for (let t = 0; t < 1500; t++) {
    const P = { ...base };
    const picked = new Set();
    while (picked.size < 3) picked.add(tunable[Math.floor(rand() * tunable.length)]);
    for (const k of picked) P[k] = AUTO_SPACE[k][Math.floor(rand() * AUTO_SPACE[k].length)];
    run(P);
  }
  const fitTrain = (m) => (m.trades < 15 ? -1e9 + m.trades : m.net - 0.5 * (m.maxDD / 100) * INITIAL_CAPITAL);
  const ranked = [...cache.values()].filter((r) => changes(r.P).length > 0 && changes(r.P).length <= AUTO.maxChanges)
    .sort((a, b) => fitTrain(b.train) - fitTrain(a.train));
  const fullSplit = Date.parse(fullTimeline[Math.floor(fullTimeline.length * 0.75)]);
  const baseLong = simulate(fullSeries, base, fullTimeline, fullSplit).all;
  if (B.all.trades === 0) throw new Error('El ajuste de 6 meses no ha simulado ninguna operación: revisar datos o recorte');
  let chosen = null, longCheck = null;
  const rejected = { comprobacion: 0, historico: 0 };
  for (const r of ranked.slice(0, 40)) {
    if (!(r.train.net > B.train.net)) break;
    const okCheck = r.test.trades >= AUTO.minCheckTrades && r.test.net >= B.test.net + AUTO.minGainEur && r.test.pf >= 1
      && r.test.maxDD <= B.test.maxDD * 1.1 + 0.5;
    if (!okCheck) { rejected.comprobacion++; continue; }
    const long = simulate(fullSeries, r.P, fullTimeline, fullSplit).all; // que no sea un desastre en los 3 años
    if (long.net < baseLong.net - AUTO.maxLongLossEur || long.maxDD > baseLong.maxDD * 1.15 + 1) { rejected.historico++; continue; }
    chosen = r; longCheck = long; break;
  }
  return {
    desde: new Date(fromMs).toISOString().slice(0, 10), corte: new Date(splitMs).toISOString().slice(0, 10), hasta: new Date(lastMs).toISOString().slice(0, 10),
    probadas: cache.size, base: B, baseLong, chosen, longCheck, cambios: chosen ? changes(chosen.P) : [], rejected
  };
}

function autoReport(t, applied, rollback, fijas = []) {
  const md = ['## Ajuste automático de hoy (últimos 6 meses)'];
  md.push(`Se eligen reglas con lo ocurrido entre ${t.desde} y ${t.corte} y se comprueban con ${t.corte} a ${t.hasta}, que el buscador no ve. Se han probado ${t.probadas} combinaciones con como mucho ${AUTO.maxChanges} cambios cada una.`);
  if (rollback) md.push(`\n**Marcha atrás:** ${rollback}`);
  if (applied && t.chosen) {
    md.push(`\n**Aplicado en el bot:** ${t.cambios.map((k) => `${LABELS[k]} ${fmtVal(k, t.base.P[k])} → **${fmtVal(k, t.chosen.P[k])}**`).join(' · ')}.`);
  } else if (t.chosen) {
    md.push(`\n**Cambio que se aplicaría:** ${t.cambios.map((k) => `${LABELS[k]} ${fmtVal(k, t.base.P[k])} → **${fmtVal(k, t.chosen.P[k])}**`).join(' · ')}. (No aplicado en esta ejecución.)`);
  } else if (!rollback) {
    md.push(`\n**Hoy no se cambia nada:** ninguna combinación mejora lo bastante en los 2 últimos meses sin empeorar en los 3 años (descartadas por la comprobación: ${t.rejected.comprobacion}, por el histórico largo: ${t.rejected.historico}).`);
  }
  md.push('\n' + HEAD);
  md.push(line('Actual · 4 meses para elegir', t.base.train));
  md.push(line('Actual · 2 últimos meses', t.base.test));
  if (t.chosen) { md.push(line('Nueva · 4 meses para elegir', t.chosen.train)); md.push(line('Nueva · 2 últimos meses', t.chosen.test)); }
  if (t.chosen) md.push(`\nEn los casi 3 años de histórico: actual ${eur(t.baseLong.net)} (caída máx. ${t.baseLong.maxDD}%), nueva ${eur(t.longCheck.net)} (caída máx. ${t.longCheck.maxDD}%).`);
  md.push(`\nFrenos del ajuste: máximo ${AUTO.maxChanges} reglas por noche, mejora mínima de ${AUTO.minGainEur} € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de ${AUTO.maxLongLossEur} € en los 3 años, ${fijas.length ? `reglas fijadas a mano que no se tocan (${fijas.map((k) => LABELS[k] || k).join(', ')})` : 'riesgo por operación como mucho 1%'}, freno diario siempre puesto y marcha atrás automática si en real se pierde más del ${AUTO.rollbackLossPct}% desde el último cambio.`);
  return md.join('\n');
}

function applyRules(t, file, extraNote) {
  const prev = file?.reglas || {};
  const reglas = { ...prev };
  for (const k of AUTO_KEYS) reglas[k] = t.chosen.P[k];
  const entry = { fecha: new Date().toISOString(), cambios: Object.fromEntries(t.cambios.map((k) => [k, [t.base.P[k], t.chosen.P[k]]])), ultimos2Meses: [t.base.test.net, t.chosen.test.net] };
  const out = {
    activo: true, ajusteAutomatico: file?.ajusteAutomatico !== false, aplicadoEn: new Date().toISOString(),
    origen: `ajuste automático del ${new Date().toISOString().slice(0, 10)} (últimos ${AUTO.months} meses)${extraNote ? ' · ' + extraNote : ''}`,
    nota: 'Para volver a las reglas del perfil, poner "activo": false. Para que el estudio deje de cambiarlas solo, poner "ajusteAutomatico": false.',
    ...(file?.fijas ? { fijas: file.fijas } : {}), reglas, anteriores: prev, historial: [entry, ...(file?.historial || [])].slice(0, 30)
  };
  fs.writeFileSync(RULES_PATH, JSON.stringify(out, null, 2) + '\n');
}

async function main() {
  const t0 = Date.now();
  const synth = args.includes('--synthetic');
  let raw;
  if (synth) raw = synthetic();
  else if (args.includes('--download') || !fs.existsSync(DATA_PATH)) raw = await download();
  else raw = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

  const series = prepare(raw);
  if (!series.SPY) throw new Error('Faltan las velas de SPY');
  const check = selfCheck(series);
  console.log(`Comprobación de la ruptura: ${check.checked - check.bad}/${check.checked} coinciden`);
  if (check.bad > check.checked * 0.01) throw new Error('La ruptura precalculada no coincide con la del worker');

  const timeline = [...new Set(Object.values(series).flatMap((S) => S.c.map((c) => c.ts)))].sort();
  const splitMs = Date.parse(timeline[Math.floor(timeline.length * 0.75)]);
  const base = currentConfig();
  const res = main_search(series, base, timeline, splitMs);
  const baselineTrades = simulate(series, base, timeline, splitMs).trades;
  const { md: mdFull, json } = report({ raw, series, base, res, splitMs, check, real: realTrades(), synthetic: synth, extra: { baselineTrades } });

  // Ajuste automático: marcha atrás si el último cambio va mal en real; si no, buscar una mejora pequeña y segura.
  const file = readRulesFile();
  const fijas = Array.isArray(file?.fijas) ? file.fijas : [];
  const autoOn = args.includes('--aplicar') && (!synth || process.env.ESTUDIO_TEST_APLICAR === '1') && (!file || file.ajusteAutomatico !== false);
  let rollback = null, applied = false;
  const real = realSince(file?.aplicadoEn);
  if (autoOn && file?.anteriores && Object.keys(file.anteriores).length && real.trades >= AUTO.rollbackMinTrades
    && real.pnl <= -INITIAL_CAPITAL * (AUTO.rollbackLossPct / 100)) {
    rollback = `desde el último cambio (${file.aplicadoEn.slice(0, 10)}) el bot real lleva ${real.trades} operaciones con ${eur(real.pnl)}, así que se vuelve a las reglas anteriores.`;
    fs.writeFileSync(RULES_PATH, JSON.stringify({ ...file, reglas: { ...file.anteriores, ...Object.fromEntries(fijas.map((k) => [k, file.reglas[k]])) }, anteriores: {}, aplicadoEn: new Date().toISOString(), origen: 'marcha atrás automática', historial: [{ fecha: new Date().toISOString(), marchaAtras: true, real }, ...(file.historial || [])].slice(0, 30) }, null, 2) + '\n');
  }
  const tune = autoTune(series, timeline, rollback ? currentConfig() : base, fijas);
  if (autoOn && !rollback && tune.chosen) { applyRules(tune, file); applied = true; }
  const md = mdFull.replace('\n## Resumen', '\n' + autoReport(tune, applied, rollback, fijas) + '\n\n## Estudio de casi 3 años (solo informativo)\n\n### Resumen');
  json.ajusteAutomatico = { aplicado: applied, marchaAtras: rollback, desde: tune.desde, corte: tune.corte, cambios: tune.cambios.map((k) => ({ regla: k, de: tune.base.P[k], a: tune.chosen.P[k] })), actual: strip(tune.base), nueva: tune.chosen ? strip(tune.chosen) : null, realDesdeUltimoCambio: real };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const day = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(0, 10);
  fs.writeFileSync(path.join(OUT_DIR, 'ultimo.md'), md);
  fs.writeFileSync(path.join(OUT_DIR, 'ultimo.json'), JSON.stringify(json, null, 2));
  if (!synth) fs.writeFileSync(path.join(OUT_DIR, `${day}.md`), md);
  console.log(md);
  console.log(`Hecho en ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

main().catch((err) => { console.error('[ESTUDIO_ERR]', err); process.exit(1); });
