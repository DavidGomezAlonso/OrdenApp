# Información que falta o que conviene revisar

Este archivo NO se publica en el chat (el generador ignora todo lo que empieza por `_`).
El asistente solo sabe lo que está en `kb/es` y `kb/en`. Cuando tengas algo de esta lista,
añádelo como una sección `## ...` en los dos idiomas.

## Pendiente
- Enlace de descarga (ahora dice «próximamente»). Cuando exista, ponlo en «Dónde descargar OrdenApp».
- Precio exacto (ahora dice solo «pago único»).
- Contacto o soporte para dudas que el asistente no sepa responder
  (también se puede poner en el script: data-contacto="…").

## Revisar si cambia algo en la app
- «Cómo instalar OrdenApp» habla del aviso «Windows protegió su PC». Si firmas el instalador,
  quita ese paso.
- Formatos: sacados de imagenes.rs (JPG, PNG, TIFF, WEBP, HEIC) y videos.rs (MP4, MOV, AVI, MKV…).
  Las HEIC solo funcionan si el instalador se crea con «--features heic».
- Windows 10 y 11: WebView2 ya no se actualiza en Windows 7 ni 8/8.1, y Tauri 2.12 dejó de dar
  soporte oficial a Windows 7. Mac y Linux: «próximamente».
- Internet: mapas (OpenStreetMap), la opción «Buscar los lugares con internet» (viene desmarcada)
  y «Usar mi ubicación». Las fotos nunca se envían.
- No hay botón para deshacer una ordenación.
