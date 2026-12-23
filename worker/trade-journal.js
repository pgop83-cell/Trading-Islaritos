// Diario de operaciones: guarda por qué se compra, por qué se vende, cuánto tiempo se mantiene cada posición
// y qué pasó mientras estuvo abierta, para poder ajustar la estrategia con datos reales.
//
// Ficheros (en worker/data/, se suben a main con el resto del estado):
//   diario_operaciones.jsonl  Una línea JSON por evento: COMPRA, VENTA y SEÑAL_DESCARTADA (compra que los filtros frenaron).
//   diario_operaciones.csv    Una fila por operación cerrada, lista para abrir en Excel (separador ; y coma decimal).
//   resumen_operaciones.md    Resumen que se rehace en cada venta: aciertos, R medio y desglose por motivo, empresa, hora...
import fs from 'node:fs';
import path from 'node:path';

export const JOURNAL_PATHS = {
  jsonl: path.resolve('worker/data/diario_operaciones.jsonl'),
  csv: path.resolve('worker/data/diario_operaciones.csv'),
  summary: path.resolve('worker/data/resumen_operaciones.md')
};

const round = (v, d = 2) => (Number.isFinite(Number(v)) ? Number(Number(v).toFixed(d)) : null);
const pct = (a, b) => (Number(b) ? round(((Number(a) - Number(b)) / Number(b)) * 100, 2) : null);

export function spainTime(ts) {
  if (!ts) return '';
  // Formato AAAA-MM-DD HH:MM, que Excel reconoce como fecha.
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  }).format(new Date(ts));
}

function appendLine(paths, event) {
  fs.mkdirSync(path.dirname(paths.jsonl), { recursive: true });
  fs.appendFileSync(paths.jsonl, JSON.stringify(event) + '\n', 'utf8');
}

export function readJournal(paths = JOURNAL_PATHS) {
  if (!fs.existsSync(paths.jsonl)) return [];
  return fs.readFileSync(paths.jsonl, 'utf8').split('\n').filter(Boolean).map((l) => {
    try { return JSON.parse(l); } catch { return null; }
  }).filter(Boolean);
}

// Foto del momento de la compra: se guarda dentro de la posición (entryContext) y en el diario.
export function buildEntryContext({ cand, ctx, spy, clock, cfg, equity, cashBefore, openPositions, candidates, rank, stopDist, dataSource }) {
  const price = Number(cand.lastPrice);
  return {
    horaMercadoET: clock.label,
    minutosDesdeApertura: Math.max(0, 390 - Number(clock.minsToClose || 0)),
    diaSemana: clock.weekday,
    motivoSeñal: cand.reason,
    puntuacion: cand.score,
    puntuacionBase: cand.baseScore,
    umbral: cfg.minSignalScore,
    sesgoContexto: cand.contextBias,
    etiquetaContexto: ctx?.label || null,
    resumenContexto: ctx?.summary ? String(ctx.summary).slice(0, 400) : null,
    velaRupturaTs: cand.closedBarTs,
    velaRupturaCambioPct: cand.closedBarChangePct ?? null,
    cierreVela: cand.closedClose,
    ema21: cand.ema21,
    sobreEma21Pct: pct(cand.closedClose, cand.ema21),
    atr: round(cand.atr, 4),
    atrPct: price ? round((cand.atr / price) * 100, 2) : null,
    spyCierre: spy?.closedClose ?? null,
    spyEma21: spy?.ema21 ?? null,
    spySobreEma21Pct: spy ? pct(spy.closedClose, spy.ema21) : null,
    distanciaStopPct: price ? round((stopDist / price) * 100, 2) : null,
    capitalTotal: equity,
    cajaAntes: cashBefore,
    posicionesAbiertasAntes: openPositions,
    candidatasEnCiclo: candidates,
    puestoEnRanking: rank,
    fuenteDatos: dataSource || null,
    perfil: cfg.profile,
    parametros: {
      breakoutBars: cfg.breakoutBars, minSignalScore: cfg.minSignalScore, riskPerTradePct: cfg.riskPerTradePct,
      stopAtrMult: cfg.stopAtrMult, stopLossPct: cfg.stopLossPct, takeProfitR: cfg.takeProfitR,
      trailAtrMult: cfg.trailAtrMult, maxBarsHold: cfg.maxBarsHold, trendFilter: cfg.trendFilter
    }
  };
}

