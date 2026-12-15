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

export const RUNNER_PATH = path.resolve('worker/data/runner.json');

export function readRunner(file = RUNNER_PATH) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

export function staleMinutes(env = process.env) {
  const n = Number(env.PC_STALE_MIN);
  return Number.isFinite(n) && n > 0 ? n : 25;
}

/** true si el PC ha hecho un ciclo hace menos de PC_STALE_MIN minutos. */
export function pcIsActive(runner, now = Date.now(), staleMin = staleMinutes()) {
  if (!runner || runner.runner !== 'pc' || !runner.lastCycleAt) return false;
  // Margen de dos intervalos del PC (más 5 min) por si su ciclo es largo; nunca menos de staleMin.
  const maxAgeMin = Math.max(staleMin, 2 * (Number(runner.intervalMin) || 0) + 5);
  const age = now - Date.parse(runner.lastCycleAt);
  return Number.isFinite(age) && age >= 0 && age < maxAgeMin * 60 * 1000;
}

export function touchRunner(who, extra = {}, file = RUNNER_PATH) {
  const data = { runner: who, host: os.hostname(), lastCycleAt: new Date().toISOString(), ...extra };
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
      const mins = Math.round((Date.now() - Date.parse(runner.lastCycleAt)) / 60000);
      console.log(`PC al mando (${runner.host || 'PC'}, último ciclo hace ${mins} min): GitHub Actions omite este ciclo.`);
      process.exit(1);
    }
    console.log('El PC no ha operado en los últimos minutos: GitHub Actions opera.');
  }
}
