# Worker en GitHub Actions + Visor PWA

Este paquete separa el sistema en dos partes:
1. **Motor en GitHub Actions (`.github/workflows/hourly-worker.yml` + `worker/run.js`):** se ejecuta automáticamente en los horarios programados (y admite disparo manual desde la pestaña *Actions* -> *Run workflow*), evalúa velas, gestiona posición abierta/cerrada, *Journal* y *Kill Switch*, envía alertas a Telegram si configuras *Secrets*, y guarda los cambios en `worker/data/state.json` y `worker/data/logs.json`.
2. **Visor (`viewer/index.html`):** actúa como pantalla de consulta que lee `worker/data/state.json` y `worker/data/logs.json` sin depender de que tengas la app abierta para que el motor funcione.

## Pasos rápidos
1. Sube estos archivos a tu repositorio de GitHub respetando las carpetas.
2. En el repositorio, ve a **Settings -> Secrets and variables -> Actions** y añade si quieres:
   - `TWELVE_DATA_KEY`
   - `TG_BOT_TOKEN`
   - `TG_CHAT_ID`
3. Ve a **Actions -> Hourly Trading Worker** y haz clic en **Run workflow** para probarlo al instante.
