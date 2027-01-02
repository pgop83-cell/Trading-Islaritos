// Latido del bot para la app: worker/data/bot_status.json.
//
// Lo escribe worker/run.js al final de cada ciclo (y también cuando omite el ciclo con el mercado
// cerrado). Es pequeño a propósito: la app lo consulta cada minuto para saber, sin adivinar,
//   - cuándo fue el último ciclo que analizó de verdad (no solo "marcó turno"),
//   - quién lo hizo (PC de casa o GitHub Actions),
//   - cuántas empresas trajeron velas de internet, de qué fuente y cómo de recientes,
//   - si fallaron las fuentes de contexto (noticias/insiders) o el resumen de Gemini.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const BOT_STATUS_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'bot_status.json');

export function detectRunner(env = process.env) {
  if (env.BOT_RUNNER) return env.BOT_RUNNER;
  return env.GITHUB_ACTIONS === 'true' ? 'github' : 'pc';
}

/**
 * Resume la salud de los datos de un ciclo.
 * @param {Array<{symbol:string, source:string, lastBarTs?:string|null, contextFailed?:number}>} perSymbol
 */
export function summarizeData(perSymbol) {
  const sources = {};
  const noData = [];
  let newest = null;
  let oldest = null;
  let contextFailed = 0;
  for (const s of perSymbol) {
    sources[s.source] = (sources[s.source] || 0) + 1;
    if (s.source === 'none') noData.push(s.symbol);
    if (s.lastBarTs) {
      if (!newest || s.lastBarTs > newest) newest = s.lastBarTs;
      if (!oldest || s.lastBarTs < oldest) oldest = s.lastBarTs;
    }
    contextFailed += Number(s.contextFailed || 0);
  }
  return {
    symbolsTotal: perSymbol.length,
    symbolsWithData: perSymbol.length - noData.length,
    symbolsNoData: noData,
    sources,
    newestBarTs: newest,
    oldestBarTs: oldest,
    contextSourcesFailed: contextFailed
  };
}

export function readBotStatus(file = BOT_STATUS_PATH) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Mezcla `patch` con lo que ya hubiera (así un ciclo omitido no borra el último ciclo bueno). */
export function writeBotStatus(patch, file = BOT_STATUS_PATH) {
  const prev = readBotStatus(file) || {};
  const data = { schema: 1, ...prev, ...patch, runner: detectRunner(), host: os.hostname(), lastSeenAt: new Date().toISOString() };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  } catch { /* el latido nunca debe parar el bot */ }
  return data;
}
