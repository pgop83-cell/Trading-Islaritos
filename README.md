# Bot en el PC de casa

Además de GitHub Actions, el bot puede correr en tu PC con Windows, igual que CryptoTrading. `worker/pc-loop.mjs` hace lo mismo que `worker/loop.sh`, pero sin el límite de 6 h ni los retrasos del cron:

- Durante la sesión regular de EE. UU. ejecuta `worker/run.js` cada `LOOP_INTERVAL_MIN` minutos (15 por defecto). Con el mercado cerrado duerme hasta la apertura.
- Antes de cada ciclo trae `main` y después sube `state.json`, `logs.json` y `worker/data/` a `main`, así la PWA y el visor siguen viendo el estado como hasta ahora.
- **Turno con GitHub Actions:** tras cada ciclo deja su marca en `worker/data/runner.json`. Mientras sea reciente (25 min o dos intervalos del PC), el workflow omite sus ciclos y queda de respaldo, para no operar dos veces ni gastar el doble de consultas. Si el PC se apaga, GitHub vuelve a operar solo.
- Si al traer `main` cambia el propio bucle, se reinicia con el código nuevo.
- Claves en `local/config.env` (fuera de git), con los mismos nombres que los secrets del workflow. Registro en `local/pc-loop.log`.

Instalación en Windows (sin administrador). Hace falta Node.js 20+ y Git (`winget install OpenJS.NodeJS.LTS` y `winget install Git.Git`):

```
git clone https://github.com/pgop83-cell/Trading-Islaritos.git
cd Trading-Islaritos
powershell -ExecutionPolicy Bypass -File scripts\windows\install.ps1   # claves, permiso de Git, arranque al iniciar sesión
wscript scripts\windows\start-hidden.vbs                                  # arrancar ahora sin ventana
scripts\windows\pause-bot.cmd  /  scripts\windows\resume-bot.cmd           # pausar y reanudar
powershell -ExecutionPolicy Bypass -File scripts\windows\stop-bot.ps1    # pararlo
```

# IslaritosFinantials v1.9.5 — Corrección del worker (arranque y guarda de franja)

## Novedades de la versión v1.9.5
1. **`worker/run.js` volvía a arrancar:** se eliminó la redeclaración de `nyClock`/`forceManual` (SyntaxError), se importa `shouldSkipOutOfSessionSlot` y se corrigió `allowSingleShareIfFits` (ReferenceError al descartar una empresa por saldo insuficiente).
2. **`worker/schedule-guard.js`:** nueva `shouldSkipDuplicateSlot`, que omite una franja de 5 min ya evaluada (salvo ejecución manual o posiciones abiertas).
3. **PWA:** iconos PNG 192/512 (`icon-192.png`, `icon-512.png`) en el manifest y en la caché del service worker.
4. **Moneda (capital en EUR, acciones de EE.UU. en USD):** el worker obtiene EUR/USD de Yahoo (`EURUSD=X`; si falla usa el último valor de `state.fx` o `EURUSD_FALLBACK`, por defecto 1.15) y convierte a EUR velas, entradas, SL/TP y PnL. Las velas convertidas llevan `ccy:'EUR'`; la caché antigua en USD se descarta y las posiciones abiertas heredadas se convierten una sola vez (`ccy:'EUR'`, `fxMigratedAt`). La PWA convierte sus cotizaciones en vivo con `state.fx.rate`, y las órdenes de Alpaca se envían de nuevo en USD. Nota: `company_history.json` conserva puntos antiguos en USD anteriores a este cambio; los trades cerrados antiguos no se migran.

# IslaritosFinantials v1.9.4 — Plan Inteligente 800 Consultas/Día + Control Anti-Límite 8/min

## Novedades de la versión v1.9.4 (Solo Código — Persistencia Intacta)

1. **Plan Programado Inteligente en Sesión EE.UU. (`.github/workflows/hourly-worker.yml`):**
   - **51 disparos cron diarios (UTC)** de lunes a viernes (cubren apertura de Wall Street en horario de verano EDT e invierno EST); los que caen fuera de la sesión regular 09:30-16:00 ET se omiten sin gastar consultas, salvo que haya posiciones abiertas. El calendario vigente está en `.github/workflows/hourly-worker.yml` (el reparto por franjas CET original de v1.9.4 ya no aplica tal cual).
2. **Control Anti-Bloqueo 8 Peticiones/Minuto (`worker/run.js`):**
   - El worker lanza las primeras **7 empresas**, hace una pausa automática de **65 segundos** y lanza las siguientes **7**, evitando caer en Yahoo Finance por superar el límite de 8 créditos/minuto de Twelve Data.
   - Además, cuando ya existen velas guardadas en caché (`>= 26`), solo solicita las **4 velas más recientes** (`outputsize=4`) y las fusiona con el histórico.
3. **Actualización sin parar el worker:**
   - Gracias a `concurrency: group: islaritos-worker-state` y `git pull --rebase` en el workflow, puedes subir los archivos del ZIP directamente sin detener el worker ni perder tus posiciones abiertas (`state.json`, `logs.json`, `company_history.json`, `user_ledger.json`).

## Motor v1.9.5 (rentabilidad)
- Corregido: arsHeld contaba ejecuciones del worker (cada 5 min) y cerraba por MAX_BARS_HOLD en ~35 min; ahora cuenta velas nuevas (lastBarTs).
- Corregido: SL/TP ya no se activan con velas anteriores a la apertura de la posición.
- Nuevo: 	ools/backtest.js (--download con internet, luego 
ode tools/backtest.js) compara variantes con validación 60/40. Con datos sintéticos (--synthetic) solo sirve de prueba funcional.
- UI: el Panel en Vivo se reordena por secciones (Cartera, Qué pasa ahora, Posiciones, Mercado, Ranking, Cerradas, Registro técnico) con CSS order, sin cambiar IDs ni lógica.
