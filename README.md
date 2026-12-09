# IslaritosFinantials v1.5.5 — Comprobación de Versión en Pantalla de Acceso

Novedades en `index.html`, `manifest.json` y `sw.js`:
1. **Revisión única al mostrar la pantalla de usuario y contraseña:** consulta una sola vez el `index.html` de la rama `main` en GitHub (`raw.githubusercontent.com`) para comparar la versión que va a arrancar (`v1.5.5`) con la publicada en el servidor.
2. **Botones `Actualizar` y `Limpiar caché`:** si la versión del servidor es distinta, aparecen ambos botones justo en la ventana de acceso para limpiar cachés/Service Worker y recargar limpiamente antes de iniciar sesión.
