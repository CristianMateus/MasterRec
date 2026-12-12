# Trabajar en Broadcast

Lee README.md y REALIZACION.md. El operador debe poder cambiar de escena mientras juega, sin cortar ni duplicar capturas. Prioriza continuidad del programa, baja latencia, privacidad y recuperación de perfiles.

## Mapa

- server.mjs sirve los módulos permitidos y coordina FFmpeg. Registra explícitamente cada módulo web en assets. Respeta el enlace local, token, rutas y validaciones de origen existentes.
- web/studio.mjs gestiona escenas, fuentes compartidas, mezclador, programa retenido y reloj de 30 fps. La vista previa, grabación, streaming, ventana y cámara virtual deben recibir la misma composición limpia. No dibujes controles de edición en el programa.
- web/motion.mjs contiene composición y geometría. web/sequences.mjs contiene pasos y plantillas. web/direction.mjs coordina la reproducción. web/desk.mjs organiza las vistas de Realización y web/cue-editor.mjs edita datos. web/stream-tools.mjs es dueño de la ruleta y encuesta. web/soundboard.mjs comparte un único registro global de atajos.
- web/project-store.mjs guarda datos locales. Conserva compatibilidad con proyectos sin direction ni box.motion. Guarda solo configuración serializable e identificadores de biblioteca. No guardes nodos, resultados transitorios, claves en claro ni capturas.
- web/capture-restart.mjs gestiona la reapertura manual. Una pista USB puede quedar congelada aunque indique live. Pide pistas nuevas, descarta respuestas tardías y conserva las salidas de canvas y audio. Prueba con `node --test apps/broadcast/tests/capture-restart.test.mjs` y la integración de Edge descrita en REALIZACION.md.

## Invariantes

1. Evalúa por separado pertenencia a escena, inclusión, visibilidad y existencia de programa retenido. No presupongas que ambas salidas están activas o comparten encuadre. El modo off no equivale a excluir el formato.
2. Avanza el tiempo una vez por ciclo de producción. El dibujo puede repetirse para varias salidas y vistas. No dispares sonido, azar, cambios de escena ni eventos desde el dibujo. Evita crear superficies completas por fotograma.
3. Reutiliza identificadores de fuentes y conexiones. Aísla temporales de geometría, deshacer y audio persistente. Respeta la mezcla por salida, los dispositivos compartidos y el monitor. Libera recursos al cancelar y evita reanudar tareas asíncronas obsoletas.
4. Mantén el camino de composición ordinario sin efectos. Evita interrumpir drawFrame si falla un efecto. Protege cada transformación de canvas con save y restore.
5. No inicies instalaciones, publicaciones ni transmisiones reales durante las pruebas. Ejecuta las verificaciones de REALIZACION.md. Comprueba horizontal, vertical, ambas y un programa retenido. Indica qué hardware o plataformas quedaron sin verificar.
