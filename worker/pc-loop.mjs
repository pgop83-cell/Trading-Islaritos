// Bucle continuo para el PC de casa (Windows, macOS o Linux).
//
// Hace lo mismo que worker/loop.sh en GitHub Actions, pero sin el límite de 6 h ni los retrasos del cron:
//   - Mientras la sesión regular de EE. UU. está abierta, ejecuta worker/run.js cada LOOP_INTERVAL_MIN minutos.
//   - Antes de cada ciclo trae main (ajustes y código nuevos); después sube state.json, logs.json y worker/data/
//     a main, así la PWA (GitHub Pages) y el visor ven el estado igual que hoy.
//   - Deja su marca en worker/data/runner.json: mientras sea reciente, GitHub Actions cede el turno y queda
//     de respaldo (ver worker/runner-lock.mjs).
//   - Con el mercado cerrado duerme hasta la apertura, sin gastar consultas.
//   - Si al traer main cambia este mismo fichero, termina para que scripts/windows/run-bot.cmd lo relance
//     con el código nuevo.
//
// Claves y ajustes: local/config.env (fuera de git), con las mismas variables que los secrets del workflow.
// Pausa: crea el fichero local/PAUSE (o usa scripts/windows/pause-bot.cmd); bórralo para reanudar.
// Registro: local/pc-loop.log (se rota al pasar de 5 MB).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { touchRunner } from './runner-lock.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SELF), '..');
process.chdir(ROOT);

const LOCAL = path.join(ROOT, 'local');
const LOG_FILE = path.join(LOCAL, 'pc-loop.log');
const PAUSE_FILE = path.join(LOCAL, 'PAUSE');
const CONFIG_FILE = path.join(LOCAL, 'config.env');
fs.mkdirSync(LOCAL, { recursive: true });

/** Lee KEY=VALUE de local/config.env (líneas con # se ignoran; las comillas se quitan). */
export function parseEnv(text) {
  const out = {};
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    out[key] = val;
  }
  return out;
}

function loadConfig() {
  try { return parseEnv(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch { return {}; }
}

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  if (process.env.PC_LOOP_QUIET !== '1') console.log(line);
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 5 * 1024 * 1024) {
      fs.renameSync(LOG_FILE, LOG_FILE + '.1');
    }
    fs.appendFileSync(LOG_FILE, line + os.EOL, 'utf8');
  } catch { /* el registro nunca debe parar el bot */ }
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true, ...opts });
  const out = `${r.stdout || ''}${r.stderr || ''}`.trim();
  return { ok: r.status === 0, status: r.status, out, error: r.error };
}

