# Estudio nocturno de reglas (informe cada mañana)

Cada noche (00:17 en España, nada más cerrar la bolsa) el workflow **Estudio nocturno de reglas** ejecuta `tools/estudio-nocturno.mjs`:

- Descarga ~2 años de velas de 1 h de Yahoo de las 25 empresas y SPY (y EUR/USD para pasar a euros).
- Simula el motor real del bot: ruptura con velas cerradas, filtro de tendencia EMA21 y de SPY, stop por ATR con tope, tamaño por riesgo, break-even y seguimiento, objetivo en R, máximo de velas, señal bajista, freno diario y pausa tras stop. Usa `evaluateExit` del propio worker y comprueba que sus rupturas coinciden con `evaluateBreakout`.
- Parte de la configuración que tiene el bot en `state.json` y prueba unas 2.000 combinaciones: cada regla por separado, combinaciones al azar y afinado de las mejores. También prueba reglas que aún no están en el bot (no comprar con la primera vela del día, no comprar en la última media hora, ATR mínimo, vender todo al cierre).
- Para no engañarse con el azar elige con los primeros 3/4 del histórico y solo propone lo que **también** mejora en el último 1/4 (y en sus dos mitades) sin aumentar la caída máxima.
- Añade el resumen de las operaciones reales del diario de las últimas 36 h.

**Ajuste automático (últimos 6 meses):** con `--aplicar` (el workflow lo usa) el estudio también cambia solo las reglas del bot en `worker/reglas-estudio.json`, que el worker lee en cada ciclo. Elige con los 4 primeros meses de los últimos 6 y comprueba con los 2 últimos. Frenos: como mucho 3 reglas cambiadas por noche, mejora mínima de 5 € en los 2 últimos meses sin que la caída máxima suba más de un 10%, no puede empeorar más de 30 € en los casi 3 años, riesgo por operación como mucho 1%, el freno diario nunca se quita y, si en real se pierde más del 3% del capital desde el último cambio (con 4 operaciones o más), vuelve a las reglas anteriores. Para que deje de cambiar reglas solo: `"ajusteAutomatico": false` en ese fichero; para volver a las del perfil: `"activo": false`.

El informe queda en `estudio/ultimo.md` (y una copia por día, `estudio/AAAA-MM-DD.md`, más `estudio/ultimo.json`). **No cambia la configuración del bot**: los cambios se aplican a mano después de revisarlos. Para probarlo en local: `node tools/estudio-nocturno.mjs --download` (o `--synthetic` para una prueba sin internet, sin valor para decidir).

# Reiniciar la cartera con otro capital

`worker/reinicio.json` guarda el capital base. Al cambiar su `id` (y `capital`), en el primer ciclo con la bolsa abierta el bot vende lo que tenga (motivo `REINICIO`), pone la caja en ese capital y sigue desde cero. El diario y las operaciones anteriores se conservan; la app cuenta el resultado desde el reinicio. El estudio nocturno simula con el mismo capital.

Las reglas de la lista `fijas` de `worker/reglas-estudio.json` están puestas a mano y el ajuste automático no las cambia. Ahora son el riesgo por operación (2%: con 300 € y el 0,5% anterior no se compraba nada), la caja por posición (60%) y el importe mínimo (25 €), para que el bot use casi todo el capital y reinvierta lo ganado.

# Diario de operaciones (por qué se compra y por qué se vende)

El worker guarda cada operación en `worker/data/` para poder ajustar la estrategia con datos reales:

- **`diario_operaciones.csv`**: una fila por operación cerrada, lista para abrir en Excel (separador `;`, coma decimal). Incluye hora de compra y venta (España), horas, velas y noches en cartera, precios, resultado en €, % y en R (1R = lo arriesgado hasta el stop inicial), por qué se compró (ruptura, puntuación, sesgo de noticias, minutos desde la apertura, distancia sobre la EMA21, volatilidad, estado de SPY), por qué se vendió (stop, hueco, break-even, seguimiento, objetivo, tiempo, señal bajista), lo máximo que fue a favor y en contra, y un diagnóstico automático (p. ej. «nunca fue a favor», «llegó a +1R y volvió», «compra en la última hora»).
- **`diario_operaciones.jsonl`**: el detalle completo, una línea por evento: `COMPRA` (con la foto del mercado y los parámetros del perfil), `VENTA` y `SEÑAL_DESCARTADA` (compras que frenó un filtro: tendencia, mercado, pausa tras stop, freno diario, cupo lleno o falta de saldo), para ver si los filtros evitan pérdidas o quitan ganancias.
- **`resumen_operaciones.md`**: se rehace en cada venta con aciertos, resultado y R medio, desglosados por motivo de venta, empresa, hora de compra, sesgo de noticias, distancia a la EMA21, puntuación y noches en cartera.

