# MasterRec 1.7 · Continuación de Broadcast y TikTok

**Primer paso del siguiente chat.** Leer [AGENTS.md](AGENTS.md), [README](README.md), [instrucciones de Broadcast](apps/broadcast/AGENTS.md), [README de Broadcast](apps/broadcast/README.md) y [Realización](apps/broadcast/REALIZACION.md). Revisar `git status -sb` y `git log -5 --oneline`. La rama de trabajo es `codex/masterrec-1-7`. La base anterior a esta entrega es `c676def`. Para localizar esta entrega usar `git log -1 --diff-filter=A -- HANDOFF-MASTERREC-1.7.md`.

**Prioridad inmediata.** Comprobar en la PS5 real el arranque de la grabación doble con la ventana clásica activa. El último ajuste se probó con vídeo sintético. Reiniciar MasterRec por completo antes de validarlo cuando el operador haya terminado cualquier grabación o directo. El servidor carga módulos web al iniciar.

## Flujo del operador

- Windows, escena PS5 con capturadora USB, avatar y widgets abajo, vertical 1080 × 1920 a 30 FPS. El operador escucha el juego, música y efectos por MasterRec. Verificar que siga oyendo la PS5 al reconectar. Existe la acción **Recuperar audio**.
- Normalmente MasterRec solo abre **TikTok sin bordes**. LIVE Studio captura la ventana **powershell.exe — MasterRec - TikTok 9x16**. Es la opción recomendada. Configurar el audio aparte. La cámara virtual no aparecía en LIVE Studio en este equipo.
- Para ensayos mantener **Go LIVE apagado**, sin destinos reales. Comprobar el juego en movimiento, el avatar y el borde inferior en la vista previa. No alterar escenas, perfiles, recursos, claves ni grabaciones. Usar perfiles temporales y señales sintéticas para las pruebas automatizadas. No publicar cambios posteriores sin petición.
- Para aislar el problema, usar la misma fuente, tamaño de vista previa y disposición en cada pasada. El operador ya había quitado cámara y texto y ocultado alertas y clasificación en LIVE Studio. No borrar más fuentes.

## Qué cambió

- `web/studio.mjs`, `web/video-profile.mjs` y `web/clip-watch.mjs` en Broadcast coordinan la composición limpia, el reloj, el coste de las vistas del editor y los intervalos antes y después de grabar un clip. Preservar la composición compartida, la independencia por formato y el programa retenido.
- `web/local-recorder.mjs` prepara H.264 con un cuadro negro y conecta el audio al grabar. Con el proyector abierto se prepara la salida vertical. Ahora, si ambas salidas son de grabación local, se prepara también la horizontal antes de arrancar los relojes, aprovechando la cuenta atrás si está activa. Las transmisiones y salidas individuales conservan su arranque independiente.
- **TikTok GPU · Beta** con clic normal presenta imágenes completas mediante ImageBitmap y bitmaprenderer sin recompresión intermedia. En LIVE Studio elegir **powershell.exe — MasterRec - TikTok GPU Directo**. El rendimiento depende de Edge y Windows.
- **Mayús + clic** conserva **ffplay.exe — MasterRec - TikTok GPU**. Usa WebCodecs, Matroska local y Direct3D 11. Ver `web/gpu-window.mjs`, `gpu-projector.mjs`, `server.mjs` y `vertical-window.ps1`. Evitar volver a OpenGL sin probar la altura completa. La captura quedaba negra por debajo del monitor y desaparecía el avatar. Se verificó la corrección con patrón sintético a 720 y 1080 y confirmación visual del operador.
- `stream-diagnostics.mjs`, `web/diagnostics.mjs` y `broadcast-log.mjs` separan entrada, composición, presentación y análisis de archivos. Las entregas a FFplay y los repintados estimados no demuestran que Windows o TikTok hayan mostrado cada imagen.

## Evidencia real disponible

Pruebas locales con movimiento de PS5 y LIVE Studio abierto. En la simulación se añadió NVENC H.264 a 7700 kb/s y un receptor RTMP exclusivamente en 127.0.0.1. Las cifras son cambios visibles por segundo en la zona del juego. No equivalen a una medición de la audiencia.

| Salida | Ventana MasterRec | Vista previa de LIVE Studio | Pausas de al menos 100 ms en la vista previa por minuto |
| --- | ---: | ---: | ---: |
| FFplay Direct3D 11 | 27,43 | 25,41 | 35 |
| GPU Directo | 29,89 | 29,16–29,27 | 5–6 |
| Clásica | 29,92 | 29,33–29,53 | 3–6 |

En las pruebas de un minuto llegaron 1800 cuadros con un intervalo máximo entre marcas de 34 ms. FFmpeg informó un error de E/S al cerrar el receptor. Se hizo una segunda pasada con menos carga de medición. Los comandos ad hoc de comparación entre aplicaciones no forman parte de las pruebas del repositorio. El comprobador de ventana incluido solo mide MasterRec.

