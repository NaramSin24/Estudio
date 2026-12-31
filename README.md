# Estudio

Entorno de estudio: apuntes por asignatura, Pomodoro, tareas, agenda, horario, tarjetas de repaso y calculadora PAU.
Funciona sin conexión y se instala como app (Chromebook, Android, iPhone).

## Instalar
Abrir la web en Chrome y pulsar el icono "Instalar" de la barra de direcciones.

## Google Drive (una sola vez)
1. En https://console.cloud.google.com crear un proyecto.
2. Activar "Google Drive API".
3. Pantalla de consentimiento (Google Auth Platform): tipo externo; permiso `.../auth/drive.file`; publicar la app.
4. Crear un cliente OAuth de tipo "Aplicación web" con el origen `https://naramsin24.github.io`.
5. Poner el identificador de cliente en `js/config.js` y subir `VERSION` en `sw.js`.

La app solo puede ver los archivos que ella misma crea en Drive.

## Créditos
Letra de la firma: Dancing Script (OFL, ver `fonts/LICENSE`).
Visor PDF: [pdf.js](https://github.com/mozilla/pdf.js) (Apache 2.0, ver `vendor/LICENSE`).