export function recordOpen(trade, paths = JOURNAL_PATHS) {
  appendLine(paths, {
    tipo: 'COMPRA',
    ts: trade.openedAt,
    horaEspaña: spainTime(trade.openedAt),
    id: trade.id,
    symbol: trade.symbol,
    qty: trade.qty,
    precioEntrada: trade.entryPrice,
    importe: trade.notional,
    stopInicial: trade.initialStopPrice,
    objetivo: trade.takeProfitPrice,
    riesgo: trade.riskAmount,
    porQue: trade.entryContext?.motivoSeñal || trade.reason,
    contexto: trade.entryContext || null
  });
}

// Explicación corta y automática de lo que pasó, pensada para detectar patrones de pérdida.
export function diagnose(t) {
  const notes = [];
  const r = t.rMultiple;
  const mfeR = t.maxFavorR;
  const reason = String(t.exitReason || '');
  if (/hueco/.test(reason)) notes.push('Hueco bajista: abrió por debajo del stop y se vendió a la apertura');
  if (reason.startsWith('STOP_LOSS')) {
    if (mfeR !== null && mfeR < 0.25) notes.push('Nunca fue a favor: la ruptura falló desde el principio (¿entrada tardía o falsa ruptura?)');
    else if (mfeR !== null && mfeR >= 0.5) notes.push(`Llegó a +${mfeR}R antes de caer al stop: un stop a break-even antes habría salvado parte`);
  }
  if (reason === 'BREAK_EVEN') notes.push('Subió 1R y volvió a la entrada: se protegió el capital');
  if (reason.startsWith('TRAILING_STOP')) notes.push('Salida por stop de seguimiento tras ir a favor');
  if (reason === 'REINICIO') notes.push('Vendida para reiniciar la cartera, no por una señal');
  if (reason === 'TAKE_PROFIT') notes.push('Alcanzó el objetivo');
  if (reason.startsWith('MAX_BARS_HOLD')) notes.push(r !== null && r < 0 ? 'Se agotó el tiempo sin despegar y se cerró en pérdida' : 'Se agotó el tiempo máximo de permanencia');
  if (reason === 'SEÑAL_BAJISTA') notes.push(r !== null && r < 0 ? 'Ruptura bajista con la posición en pérdida: se vendió antes de tocar el stop' : 'Ruptura bajista: se vendió para no devolver lo ganado');
  if (t.entryContext) {
    const ec = t.entryContext;
    if (r !== null && r < 0) {
      if (ec.sesgoContexto < 0) notes.push(`Se compró con contexto de noticias negativo (${ec.sesgoContexto})`);
      if (ec.minutosDesdeApertura !== null && ec.minutosDesdeApertura < 60) notes.push('Compra en la primera hora de sesión');
      if (ec.minutosDesdeApertura !== null && ec.minutosDesdeApertura > 330) notes.push('Compra en la última hora de sesión (se arrastra la noche)');
      if (ec.sobreEma21Pct !== null && ec.sobreEma21Pct > 3) notes.push(`Entrada muy estirada: ${ec.sobreEma21Pct}% sobre la EMA21`);
      if (ec.spySobreEma21Pct !== null && ec.spySobreEma21Pct < 0.2) notes.push('El mercado (SPY) apenas estaba sobre su media');
    }
  }
  if (t.overnight) notes.push(`Se mantuvo ${t.overnight} noche(s)`);
  return notes.join(' · ');
}

