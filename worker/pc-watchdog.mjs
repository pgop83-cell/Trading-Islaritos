// Vigilante del bot en el PC de casa. Lo lanza el Programador de tareas de Windows cada 5 minutos
// (scripts/windows/install-watchdog.ps1). Cada pasada es corta: mira, actúa si hace falta y termina.
//
// Qué hace:
//   - Si el bucle (worker/pc-loop.mjs) no está en marcha, lo arranca (tras un reinicio, un cierre, etc.).
//   - Si el bucle está colgado (su latido local/pc-loop.alive no avanza), lo para y lo vuelve a arrancar.
//   - Comprueba la conexión a internet y, al volver, avisa de cuánto tiempo estuvo caída.
//   - Con la bolsa abierta comprueba que el bot hace ciclos DE VERDAD (worker/data/runner.json) y que
//     trae datos de internet (worker/data/bot_status.json). Si no, avisa por WhatsApp y/o Telegram.
//   - Una vez al día, con el primer ciclo bueno de la sesión, manda "bot trabajando" para que lo sepas
//     sin abrir la app (WATCHDOG_DAILY_OK=0 lo desactiva).
// Cada problema se avisa una vez, se repite cada WATCHDOG_REPEAT_MIN (60) si sigue, y se avisa al resolverse.
// Estado del vigilante: local/watchdog.json · registro: local/watchdog.log
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ROOT, LOCAL_DIR, loadLocalConfig } from './pc-config.mjs';
import { readRunner } from './runner-lock.mjs';
import { readBotStatus } from './bot-status.mjs';
import { notify, channels } from './notify.mjs';

const STATE_FILE = path.join(LOCAL_DIR, 'watchdog.json');
const LOG_FILE = path.join(LOCAL_DIR, 'watchdog.log');
const ALIVE_FILE = path.join(LOCAL_DIR, 'pc-loop.alive');
const PAUSE_FILE = path.join(LOCAL_DIR, 'PAUSE');
const IS_WIN = process.platform === 'win32';

const minsSince = (iso, now) => {
  const t = Date.parse(iso || '');
  return Number.isFinite(t) ? (now - t) / 60000 : Infinity;
};
const hhmm = (iso) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' });

/**
 * Decide qué problemas hay y qué hacer, sin tocar nada (así se puede probar).
 * snap: { now, paused, procCount, alive, runner, botStatus, market:{open, minsToClose}, netOk }
 * Devuelve { problems: { clave: texto }, action: null | 'start' | 'restart', okSummary: texto|null }
 */
export function evaluate(snap) {
  const { now, paused, procCount, alive, runner, botStatus, market, netOk } = snap;
  const problems = {};
  let action = null;

  if (!netOk) problems.red = 'El PC no tiene conexión a internet.';

  if (procCount === 0) {
    if (!paused) {
      action = 'start';
      problems.bucle_parado = 'El bot del PC no estaba en marcha; lo arranco.';
    }
  } else if (alive) {
    const limit = alive.phase === 'ciclo' ? 30 : 12;
    const age = minsSince(alive.at, now);
    if (age > limit) {
      action = 'restart';
      problems.bucle_colgado = `El bot del PC lleva ${Math.round(age)} min sin dar señales (fase: ${alive.phase}); lo reinicio.`;
    }
  }

  if (paused && market.open) problems.pausa = 'El bot está en pausa (local/PAUSE) con la bolsa abierta.';

  let okSummary = null;
  const minsOpen = market.open ? 390 - market.minsToClose : 0;
  if (market.open && !paused && minsOpen >= 20) {
    const interval = Number(runner?.intervalMin) || 15;
    const cycleAge = minsSince(runner?.runner === 'pc' ? runner.lastCycleAt : null, now);
    if (cycleAge > 2 * interval + 10) {
      problems.sin_ciclos = Number.isFinite(cycleAge)
        ? `Bolsa abierta y el PC lleva ${Math.round(cycleAge)} min sin completar un ciclo.`
        : 'Bolsa abierta y el PC no ha completado ningún ciclo todavía.';
    }
    if (runner?.runner === 'pc' && ['error', 'sin_ciclo', 'sin_datos'].includes(runner.lastResult)) {
      problems.ciclo_fallido = `El último ciclo del PC falló (${runner.lastResult}): ${String(runner.lastError || '').slice(0, 160)}`;
    }
    const lc = botStatus?.lastCycle;
    if (lc && minsSince(lc.at, now) < 2 * interval + 10) {
      const total = Number(lc.symbolsTotal) || 0;
      const withData = Number(lc.symbolsWithData) || 0;
      if (total && withData / total < 0.5) {
        problems.sin_datos = `Solo ${withData}/${total} empresas trajeron datos de internet en el último ciclo.`;
      } else if (minsOpen >= 90 && minsSince(lc.newestBarTs, now) > 180) {
        problems.datos_viejos = `Los datos de mercado están atrasados: la vela más reciente es de las ${hhmm(lc.newestBarTs)}.`;
      } else if (total && !problems.ciclo_fallido) {
        const src = Object.entries(lc.sources || {}).filter(([k]) => k !== 'none').map(([k, v]) => `${k} ${v}`).join(', ');
        okSummary = `Bot trabajando con datos reales: ciclo de las ${hhmm(lc.at)} con ${withData}/${total} empresas (${src || 'sin fuente'}) desde ${lc.runner === 'github' ? 'GitHub' : 'el PC'}.`;
      }
    }
  }
  return { problems, action, okSummary };
}

// ---------------- Efectos (solo al ejecutar) ----------------

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) fs.renameSync(LOG_FILE, LOG_FILE + '.1');
    fs.appendFileSync(LOG_FILE, line + os.EOL, 'utf8');
  } catch { /* nada */ }
}

