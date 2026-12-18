# FP Studio · Plataforma (frontend web)

Frontend estático del **Sistema Studio** publicado en GitHub Pages. Es la misma interfaz que la Web App de
Google Apps Script, desacoplada: los datos siguen en la misma hoja de Google Sheets y la misma carpeta de
Google Drive, y se leen y escriben a través de la **API JSON de Apps Script** (`doPost`, acción `api`).

- URL: https://serviciosfixint-beep.github.io/sistema-fpstudio/
- Instalable como app (PWA) en Android, iPhone/iPad y computadoras.
- La Web App clásica de Apps Script sigue funcionando en paralelo.

## Estructura

| Archivo | Qué es |
|---|---|
| `index.html` | Landing, login y panel (generado desde Index + Dashboard) |
| `css/estilos.css` | Estilos (generado desde Styles) |
| `js/app.js` | Lógica de la interfaz (generado desde Script; `gr()` usa la API) |
| `js/config.js` | **URL de la API** (`/exec` de la implementación de Apps Script) |
| `js/api.js` | Cliente de la API (POST `text/plain`, sin consulta previa de CORS) |
| `js/instalar.js` | Botón «Instalar app» (Chrome/Edge/Android) y guía para iPhone/iPad |
| `js/arranque.js` | Carga la configuración pública, luego la app; registra el service worker |
| `sw.js`, `manifest.webmanifest`, `iconos/` | App instalable (PWA) |

## Actualizar

1. Cambios de **servidor** (Código.gs): pegar en Apps Script → Implementar → Gestionar implementaciones →
   editar la implementación activa → *Nueva versión*. La URL `/exec` no cambia.
2. Cambios de **interfaz**: se regeneran estos archivos desde Index/Styles/Dashboard/Script con la herramienta `construir.js` y se suben al repo.
   GitHub Pages publica en ~1 minuto.
