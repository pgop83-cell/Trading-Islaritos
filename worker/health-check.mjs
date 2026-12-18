// Chequeo en la nube (GitHub Actions, .github/workflows/bot-health.yml) de que el bot trabaja de verdad.
// No depende del PC: si el PC está apagado y GitHub tampoco opera, este chequeo es el que avisa.
//
// Mira lo que hay en main:
//   - state.json (updatedAt): solo cambia cuando worker/run.js completa un ciclo con la bolsa abierta.
//   - worker/data/bot_status.json: cuántas empresas trajeron datos de internet en el último ciclo.
//   - worker/data/runner.json: si el PC marca turno y si su último ciclo falló.
// Con la bolsa abierta (desde 25 min tras la apertura) avisa por WhatsApp/Telegram si no hay ciclos en
// HEALTH_MAX_MIN (40) minutos o si el último ciclo vino casi sin datos. Repite cada HEALTH_REPEAT_MIN (60)
// mientras siga y avisa al resolverse. Su memoria entre pasadas: .health/state.json (caché de Actions).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { notify, channels } from './notify.mjs';

const readJson = (f, def = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };
const minsSince = (iso, now) => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? (now - t) / 60000 : Infinity; };
const hhmm = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

export function usMarket(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
    .formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const mins = (Number(p.hour) % 24) * 60 + Number(p.minute);
  const open = !['Sat', 'Sun'].includes(p.weekday) && mins >= 570 && mins < 960;
  return { open, minsOpen: open ? mins - 570 : 0 };
}

/** Devuelve { problems: {clave: texto}, info: texto } sin efectos. */
export function check({ now, state, status, runner, maxMin = 40 }) {
  const problems = {};
  const market = usMarket(now);
  const lc = status?.lastCycle;
  const lastCycleAt = [state?.updatedAt, lc?.at].filter(Boolean).sort().pop() || null;
  const age = minsSince(lastCycleAt, now);
  const info = lastCycleAt ? `último ciclo a las ${hhmm(lastCycleAt)}` : 'sin ciclos registrados';
  if (!market.open || market.minsOpen < 25) return { problems, info, market };

  if (age > maxMin) {
    const pcNote = runner?.runner === 'pc' && runner.lastResult && !['ok', 'en_curso'].includes(runner.lastResult)
      ? ` El PC (${runner.host || 'PC'}) dice: ${runner.lastResult}${runner.lastError ? ` · ${String(runner.lastError).slice(0, 140)}` : ''}.`
      : runner?.runner === 'pc' ? ` Última marca del PC (${runner.host || 'PC'}): ${runner.lastCycleAt ? hhmm(runner.lastCycleAt) : '--'}.` : '';
    problems.parado = `🔴 Bot PARADO con la bolsa abierta: ${Number.isFinite(age) ? `${Math.round(age)} min sin ciclos (${info})` : info}.${pcNote}`;
  } else if (lc && minsSince(lc.at, now) <= maxMin) {
    const total = Number(lc.symbolsTotal) || 0;
    const withData = Number(lc.symbolsWithData) || 0;
    if (total && withData / total < 0.5) problems.sin_datos = `🔴 Bot SIN DATOS de internet: el ciclo de las ${hhmm(lc.at)} solo trajo ${withData}/${total} empresas.`;
  }
  return { problems, info, market };
}

async function main() {
  const now = Date.now();
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const memFile = path.join(root, '.health', 'state.json');
  const mem = readJson(memFile, { active: {} });
  mem.active ||= {};
  const { problems, info, market } = check({
    now,
    state: readJson(path.join(root, 'state.json')),
    status: readJson(path.join(root, 'worker', 'data', 'bot_status.json')),
    runner: readJson(path.join(root, 'worker', 'data', 'runner.json')),
    maxMin: Number(process.env.HEALTH_MAX_MIN) || 40
  });
  console.log(`Bolsa ${market.open ? `abierta (${market.minsOpen} min)` : 'cerrada'} · ${info} · problemas: ${Object.keys(problems).join(', ') || 'ninguno'}`);

  const repeat = Number(process.env.HEALTH_REPEAT_MIN) || 60;
  const msgs = [];
  for (const [k, text] of Object.entries(problems)) {
    const prev = mem.active[k];
    if (!prev) { mem.active[k] = { since: new Date(now).toISOString(), lastSentAt: new Date(now).toISOString(), text }; msgs.push(text); }
    else if (minsSince(prev.lastSentAt, now) >= repeat) { prev.lastSentAt = new Date(now).toISOString(); msgs.push(`Sigue (desde las ${hhmm(prev.since)}): ${text}`); }
  }
  for (const [k, prev] of Object.entries(mem.active)) {
    if (problems[k]) continue;
    delete mem.active[k];
    msgs.push(`✅ Resuelto: el bot vuelve a trabajar (${info}). Estuvo mal desde las ${hhmm(prev.since)}.`);
  }
  if (msgs.length) {
    const text = msgs.join('\n');
    if (channels().length) {
      const res = await notify(`[chequeo nube] ${text}`);
      console.log(`Aviso: enviado por ${res.sent.join(', ') || 'ninguno'}${res.failed.length ? ` · fallos: ${res.failed.join(' | ')}` : ''}`);
    } else {
      console.log(`::warning::Sin canal de aviso (secrets CALLMEBOT_APIKEY + WHATSAPP_PHONE o TG_BOT_TOKEN + TG_CHAT_ID): ${text}`);
    }
  }
  for (const t of Object.values(problems)) console.log(`::error::${t}`);
  fs.mkdirSync(path.dirname(memFile), { recursive: true });
  fs.writeFileSync(memFile, JSON.stringify(mem, null, 2) + '\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