// Construye el registro completo de una venta a partir de la posición cerrada y de lo que pasó en su vida.
export function buildCloseRecord(closed, { exit, clock, spy, evalAtExit, ctxAtExit }) {
  const entry = Number(closed.entryPrice);
  const exitPrice = Number(closed.exitPrice);
  const initialStop = Number(closed.initialStopPrice ?? closed.stopLossPrice);
  const riskPerShare = entry - initialStop;
  const highest = Number.isFinite(Number(exit?.highest)) ? Number(exit.highest) : null;
  const lowest = Number.isFinite(Number(exit?.lowest)) ? Number(exit.lowest) : null;
  const heldMs = new Date(closed.closedAt).getTime() - new Date(closed.openedAt).getTime();
  const nyDay = (ts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(ts));
  const days = Math.round((new Date(nyDay(closed.closedAt)) - new Date(nyDay(closed.openedAt))) / 86400000);
  const rec = {
    id: closed.id,
    symbol: closed.symbol,
    perfil: closed.riskProfile,
    qty: closed.qty,
    openedAt: closed.openedAt,
    closedAt: closed.closedAt,
    precioEntrada: entry,
    precioSalida: exitPrice,
    importe: closed.notional,
    stopInicial: initialStop,
    stopAlSalir: exit?.stop ?? closed.currentStopPrice ?? null,
    objetivo: closed.takeProfitPrice,
    exitReason: closed.exitReason,
    pnl: closed.pnl,
    pnlPct: closed.pnlPct,
    rMultiple: riskPerShare > 0 ? round((exitPrice - entry) / riskPerShare, 2) : null,
    maxPrecio: highest,
    minPrecio: lowest,
    maxFavorPct: highest !== null ? pct(highest, entry) : null,
    maxContraPct: lowest !== null ? pct(lowest, entry) : null,
    maxFavorR: highest !== null && riskPerShare > 0 ? round((highest - entry) / riskPerShare, 2) : null,
    maxContraR: lowest !== null && riskPerShare > 0 ? round((lowest - entry) / riskPerShare, 2) : null,
    horasEnCartera: round(heldMs / 3600000, 2),
    velasEnCartera: exit?.barsHeld ?? null,
    overnight: Math.max(0, days),
    horaSalidaET: clock?.label || null,
    señalAlSalir: evalAtExit ? { signal: evalAtExit.signal, score: evalAtExit.score, motivo: evalAtExit.reason } : null,
    sesgoContextoAlSalir: ctxAtExit?.bias ?? null,
    spySobreEma21PctAlSalir: spy ? pct(spy.closedClose, spy.ema21) : null,
    entryContext: closed.entryContext || null
  };
  rec.diagnostico = diagnose(rec);
  return rec;
}

const CSV_COLUMNS = [
  ['id', (r) => r.id],
  ['empresa', (r) => r.symbol],
  ['perfil', (r) => r.perfil],
  ['compra (hora España)', (r) => spainTime(r.openedAt)],
  ['venta (hora España)', (r) => spainTime(r.closedAt)],
  ['horas en cartera', (r) => r.horasEnCartera],
  ['velas 1h en cartera', (r) => r.velasEnCartera],
  ['noches', (r) => r.overnight],
  ['acciones', (r) => r.qty],
  ['precio compra', (r) => r.precioEntrada],
  ['precio venta', (r) => r.precioSalida],
  ['importe', (r) => r.importe],
  ['resultado €', (r) => r.pnl],
  ['resultado %', (r) => r.pnlPct],
  ['resultado en R', (r) => r.rMultiple],
  ['motivo venta', (r) => r.exitReason],
  ['por qué se compró', (r) => r.entryContext?.motivoSeñal],
  ['puntuación', (r) => r.entryContext?.puntuacion],
  ['sesgo noticias', (r) => r.entryContext?.sesgoContexto],
  ['contexto noticias', (r) => r.entryContext?.etiquetaContexto],
  ['hora compra ET', (r) => r.entryContext?.horaMercadoET],
  ['min. desde apertura', (r) => r.entryContext?.minutosDesdeApertura],
  ['% sobre EMA21', (r) => r.entryContext?.sobreEma21Pct],
  ['ATR %', (r) => r.entryContext?.atrPct],
  ['SPY % sobre EMA21', (r) => r.entryContext?.spySobreEma21Pct],
  ['distancia stop %', (r) => r.entryContext?.distanciaStopPct],
  ['stop inicial', (r) => r.stopInicial],
  ['stop al salir', (r) => r.stopAlSalir],
  ['objetivo', (r) => r.objetivo],
  ['máx. a favor %', (r) => r.maxFavorPct],
  ['máx. en contra %', (r) => r.maxContraPct],
  ['máx. a favor R', (r) => r.maxFavorR],
  ['máx. en contra R', (r) => r.maxContraR],
  ['señal al vender', (r) => r.señalAlSalir?.motivo],
  ['SPY % sobre EMA21 al vender', (r) => r.spySobreEma21PctAlSalir],
  ['diagnóstico', (r) => r.diagnostico]
];

