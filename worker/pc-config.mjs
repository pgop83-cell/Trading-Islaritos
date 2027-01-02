// Lectura de local/config.env (claves y ajustes del PC, fuera de git). Lo usan pc-loop, el vigilante y notify.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const LOCAL_DIR = path.join(ROOT, 'local');
export const CONFIG_FILE = path.join(LOCAL_DIR, 'config.env');

/** Lee KEY=VALUE (líneas con # se ignoran; las comillas se quitan). */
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

export function loadLocalConfig(file = CONFIG_FILE) {
  try { return parseEnv(fs.readFileSync(file, 'utf8')); } catch { return {}; }
}
