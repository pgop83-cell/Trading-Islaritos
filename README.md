# IslaritosFinantials v1.9.4 — Plan Inteligente 800 Consultas/Día + Control Anti-Límite 8/min

## Novedades de la versión v1.9.4 (Solo Código — Persistencia Intacta)

1. **Plan Programado Inteligente en Sesión EE.UU. (`.github/workflows/hourly-worker.yml`):**
   - **47 pasadas diarias** de lunes a viernes repartidas según la actividad de Wall Street (~705 créditos/día para 15 empresas, dejando ~95 de margen bajo el límite gratuito de 800/día):
     - **15:00 – 15:30 CET:** cada 15 min (pre-apertura).
     - **15:30 – 17:30 CET:** cada 5 min (apertura de Wall Street).
     - **17:30 – 20:30 CET:** cada 15 min (mediodía).
     - **20:30 – 22:00 CET:** cada 10 min (cierre de sesión).
2. **Control Anti-Bloqueo 8 Peticiones/Minuto (`worker/run.js`):**
   - El worker lanza las primeras **7 empresas**, hace una pausa automática de **65 segundos** y lanza las siguientes **7**, evitando caer en Yahoo Finance por superar el límite de 8 créditos/minuto de Twelve Data.
   - Además, cuando ya existen velas guardadas en caché (`>= 26`), solo solicita las **4 velas más recientes** (`outputsize=4`) y las fusiona con el histórico.
3. **Actualización sin parar el worker:**
   - Gracias a `concurrency: group: islaritos-worker-state` y `git pull --rebase` en el workflow, puedes subir los archivos del ZIP directamente sin detener el worker ni perder tus posiciones abiertas (`state.json`, `logs.json`, `company_history.json`, `user_ledger.json`).
