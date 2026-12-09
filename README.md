# Intraday Hourly PWA — US Market (v1.0.0)

Aplicación Web Progresiva (PWA) privada para operar en simulación (*Paper Trading*) sobre el mercado de Estados Unidos (`America/New_York`) en velas horarias (`1h` / `2h`), con almacenamiento 100 % local en cada dispositivo.

## Archivos incluidos en la v1.0.0
- `index.html`: Aplicación completa con los 7 bloques (datos/reloj EE. UU. con switch Twelve Data / Alpaca, motor de 3 perfiles, gestión de riesgo con *Kill Switch*, simulador *Paper Trading* con base inicial de **1.000 €**, *Journal* y curva de capital, acceso local por usuario y log persistente copiable).
- `manifest.json`: Configuración PWA instalable en móvil y escritorio.
- `sw.js`: *Service Worker* para caché de recursos estáticos y funcionamiento como PWA.

## Cómo subirlo a GitHub Pages
1. Crea un repositorio en GitHub (público o privado según tu plan).
2. Sube los archivos `index.html`, `manifest.json` y `sw.js` (y este `README.md` si lo deseas) a la raíz del repositorio.
3. En **Settings -> Pages**, selecciona la rama principal (`main` / `master`) y carpeta `/ (root)`.
4. Abre la URL de GitHub Pages desde tu móvil o PC e instala la PWA en la pantalla de inicio.

## Usuarios iniciales configurados en local
- **Giggo** (`050283`)
- **Fertxu** (`123456`)
- **Socio 3** (nombre y clave editables desde los ajustes en el dispositivo)
