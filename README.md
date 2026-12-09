# HourlyPWA v1.5.2 — Pestaña Independiente de Ajustes y Token Cifrado por Perfil

Novedades de v1.5.2:
1. **Pestaña independiente para Ajustes (`Panel / Cotización` vs `Ajustes y Worker`):** separa toda la configuración de estrategia, watchlist, arranque/parada y permisos en su propia pestaña para operar y configurar sin distracciones.
2. **Token de GitHub cifrado (AES-GCM 256) y vinculado al perfil del usuario:** al guardar el token dentro de tu perfil (`Giggo`, `Fertxu` o `Socio 3`), se cifra con Web Crypto API (PBKDF2 + AES-GCM) derivado de las credenciales del usuario y se almacena en su perfil local, descifrándose automáticamente solo al iniciar sesión en ese perfil.
3. **Actualización sin perder datos:** sobrescribe `index.html`, `manifest.json` y `sw.js`, manteniendo intactos `worker/data/state.json` y `worker/data/logs.json`.