Sin codificación adicional, con la clásica y LIVE Studio al frente se midieron 29,96 y 29,25 cambios/s respectivamente. Algunas pausas de la vista previa coincidieron con múltiplos de cinco segundos aunque la ventana siguió cambiando. Los picos de CPU de TikTok quedaron desplazados unos dos segundos. No atribuirles la causa. Otras pausas sí se vieron en ambas ventanas.

Referencias privadas del equipo del operador, solo para consulta local autorizada. No incluir vídeos ni registros en Git. Analizar solo vídeo sin audio, sin modificar originales.

- `apps/broadcast/recordings/2026-12-24T03-09-19-737Z-bbc75831_vertical_raw.mkv` y su pareja `2026-12-24T03-09-20-240Z-4079ff36_horizontal_raw.mkv`. Antes del último ajuste, al iniciar ambas grabaciones se midieron unos 400 ms en ambas ventanas y unos 430 ms de imagen casi fija en la zona del juego del archivo vertical.
- `%USERPROFILE%\Videos\Record_2026-12-23-22-11-09.mkv` de LIVE Studio. H.264, 1080 × 1920, 3587 cuadros, unos 119,6 s. Único salto entre marcas superior a 50 ms al final. En los primeros 110 s hubo dos intervalos de unos 100 ms con muy poco movimiento. No se reprodujo el patrón regular de cinco segundos. Los últimos segundos coincidieron con carga de pruebas adicional. Una imagen casi fija puede ser parte del juego.
- `apps/broadcast/logs/broadcast.log` usa UTC. La hora local del ensayo era UTC−5. Las grabaciones de ambas aplicaciones corresponden a pasadas distintas.

## Verificación desde la raíz

Usar Node 24 y, para integración, Windows, Edge, Playwright y las herramientas FFmpeg locales de Potaje Clipper. Si Playwright está fuera del proyecto, indicar su ruta en PLAYWRIGHT_PATH. Ejecutar las pruebas de carga por separado. Las pruebas de navegador abren ventanas de ensayo y generan archivos temporales.

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --instant
node apps/broadcast/tests/diagnostics-browser.mjs --clip
node apps/broadcast/tests/diagnostics-browser.mjs --window-only
node apps/broadcast/tests/diagnostics-browser.mjs --direct --window-only
node apps/broadcast/tests/diagnostics-browser.mjs --gpu --window-only
node apps/broadcast/tests/gpu-bounds.mjs
git diff --check
```

Con la ventana clásica real ya abierta, los siguientes comandos miden solo esa ventana. El segundo añade carga local de codificación sin red ni archivo. Para GPU Directo añadir `--gpu-direct`. El argumento `direct` designa el modo de muestreo, no selecciona la ventana beta.

```powershell
node apps/broadcast/tests/projector-live-check.mjs 60 baseline
node apps/broadcast/tests/projector-live-check.mjs 60 direct --7700 --sample
```

Pasaron 106 pruebas unitarias. Tras el ajuste dual, con cuenta atrás los primeros 2,2 s tuvieron intervalos máximos de 41 y 42 ms. Sin pausas de 100 ms en archivos ni ventana en esa muestra. Con inicio inmediato los máximos iniciales fueron 44 y 45 ms. Hubo después una pausa horizontal de 108 ms y una de 150 ms en una captura de Windows marcada incompleta. Repetir sin análisis de archivos ni otras cargas simultáneas.

## Siguiente sesión

1. Confirmar que se usa la versión nueva. Medir 60 s de clásica sola, luego clips repetidos y por separado grabación dual con y sin cuenta atrás. Comparar los primeros tres segundos, la entrada USB, composición, ventana, vista previa y archivo. Si la entrada cae, investigar dispositivo y controlador antes de cambiar el reloj de dibujo.
2. Repetir una grabación local de LIVE Studio con movimiento continuo sin grabación de MasterRec. Hacer una prueba de estabilidad de 15–30 min. No usar el escritorio completo. Si se comparan ambas ventanas, usar capturas independientes. Combinar ambas en una sola captura introdujo repeticiones artificiales. Excluir avatar y texto al comparar el juego. No confundir marcas regulares con movimiento real.
3. Objetivos propuestos para movimiento continuo: 30 FPS, menos del 1 % de imágenes repetidas, sin pausas perceptibles al iniciar o detener clips y sin pérdida de audio, avatar o widgets. La beta aún no supera a la clásica. No se ha demostrado la eliminación de todos los tirones ni la calidad recibida en un LIVE real.
4. Después, revisar chat y TTS bajo carga, reconexión de audio, horizontal y vertical independientes, programa retenido, episodios e intros. Para los antecedentes del editor consultar [el handoff de noticiero](apps/broadcast/NOTICIERO-HANDOFF.md). Mantener las funcionalidades existentes.
