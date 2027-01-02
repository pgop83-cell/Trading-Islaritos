// Resumen diario del estudio nocturno, sin IA: lee los ficheros que ya deja el estudio y lo envía.
// Canal: Telegram si están TG_BOT_TOKEN y TG_CHAT_ID; si no, un comentario en una incidencia de GitHub (llega por correo).
// Uso: node tools/informe-matinal.mjs [--resumen | --fallo | --relanzado] [--dry-run]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TITULO = 'Informe diario de Islaritos';
const NOMBRES = {
  breakoutBars: 'Velas de ruptura', minSignalScore: 'Puntuación mínima', stopAtrMult: 'Stop (× ATR)', stopLossPct: 'Stop máximo %',
  takeProfitR: 'Objetivo (R)', trailAtrMult: 'Seguimiento (× ATR)', maxBarsHold: 'Máx. velas en cartera', riskPerTradePct: 'Riesgo por operación %',
  maxConcurrent: 'Posiciones a la vez', maxPositionCashPct: 'Máx. caja por posición', maxDailyLossPct: 'Freno diario %', cooldownHours: 'Pausa tras stop (h)',
  trendFilter: 'Filtro de tendencia', minAtrPct: 'Movimiento mínimo (ATR %)', skipFirstBar: 'No comprar en la primera vela',
  skipLastBar: 'No comprar en la última media hora', flatAtClose: 'Vender todo al cierre'
};
const num = (x) => String(x).replace('.', ',');
const eur = (x) => `${x >= 0 ? '+' : ''}${Number(x).toFixed(2).replace('.', ',')} €`;
const val = (k, v) => typeof v === 'boolean' ? (v ? 'sí' : 'no') : k === 'maxPositionCashPct' ? `${Math.round(v * 100)}%` : num(v);
export const diaMadrid = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const diaAnterior = (dia) => new Date(Date.parse(`${dia}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);

export function esDeHoy(json, ahora = new Date()) {
  return !!json?.generadoEn && diaMadrid(json.generadoEn) === diaMadrid(ahora);
}

export function resumen(json, diario, ahora = new Date()) {
  const a = json.ajusteAutomatico;
  const hoy = diaMadrid(ahora), ayer = diaAnterior(hoy);
  const out = [`Islaritos · informe del ${hoy.split('-').reverse().join('/')}`, ''];
  if (!esDeHoy(json, ahora)) out.push(`OJO: el último estudio es del ${diaMadrid(json.generadoEn)}, no de hoy.`, '');

  if (!a) out.push('Ajuste: el estudio no trae datos del ajuste automático.');
  else if (a.marchaAtras) out.push(`Ajuste: MARCHA ATRÁS. ${a.marchaAtras}`);
  else if (a.aplicado) {
    out.push('Ajuste: reglas cambiadas esta noche.');
    for (const c of a.cambios) out.push(`- ${NOMBRES[c.regla] || c.regla}: ${val(c.regla, c.de)} → ${val(c.regla, c.a)}`);
  } else out.push('Ajuste: no se ha cambiado ninguna regla.');

  const act = a?.actual?.validacion, nue = a?.nueva?.validacion;
  if (act) out.push(a.aplicado && nue
    ? `2 últimos meses (simulado): de ${eur(act.net)} a ${eur(nue.net)}.`
    : `2 últimos meses (simulado): ${eur(act.net)} en ${act.trades} operaciones.`);
  const t = json.actual?.todo;
  if (t) out.push(`Casi 3 años (simulado${a?.aplicado ? ', reglas anteriores' : ''}): ${eur(t.net)}, caída máxima ${num(t.maxDD)}%.`);

  const reg = diario.filter((l) => ['COMPRA', 'VENTA'].includes(l.tipo));
  const deAyer = reg.filter((l) => l.ts && diaMadrid(l.ts) === ayer);
  out.push('', 'Operaciones del bot ayer:');
  if (!deAyer.length) out.push('- Ninguna.');
  for (const l of deAyer) out.push(l.tipo === 'VENTA'
    ? `- Venta ${l.symbol}: ${eur(Number(l.pnl || 0))} (${l.exitReason || 'sin motivo'})`
    : `- Compra ${l.symbol} a ${num(l.precioEntrada)} €`);
  const ventas = reg.filter((l) => l.tipo === 'VENTA');
  const total = ventas.reduce((s, v) => s + Number(v.pnl || 0), 0);
  out.push(`Desde el principio: ${eur(total)} en ${ventas.length} ventas, ${ventas.filter((v) => v.pnl > 0).length} ganadas.`);
  if (json.comprobacionMotor?.bad) out.push('', `OJO: ${json.comprobacionMotor.bad} señales del estudio no coinciden con las del bot.`);
  return out.join('\n');
}

async function pedir(url, opciones) {
  const r = await fetch(url, { ...opciones, signal: AbortSignal.timeout(20000) });
  // No se muestra la dirección: la de Telegram lleva la clave dentro.
  if (!r.ok) throw new Error(`respuesta ${r.status}`);
  return r.json();
}

async function porTelegram(texto, silencio) {
  await pedir(`https://api.telegram.org/bot${process.env.TG_BOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: process.env.TG_CHAT_ID, text: texto, disable_notification: silencio })
  });
}

async function porGitHub(texto) {
  const repo = process.env.GITHUB_REPOSITORY, dueno = process.env.GITHUB_REPOSITORY_OWNER;
  const api = `https://api.github.com/repos/${repo}/issues`;
  const headers = { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' };
  const abiertas = await pedir(`${api}?state=open&creator=${encodeURIComponent('github-actions[bot]')}&per_page=100`, { headers });
  const body = `@${dueno}\n\n${texto}`;
  const ya = abiertas.find((i) => i.title === TITULO && !i.pull_request);
  await pedir(ya ? `${api}/${ya.number}/comments` : api, { method: 'POST', headers, body: JSON.stringify(ya ? { body } : { title: TITULO, body }) });
}

async function enviar(texto, silencio) {
  if (process.env.TG_BOT_TOKEN && process.env.TG_CHAT_ID) {
    try { await porTelegram(texto, silencio); console.log('Enviado por Telegram'); return; }
    catch (e) { console.error(`Telegram falló (${e.name === 'Error' ? e.message : e.name}); se usa GitHub`); }
  }
  await porGitHub(texto);
  console.log('Enviado por GitHub');
}

export const leerJson = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'estudio', 'ultimo.json'), 'utf8')); } catch { return null; } };
function leerDiario() {
  try {
    return fs.readFileSync(path.join(ROOT, 'worker', 'data', 'diario_operaciones.jsonl'), 'utf8').split('\n')
      .flatMap((l) => { try { return l ? [JSON.parse(l)] : []; } catch { return []; } });
  } catch { return []; }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tiene = (x) => process.argv.includes(x);
  const json = leerJson();
  if (tiene('--es-de-hoy')) { console.log(esDeHoy(json) ? 'si' : 'no'); process.exit(0); }
  const enlace = process.env.ESTUDIO_URL ? `\n${process.env.ESTUDIO_URL}` : '';
  const texto = tiene('--fallo') ? `Islaritos · el estudio nocturno ha FALLADO. El bot sigue con las reglas que tenía.${enlace}`
    : tiene('--relanzado') ? 'Islaritos · esta mañana no había estudio nuevo. Lo he lanzado otra vez; el informe llegará al terminar.'
    : json ? resumen(json, leerDiario()) : 'Islaritos · no se puede leer el informe del estudio (estudio/ultimo.json).';
  if (tiene('--dry-run')) console.log(texto);
  else await enviar(texto, !tiene('--fallo'));
}