const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return def; } };

function countLoopProcesses() {
  if (IS_WIN) {
    const ps = "(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | Where-Object { $_.CommandLine -like '*pc-loop.mjs*' } | Measure-Object).Count";
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { encoding: 'utf8', windowsHide: true });
    const n = Number(String(r.stdout).trim());
    return Number.isFinite(n) ? n : 0;
  }
  const r = spawnSync('pgrep', ['-f', 'worker/pc-loop.mjs'], { encoding: 'utf8' });
  return String(r.stdout || '').split('\n').filter(Boolean).length;
}

function startLoop() {
  if (IS_WIN) {
    const vbs = path.join(ROOT, 'scripts', 'windows', 'start-hidden.vbs');
    spawn('wscript.exe', [vbs], { cwd: ROOT, detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } else {
    spawn(process.execPath, ['worker/pc-loop.mjs'], { cwd: ROOT, detached: true, stdio: 'ignore', env: { ...process.env, PC_LOOP_QUIET: '1' } }).unref();
  }
}

function stopLoop() {
  if (IS_WIN) {
    spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'scripts', 'windows', 'stop-bot.ps1')], { windowsHide: true });
  } else {
    spawnSync('pkill', ['-f', 'worker/pc-loop.mjs']);
  }
}

async function internetOk() {
  for (const url of ['https://api.github.com', 'https://www.google.com/generate_204']) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const r = await fetch(url, { method: 'HEAD', signal: ctrl.signal });
      clearTimeout(t);
      if (r.status < 500) return true;
    } catch { /* probar la siguiente */ }
  }
  return false;
}

function marketClock() {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'worker', 'market-clock.js')], { encoding: 'utf8', windowsHide: true });
  const [status, mins] = String(r.stdout || '').trim().split(/\s+/);
  return { open: status === 'open', minsToClose: status === 'open' ? Number(mins) : 0 };
}

async function main() {
  fs.mkdirSync(LOCAL_DIR, { recursive: true });
  const env = { ...process.env, ...loadLocalConfig() };
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const st = readJson(STATE_FILE, { active: {}, pending: [] });
  st.active ||= {};
  st.pending ||= [];

  const netOk = await internetOk();
  const snap = {
    now,
    paused: fs.existsSync(PAUSE_FILE),
    procCount: countLoopProcesses(),
    alive: readJson(ALIVE_FILE, null),
    runner: readRunner(),
    botStatus: readBotStatus(),
    market: marketClock(),
    netOk
  };
  const { problems, action, okSummary } = evaluate(snap);

  if (action === 'restart') { log('Bucle colgado: lo paro y lo arranco de nuevo.'); stopLoop(); startLoop(); }
  if (action === 'start') { log('Bucle no encontrado: lo arranco.'); startLoop(); }

  const repeatMin = Number(env.WATCHDOG_REPEAT_MIN) || 60;
  const queue = (text) => st.pending.push({ at: nowIso, text });

  // Problemas nuevos o que siguen.
  for (const [key, text] of Object.entries(problems)) {
    const prev = st.active[key];
    if (!prev) {
      st.active[key] = { since: nowIso, text, lastSentAt: key === 'red' ? null : nowIso };
      log(`Problema: ${text}`);
      if (key !== 'red') queue(`⚠️ ${text}`); // sin red no se puede avisar; se avisa al volver
    } else {
      prev.text = text;
      if (key !== 'red' && minsSince(prev.lastSentAt, now) >= repeatMin) {
        prev.lastSentAt = nowIso;
        queue(`⚠️ Sigue: ${text} (desde las ${hhmm(prev.since)})`);
      }
    }
  }
  // Problemas resueltos.
  for (const [key, prev] of Object.entries(st.active)) {
    if (problems[key]) continue;
    delete st.active[key];
    log(`Resuelto: ${key}`);
    if (key === 'red') queue(`🌐 Internet ha vuelto. Estuvo caído desde las ${hhmm(prev.since)} (${Math.round(minsSince(prev.since, now))} min).`);
    else if (key !== 'bucle_parado' && key !== 'bucle_colgado') queue(`✅ Resuelto: ${prev.text}`);
  }

  // "Todo bien" una vez al día.
  const today = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'America/New_York' });
  if (okSummary && env.WATCHDOG_DAILY_OK !== '0' && st.dailyOkFor !== today && !Object.keys(problems).length) {
    st.dailyOkFor = today;
    queue(`✅ ${okSummary}`);
  }

  // Envío (si no hay red, se guarda para la próxima pasada; máximo 20 pendientes).
  if (st.pending.length && netOk && channels(env).length) {
    const text = st.pending.map((p) => p.text).join('\n');
    const res = await notify(text, env);
    if (res.sent.length) { log(`Aviso enviado por ${res.sent.join(', ')}: ${text.replace(/\n/g, ' | ')}`); st.pending = []; }
    if (res.failed.length) log(`Aviso fallido: ${res.failed.join(' | ')}`);
  } else if (st.pending.length && !channels(env).length) {
    log(`Sin canal de aviso configurado (WHATSAPP_PHONE/CALLMEBOT_APIKEY o TG_BOT_TOKEN/TG_CHAT_ID): ${st.pending.map((p) => p.text).join(' | ')}`);
    st.pending = [];
  }
  st.pending = st.pending.slice(-20);
  st.lastRunAt = nowIso;
  st.lastSnapshot = { procCount: snap.procCount, netOk, market: snap.market, problems: Object.keys(problems) };
  fs.writeFileSync(STATE_FILE, JSON.stringify(st, null, 2) + '\n', 'utf8');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => { log(`Error del vigilante: ${err?.stack || err}`); process.exit(1); });
}