En la pestaña **Contexto (Gemini)** de la app aparece además «Qué hemos comprado y vendido, y por qué»: cada compra y venta explicada en palabras sencillas (qué ha pasado, por qué, cuánto tiempo la hemos tenido y cuánto se ha ganado o perdido). La redacta Gemini con los datos reales de la operación; sin `GEMINI_API_KEY` o si falla, se usa un texto local equivalente. Se guardan las 40 últimas en `state.tradeExplanations` y cada una queda también en el diario como evento `EXPLICACION`.

La primera vez se vuelcan también las operaciones ya cerradas de `user_ledger.json` (con la información que tenían, marcadas `importadoDeHistorial`). Si guardar el diario falla, el worker sigue operando y lo avisa con `[JOURNAL_ERR]` en el registro.

# IslaritosFinantials v3.4 — Menos pérdidas y 25 empresas

1. **Solo velas cerradas para entrar:** la ruptura se calcula con velas de 1h ya terminadas (la de las 15:30 ET dura 30 min). Los stops sí se vigilan con la vela en curso.
2. **Filtro de tendencia:** solo se compra si el cierre supera su EMA21 y SPY está por encima de la suya (`trendFilter`, variable `TREND_FILTER=false` para desactivarlo).
3. **Stop por volatilidad y tamaño por riesgo:** stop a `stopAtrMult` ATR(14), nunca más ancho que `stopLossPct`; el tamaño hace que saltar el stop cueste como mucho `riskPerTradePct` del capital; objetivo a `takeProfitR` veces el riesgo.
4. **Protección de lo ganado:** al ganar 1R el stop pasa a precio de entrada y luego sigue al máximo a `trailAtrMult` ATR.
5. **Freno diario y pausa tras stop:** sin entradas nuevas si lo cerrado hoy pierde más de `maxDailyLossPct`; tras un stop no se vuelve a la misma empresa en `cooldownHours`.
6. **Huecos:** si la vela abre por debajo del stop, la venta se apunta a la apertura (precio real), no al stop.
7. **25 empresas:** se añaden AVGO, LLY, WMT, MA, COST, ORCL, HD, BAC, KO y CRM (la lista guardada se amplía una vez, `watchlistVersion: 2`). El ciclo pasa a 15 min para no superar las 800 consultas/día de Twelve Data (25 × 26 = 650). Si tienes la variable de repositorio `LOOP_INTERVAL_MIN` en 10, cámbiala a 15.

| Perfil | Riesgo/op. | Stop | Objetivo | Seguimiento | Freno diario | Pausa |
|---|---|---|---|---|---|---|
| Conservador | 0,5% | 1,5 ATR (máx 2%) | 2R | 1,5 ATR | 1,5% | 24 h |
| Moderado | 1% | 1,5 ATR (máx 3,5%) | 2R | 2 ATR | 2% | 24 h |
| Agresivo | 1,5% | 2 ATR (máx 5%) | 2,5R | 2,5 ATR | 3% | 12 h |

# Bot en el PC de casa

Además de GitHub Actions, el bot puede correr en tu PC con Windows, igual que CryptoTrading. `worker/pc-loop.mjs` hace lo mismo que `worker/loop.sh`, pero sin el límite de 6 h ni los retrasos del cron:

- Durante la sesión regular de EE. UU. ejecuta `worker/run.js` cada `LOOP_INTERVAL_MIN` minutos (15 por defecto). Con el mercado cerrado duerme hasta la apertura.
- Antes de cada ciclo trae `main` y después sube `state.json`, `logs.json` y `worker/data/` a `main`, así la PWA y el visor siguen viendo el estado como hasta ahora.
- **Turno con GitHub Actions:** tras cada ciclo deja su marca en `worker/data/runner.json`. Mientras sea reciente (25 min o dos intervalos del PC), el workflow omite sus ciclos y queda de respaldo, para no operar dos veces ni gastar el doble de consultas. Si el PC se apaga, GitHub vuelve a operar solo.
- Si al traer `main` cambia el propio bucle, se reinicia con el código nuevo.
- Claves en `local/config.env` (fuera de git), con los mismos nombres que los secrets del workflow. Registro en `local/pc-loop.log`.

