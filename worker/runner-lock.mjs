// Turno entre el PC de casa y GitHub Actions, para que no operen los dos a la vez.
// El bucle del PC deja su marca en worker/data/runner.json tras cada ciclo; esa marca se sube a main
// con el estado. Mientras la marca sea reciente, GitHub Actions omite sus ciclos y queda de respaldo:
// si el PC se apaga o se cuelga, al cabo de PC_STALE_MIN minutos GitHub vuelve a operar solo.
//
// Uso:
//   node worker/runner-lock.mjs check        -> código 0 si GitHub puede operar, 1 si el PC está al mando
//   node worker/runner-lock.mjs touch <quien> -> escribe la marca (lo usa worker/pc-loop.mjs)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RUNNER_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'runner.json');

export function readRunner(file = RUNNER_PATH) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

export function staleMinutes(env = process.env) {
  const n = Number(env.PC_STALE_MIN);
  return Number.isFinite(n) && n > 0 ? n : 25;
}

const isRecent = (iso, now, maxMin) => {
  const age = now - Date.parse(iso || '');
  return Number.isFinite(age) && age >= 0 && age < maxMin * 60 * 1000;
};

/**
 * true si el PC ha COMPLETADO un ciclo hace menos de PC_STALE_MIN minutos, o si tiene uno en curso
 * que empezó hace poco. Un PC que solo "marca turno" sin terminar ciclos (como el 17-12-2026, cuando
 * worker/run.js no hacía nada en Windows) deja de bloquear a GitHub Actions al pasar ese margen.
 */
export function pcIsActive(runner, now = Date.now(), staleMin = staleMinutes()) {
  if (!runner || runner.runner !== 'pc') return false;
  // Margen de dos intervalos del PC (más 5 min) por si su ciclo es largo; nunca menos de staleMin.
  const maxAgeMin = Math.max(staleMin, 2 * (Number(runner.intervalMin) || 0) + 5);
  if (isRecent(runner.lastCycleAt, now, maxAgeMin)) return true;
  return runner.lastResult === 'en_curso' && isRecent(runner.cycleStartedAt, now, staleMin);
}

export function touchRunner(who, extra = {}, file = RUNNER_PATH) {
  const data = { runner: who, host: os.hostname(), lastCycleAt: new Date().toISOString(), ...extra };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  return data;
}

/**
 * Actualiza la marca sin perder lo anterior. lastCycleAt solo se escribe cuando el ciclo termina
 * de verdad (resultado 'ok'), para que la app y GitHub Actions no confundan "vivo" con "trabajando".
 */
export function markRunner(who, patch = {}, file = RUNNER_PATH) {
  const prev = readRunner(file);
  const keep = prev && prev.runner === who ? prev : {};
  const data = { ...keep, ...patch, runner: who, host: os.hostname(), lastAttemptAt: new Date().toISOString() };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
  return data;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [cmd, who] = process.argv.slice(2);
  if (cmd === 'touch') {
    console.log(JSON.stringify(touchRunner(who || 'pc')));
  } else {
    const runner = readRunner();
    if (pcIsActive(runner)) {
      const ref = runner.lastCycleAt || runner.cycleStartedAt;
      const mins = Math.round((Date.now() - Date.parse(ref)) / 60000);
      console.log(`PC al mando (${runner.host || 'PC'}, ${runner.lastCycleAt ? 'último ciclo completo' : 'ciclo en curso desde'} hace ${mins} min): GitHub Actions omite este ciclo.`);
      process.exit(1);
    }
    if (runner?.runner === 'pc' && runner.lastResult && runner.lastResult !== 'ok') {
      console.log(`::warning::El PC marca turno pero su último ciclo no terminó (${runner.lastResult}${runner.lastError ? `: ${runner.lastError}` : ''}). GitHub Actions opera.`);
    } else {
      console.log('El PC no ha operado en los últimos minutos: GitHub Actions opera.');
    }
  }
}