function csvCell(v) {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
  if (/[;"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function appendCsvRow(paths, rec) {
  fs.mkdirSync(path.dirname(paths.csv), { recursive: true });
  if (!fs.existsSync(paths.csv)) fs.writeFileSync(paths.csv, '﻿' + CSV_COLUMNS.map(([h]) => csvCell(h)).join(';') + '\n', 'utf8');
  fs.appendFileSync(paths.csv, CSV_COLUMNS.map(([, f]) => csvCell(f(rec))).join(';') + '\n', 'utf8');
}

export function recordClose(rec, paths = JOURNAL_PATHS) {
  appendLine(paths, { tipo: 'VENTA', ts: rec.closedAt, horaEspaña: spainTime(rec.closedAt), porQue: rec.exitReason, ...rec });
  appendCsvRow(paths, rec);
  writeSummary(paths);
}

// Compra que había señal pero algún filtro frenó: sirve para ver si los filtros evitan pérdidas o quitan ganancias.
export function recordSkip({ now, symbol, motivo, cand }, paths = JOURNAL_PATHS) {
  appendLine(paths, {
    tipo: 'SEÑAL_DESCARTADA',
    ts: now.toISOString(),
    horaEspaña: spainTime(now),
    symbol,
    porQue: motivo,
    precio: cand?.lastPrice ?? null,
    velaTs: cand?.closedBarTs ?? null,
    señal: cand?.reason ?? null,
    puntuacion: cand?.score ?? null,
    sesgoContexto: cand?.contextBias ?? null,
    sobreEma21Pct: cand ? pct(cand.closedClose, cand.ema21) : null
  });
}

// Primera vez: vuelca al diario las operaciones ya cerradas en user_ledger.json (con la información que tengan).
export function backfillFromLedger(ledgerTrades, paths = JOURNAL_PATHS) {
  if (fs.existsSync(paths.jsonl) || !Array.isArray(ledgerTrades)) return 0;
  fs.mkdirSync(path.dirname(paths.jsonl), { recursive: true });
  fs.writeFileSync(paths.jsonl, '', 'utf8');
  let n = 0;
  for (const t of ledgerTrades) {
    if (!t.closedAt) continue;
    const rec = buildCloseRecord(t, { exit: { stop: t.currentStopPrice } });
    rec.importadoDeHistorial = true;
    rec.entryContext = rec.entryContext || { motivoSeñal: t.reason, puntuacion: t.score, sesgoContexto: t.contextBias };
    appendLine(paths, { tipo: 'COMPRA', ts: t.openedAt, horaEspaña: spainTime(t.openedAt), id: t.id, symbol: t.symbol, qty: t.qty, precioEntrada: t.entryPrice, importe: t.notional, stopInicial: rec.stopInicial, objetivo: t.takeProfitPrice, porQue: t.reason, importadoDeHistorial: true });
    appendLine(paths, { tipo: 'VENTA', ts: rec.closedAt, horaEspaña: spainTime(rec.closedAt), porQue: rec.exitReason, ...rec });
    appendCsvRow(paths, rec);
    n++;
  }
  writeSummary(paths);
  return n;
}

function groupStats(rows, keyFn) {
  const groups = new Map();
  for (const r of rows) {
    const k = keyFn(r) ?? '—';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups.entries()].map(([k, list]) => {
    const pnl = list.reduce((a, r) => a + Number(r.pnl || 0), 0);
    const wins = list.filter((r) => Number(r.pnl) > 0).length;
    const rs = list.map((r) => r.rMultiple).filter((v) => v !== null && v !== undefined);
    return {
      k, n: list.length, wins, pnl: round(pnl), winRate: round((wins / list.length) * 100, 0),
      avgR: rs.length ? round(rs.reduce((a, b) => a + b, 0) / rs.length, 2) : null,
      avgHours: round(list.reduce((a, r) => a + Number(r.horasEnCartera || 0), 0) / list.length, 1)
    };
  }).sort((a, b) => a.pnl - b.pnl);
}

function table(title, stats) {
  const lines = [`### ${title}`, '', '| Grupo | Ops. | Aciertos | Resultado € | R medio | Horas medias |', '|---|---|---|---|---|---|'];
  for (const s of stats) lines.push(`| ${s.k} | ${s.n} | ${s.winRate}% | ${s.pnl} | ${s.avgR ?? '—'} | ${s.avgHours} |`);
  return lines.join('\n') + '\n';
}

const bucket = (v, edges, fmt) => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return null;
  for (let i = 0; i < edges.length; i++) if (v < edges[i]) return fmt(i === 0 ? null : edges[i - 1], edges[i]);
  return fmt(edges[edges.length - 1], null);
};
const rangeLabel = (a, b) => (a === null ? `< ${b}` : b === null ? `≥ ${a}` : `${a} a ${b}`);

export function buildSummary(events) {
  const closes = events.filter((e) => e.tipo === 'VENTA');
  const skips = events.filter((e) => e.tipo === 'SEÑAL_DESCARTADA');
  const total = closes.reduce((a, r) => a + Number(r.pnl || 0), 0);
  const wins = closes.filter((r) => Number(r.pnl) > 0);
  const losses = closes.filter((r) => Number(r.pnl) <= 0);
  const sum = (l) => l.reduce((a, r) => a + Number(r.pnl || 0), 0);
  const out = [];
  out.push('# Resumen de operaciones', '');
  out.push(`Actualizado: ${spainTime(new Date())} (hora de España). Se rehace solo en cada venta a partir de \`diario_operaciones.jsonl\`.`, '');
  if (!closes.length) { out.push('Todavía no hay operaciones cerradas.'); return out.join('\n') + '\n'; }
  out.push(`- Operaciones cerradas: **${closes.length}** (${wins.length} ganadoras, ${losses.length} perdedoras, ${round((wins.length / closes.length) * 100, 0)}% de aciertos)`);
  out.push(`- Resultado total: **${round(total)} €** · ganancia media ${wins.length ? round(sum(wins) / wins.length) : 0} € · pérdida media ${losses.length ? round(sum(losses) / losses.length) : 0} €`);
  const rs = closes.map((r) => r.rMultiple).filter((v) => v !== null && v !== undefined);
  if (rs.length) out.push(`- R medio por operación: ${round(rs.reduce((a, b) => a + b, 0) / rs.length, 2)} (1R = lo que se arriesgaba hasta el stop inicial)`);
  out.push(`- Tiempo medio en cartera: ${round(closes.reduce((a, r) => a + Number(r.horasEnCartera || 0), 0) / closes.length, 1)} h`);
  out.push(`- Señales de compra frenadas por los filtros: ${skips.length}`, '');
  out.push(table('Por motivo de venta', groupStats(closes, (r) => String(r.exitReason || '').replace(/ \(\d+ velas\)/, ''))));
  out.push(table('Por empresa', groupStats(closes, (r) => r.symbol)));
  out.push(table('Por hora de compra (minutos desde la apertura)', groupStats(closes, (r) => bucket(r.entryContext?.minutosDesdeApertura, [60, 180, 330], rangeLabel))));
  out.push(table('Por sesgo de noticias al comprar', groupStats(closes, (r) => bucket(r.entryContext?.sesgoContexto, [-0.35, 0, 0.35], rangeLabel))));
  out.push(table('Por distancia sobre la EMA21 al comprar (%)', groupStats(closes, (r) => bucket(r.entryContext?.sobreEma21Pct, [1, 2, 3], rangeLabel))));
  out.push(table('Por puntuación de la señal', groupStats(closes, (r) => bucket(r.entryContext?.puntuacion, [1, 1.5, 2.5], rangeLabel))));
  out.push(table('Por noches en cartera', groupStats(closes, (r) => r.overnight)));
  const failed = closes.filter((r) => r.maxFavorR !== null && r.maxFavorR < 0.25 && Number(r.pnl) < 0).length;
  const gaveBack = closes.filter((r) => r.maxFavorR !== null && r.maxFavorR >= 1 && Number(r.pnl) <= 0).length;
  out.push('### Pistas', '');
  out.push(`- Rupturas que nunca fueron a favor (máx. < 0,25R) y acabaron en pérdida: ${failed}`);
  out.push(`- Operaciones que llegaron a +1R y acabaron sin ganar: ${gaveBack}`);
  if (skips.length) {
    const byWhy = groupStats(skips.map((s) => ({ ...s, pnl: 0 })), (s) => String(s.porQue || '').split(':')[0]);
    out.push(`- Señales frenadas por filtro: ${byWhy.map((s) => `${s.k} ${s.n}`).join(', ')}`);
  }
  out.push('', '### Últimas 10 ventas', '', '| Venta (España) | Empresa | Resultado € | R | Horas | Motivo | Diagnóstico |', '|---|---|---|---|---|---|---|');
  for (const r of closes.slice(-10).reverse()) {
    out.push(`| ${spainTime(r.closedAt)} | ${r.symbol} | ${r.pnl} | ${r.rMultiple ?? '—'} | ${r.horasEnCartera} | ${r.exitReason} | ${String(r.diagnostico || '').replace(/\|/g, '/')} |`);
  }
  return out.join('\n') + '\n';
}

export function writeSummary(paths = JOURNAL_PATHS) {
  fs.writeFileSync(paths.summary, buildSummary(readJournal(paths)), 'utf8');
}

// Explicación en lenguaje sencillo (Gemini o texto local) de una compra o venta.
export function recordExplanation(exp, paths = JOURNAL_PATHS) {
  appendLine(paths, { tipo: 'EXPLICACION', ts: exp.ts, horaEspaña: spainTime(exp.ts), id: exp.tradeId, operacion: exp.tipo, symbol: exp.symbol, fuente: exp.source, texto: exp.text });
}