const git = (...args) => run('git', args);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fileHash = (f) => { try { return crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex'); } catch { return ''; } };

/** "open <min_para_cierre>" o "closed <min_para_apertura_hoy|-1>", el mismo reloj que usa loop.sh. */
function marketClock() {
  const r = run(process.execPath, ['worker/market-clock.js']);
  const [status, mins] = r.out.split(/\s+/);
  return { open: status === 'open', mins: Number(mins) };
}

function pullMain() {
  const r = git('pull', '-q', '--rebase', '--autostash', '-X', 'theirs', 'origin', 'main');
  if (!r.ok) {
    git('rebase', '--abort');
    log(`Aviso: no se pudo traer main (${r.out.split('\n')[0] || r.status})`);
  }
  return r.ok;
}

function saveState() {
  git('add', 'state.json', 'logs.json', 'worker/data/');
  if (git('diff', '--cached', '--quiet').ok) {
    log('Sin cambios en datos persistentes');
    return true;
  }
  const c = git('commit', '-q', '-m', 'chore(worker): automated market scan & state update (PC)');
  if (!c.ok) { log(`Aviso: commit fallido: ${c.out}`); return false; }
  for (let i = 1; i <= 4; i++) {
    const p = git('pull', '-q', '--rebase', '--autostash', '-X', 'theirs', 'origin', 'main');
    if (p.ok && git('push', '-q', 'origin', 'HEAD:main').ok) {
      log('Estado subido a main');
      return true;
    }
    git('rebase', '--abort');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, i * 5000);
  }
  log('Aviso: no se pudo subir el estado tras 4 intentos (se reintenta en el próximo ciclo)');
  return false;
}

function preflight() {
  const g = git('--version');
  if (!g.ok) { log('Error: git no está instalado o no está en el PATH.'); process.exit(2); }
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD').out;
  if (branch !== 'main') {
    log(`Aviso: la carpeta está en la rama "${branch}"; el bot trabaja sobre main. Cambiando a main...`);
    if (!git('checkout', 'main').ok) { log('Error: no se pudo cambiar a main.'); process.exit(2); }
  }
  if (!git('config', 'user.name').ok) git('config', 'user.name', 'IslaritosFinantials Bot (PC)');
  if (!git('config', 'user.email').ok) git('config', 'user.email', 'bot@islaritosfinantials.local');
}

async function runCycle(cfg, intervalMin) {
  log('--- Ciclo ---');
  const before = fileHash(SELF) + fileHash(path.join(ROOT, 'worker', 'runner-lock.mjs'));
  pullMain();
  const after = fileHash(SELF) + fileHash(path.join(ROOT, 'worker', 'runner-lock.mjs'));
  if (before !== after) {
    log('El código del bucle ha cambiado en main: reinicio para cargarlo.');
    process.exit(0);
  }
  // Marca antes del ciclo: si GitHub Actions trae main mientras corre, ya ve que el PC está al mando.
  touchRunner('pc', { intervalMin });
  const r = run(process.execPath, ['worker/run.js'], {
    env: { ...process.env, ...cfg },
    timeout: 20 * 60 * 1000,
    maxBuffer: 64 * 1024 * 1024
  });
  for (const line of r.out.split('\n').filter(Boolean).slice(-40)) log(`  ${line}`);
  if (r.ok && !/\[(CYCLE_END|SKIP_OUT_OF_SESSION)\]/.test(r.out)) log('Aviso: worker/run.js terminó sin hacer el ciclo (no imprimió CYCLE_END).');
  if (!r.ok) log(`Aviso: el worker terminó con error (código ${r.status}${r.error ? `, ${r.error.message}` : ''})`);
  touchRunner('pc', { intervalMin });
  saveState();
}

async function main() {
  preflight();
  log(`Bucle del PC iniciado en ${os.hostname()} (${ROOT})`);
  let warnedPause = false;
  for (;;) {
    const cfg = loadConfig();
    const intervalMin = Math.max(1, Number(cfg.LOOP_INTERVAL_MIN || process.env.LOOP_INTERVAL_MIN || 15));

    if (fs.existsSync(PAUSE_FILE)) {
      if (!warnedPause) log('En pausa (existe local/PAUSE). Bórralo para reanudar.');
      warnedPause = true;
      await sleep(60 * 1000);
      continue;
    }
    if (warnedPause) log('Pausa retirada: se reanuda.');
    warnedPause = false;

    const clock = marketClock();
    if (!clock.open) {
      // Despierta 1 min después de la apertura de hoy, o revisa cada 30 min si hoy ya no abre.
      const waitMin = clock.mins > 0 ? Math.min(clock.mins + 1, 30) : 30;
      log(`Mercado cerrado${clock.mins > 0 ? `; abre en ${clock.mins} min` : ''}. Duermo ${waitMin} min.`);
      await sleep(waitMin * 60 * 1000);
      continue;
    }

    const start = Date.now();
    try {
      await runCycle(cfg, intervalMin);
    } catch (err) {
      log(`Aviso: ciclo con error: ${err?.stack || err}`);
    }
    const waitMs = Math.max(30 * 1000, intervalMin * 60 * 1000 - (Date.now() - start));
    await sleep(waitMs);
  }
}

main().catch((err) => {
  log(`Error fatal: ${err?.stack || err}`);
  process.exit(1);
});