- **Solo cuenta un ciclo que analiza de verdad:** la marca guarda `lastCycleAt` únicamente cuando `worker/run.js` termina el ciclo y trae datos de internet. Si el PC solo "marca turno" (como el 17-12-2026, cuando en Windows el ciclo no hacía nada) o se queda sin datos, `lastResult` pasa a `sin_ciclo`, `error` o `sin_datos` y GitHub Actions toma el relevo a los 25-35 min.

## Estado del bot en la app

Arriba del Panel en Vivo (y en la cabecera de todas las pestañas) hay un semáforo que se actualiza cada minuto:

- 🟢 **Bot conectado y trabajando:** último ciclo hace poco y con datos reales (cuántas empresas, de qué fuente y la vela más reciente).
- 🟡 **Retrasado / analizando / esperando el primer ciclo.**
- 🔴 **Parado con la bolsa abierta**, **sin datos de internet** o **app sin conexión con el bot**, con el motivo (p. ej. el error del PC).
- ⚪ **Bolsa cerrada:** el bot espera; se muestra el último ciclo.

Lo alimentan `worker/data/bot_status.json` (lo escribe `worker/run.js` en cada ciclo, sea en el PC o en GitHub) y `worker/data/runner.json` (estado del PC).

## Vigilante del PC y avisos por WhatsApp

`worker/pc-watchdog.mjs` se ejecuta cada 5 minutos con el Programador de tareas de Windows: arranca el bot si no está en marcha (reinicio, corte de luz o de red), lo reinicia si se cuelga y, con la bolsa abierta, avisa si no hace ciclos o no trae datos de internet. Avisa también cuando vuelve internet y cuando se resuelve un problema, y una vez al día manda "bot trabajando con datos reales" con el primer ciclo bueno.

Los avisos van por WhatsApp con [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/) (gratis; no hace falta instalar WhatsApp en el PC: se envían a tu móvil) y/o por Telegram:

1. Agrega el número de CallMeBot a tus contactos y mándale por WhatsApp `I allow callmebot to send me messages`. Te responde con tu apikey.
2. En `local/config.env` pon `WHATSAPP_PHONE=+34...` y `CALLMEBOT_APIKEY=...` (o `TG_BOT_TOKEN` y `TG_CHAT_ID`).
3. `powershell -ExecutionPolicy Bypass -File scripts\windows\install-watchdog.ps1` (instala la tarea y manda un mensaje de prueba).

**Chequeo en la nube** (`.github/workflows/bot-health.yml` + `worker/health-check.mjs`): cada 10 min con la bolsa abierta, GitHub mira en `main` si hay ciclos reales en los últimos 40 min y con datos; si no, avisa. No depende del PC, así que también avisa si el PC está apagado. Necesita los secrets `WHATSAPP_PHONE` y `CALLMEBOT_APIKEY` (o los de Telegram, que ya existen).

Prueba de aviso: `node worker\notify.mjs "hola"`. Registro: `local\watchdog.log`. Quitarlo: `schtasks /Delete /TN Islaritos-vigilante /F`.
Para que el PC vuelva solo tras un corte de luz: en la BIOS, "Restore on AC power loss"; y en Windows, inicio de sesión automático (`netplwiz`).

Instalación en Windows (sin administrador). Hace falta Node.js 20+ y Git (`winget install OpenJS.NodeJS.LTS` y `winget install Git.Git`):

```
git clone https://github.com/pgop83-cell/Trading-Islaritos.git
cd Trading-Islaritos
powershell -ExecutionPolicy Bypass -File scripts\windows\install.ps1   # claves, permiso de Git, arranque al iniciar sesión
wscript scripts\windows\start-hidden.vbs                                  # arrancar ahora sin ventana
scripts\windows\pause-bot.cmd  /  scripts\windows\resume-bot.cmd           # pausar y reanudar
powershell -ExecutionPolicy Bypass -File scripts\windows\stop-bot.ps1    # pararlo
powershell -ExecutionPolicy Bypass -File scripts\windows\install-watchdog.ps1  # vigilante + avisos por WhatsApp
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
