# MasterRec 1.8 · Plan por sesiones

## S00 · Consolidación previa a Directo · 31/12/2026

Base local y remota `668e48d` en `codex/masterrec-1-7`. Había 66 archivos modificados y 76 nuevos. Se separaron Windows, Avatar, captura, chat, audio, plaza, integración y documentación. Se excluyeron las comparativas locales y se anonimizaron cuentas y una referencia privada. La autorización de publicación cubre S00.

Node 24.22.3 y Edge con perfiles temporales. Pasaron las 171 pruebas de `node --test "apps/broadcast/tests/*.test.mjs" apps/avatar-screen/accessories.test.mjs apps/avatar-screen/likes.test.mjs apps/avatar-screen/transformations.test.mjs`. También pasaron `node apps/avatar-screen/preview.test.mjs`, `node apps/avatar-screen/cats.test.mjs`, `node apps/avatar-screen/forms-browser.mjs` y `node apps/broadcast/tests/avatar-browser.mjs`. Se verificaron WebRTC H/V, reacciones, reconexión y panel externo. Sin cámara, capturadora física ni canales reales.

Rama `codex/masterrec-1-7`, referencia `b62f9f6`. Git estaba limpio al iniciar.

## Objetivo y forma de trabajo

La prioridad es el programa vertical de 1080 × 1920 a 30 FPS, capturado como ventana por TikTok LIVE Studio. El motor clásico sigue disponible como respaldo. Preservar escenas, perfiles, recursos, grabaciones, aplicaciones independientes y el control de las salidas horizontal y vertical.

El Tech Lead coordina el alcance, asigna tareas independientes y revisa los resultados. Performance mide el estado inicial y el resultado. Native revisa captura y presentación de Windows y desarrolla los prototipos. QA reproduce los ensayos y comprueba las regresiones. La configuración del equipo está en [.codex](.codex/config.toml).

Aplicar SOLID, KISS y DRY mediante cambios pequeños, responsabilidades claras y reutilización de la lógica y los contratos existentes. Por cada optimización, acordar una métrica, medir antes y después con el mismo escenario y ejecutar los ensayos de carga de uno en uno. Registrar aquí al terminar cada sesión el cambio, los comandos, los resultados comparables, las regresiones y el hardware pendiente. Mantener privadas las capturas, los registros, los perfiles, las claves y los modelos. Usar fuentes sintéticas y perfiles temporales en la automatización. Nunca iniciar un LIVE real ni publicar cambios sin autorización.

## Uso de agentes y cuota

El Tech Lead trabaja solo por defecto. Ejecuta directamente las pruebas conocidas, registra las métricas y reutiliza los resultados válidos. Delega cuando haya una pregunta concreta que requiera la especialidad. Asigna un único responsable por pregunta, comparte solo el contexto necesario y pide una conclusión breve con la evidencia. Las tres plazas son un límite de concurrencia.

| Especialista | Cuándo convocarlo |
| --- | --- |
| Software Engineer (`software_engineer`) | Un bloque independiente de lógica, integración o corrección con alcance verificable, como agrupar regalos y descartar duplicados. |
| UI/UX (`ui_ux_designer`) | Un flujo de operación o una decisión visual que requiera revisar interacción, legibilidad o encuadre, como una alerta en H y V. |
| AI Engineer (`ai_engineer`) | Evaluar pronunciación, voces, moderación o inferencia local con ejemplos comparables. Para reproducir una frase con el motor existente basta la integración habitual. |
| Performance | En S01–S03 o S07, cuando haya que diseñar una comparación, explicar un resultado ambiguo o aislar un cuello de botella. El Tech Lead puede repetir una prueba documentada. |
| Native | En S04–S05 para implementar o revisar C++, Direct3D 11 o Media Foundation. En otras sesiones, cuando la evidencia sitúe el problema en esa capa. |
| QA | Cuando un cambio o un fallo necesite reproducción independiente, o una sesión necesite verificar criterios de aceptación todavía pendientes. |

El Tech Lead, AI, Native y Performance usan GPT-6.3 Astra. Software, UI/UX y QA usan GPT-6.2 Sol. Los siete roles tienen esfuerzo medio. Superar ese nivel requiere una petición expresa del usuario. Antes de delegar, comprobar la disponibilidad del modelo en la sesión. Si falta, el Tech Lead asume la tarea. Medir el consumo y el retrabajo cuando haya datos comparables.

### Activación y control de consumo

El Tech Lead selecciona al especialista según AGENTS.md. El usuario también puede pedirlo por nombre, por ejemplo «Delega en ui_ux_designer la revisión de la tarjeta de regalos en vertical». Los roles se definen en `.codex/agents/`.

Resolver directamente cambios pequeños y pruebas conocidas. Si hace falta delegar, trabajar habitualmente con el Tech Lead y un especialista. Reservar la tercera plaza para trabajo independiente que aporte una ventaja concreta. Usar contexto nuevo para tareas autocontenidas, indicar los archivos y el criterio de cierre, y pedir resultados breves. Reutilizar el mismo hilo para correcciones. Registrar qué se delegó y si evitó retrabajo. Comparar tokens solo cuando haya métricas disponibles.

## Sesiones

| Sesión | Estado | Resultado esperado y criterio de cierre |
| --- | --- | --- |
| S01. Benchmark PS5 y TikTok sin bordes | Aprobada por el operador en LIVE. Referencia 3fdf517 | Línea base repetible con PS5 física, ventana clásica y LIVE Studio en local a 1080 × 1920/30. Medir los tramos por separado y comprobar imagen completa. |
| S08a. TikTok y voz en segundo plano | Implementada y probada en Edge. Pendientes avisos reales | Cerrar el panel, cambiar de pestaña y recargar el mismo LIVE sin perder el lector. Anunciar entradas y seguidores de forma optativa. |
| S02. Detección de congelaciones reales | Aprobada y publicada en 668e48d | Separar pausas de contenido, imágenes repetidas e interrupciones de entrega. Verificar con movimiento, quietud deliberada y congelaciones inyectadas. |
| S03. Optimización del motor actual | Aprobada por el operador. Cambios locales | Mejorar una métrica de S01 o S02 con ensayos equivalentes y conservar calidad, continuidad y grabación. |
| S04. Prototipo nativo C++ y Direct3D 11 | Pendiente | Presentador opcional con imagen completa, medición reproducible de ritmo y coste y retorno al clásico. |
| S05. Captura nativa PS5 mediante Media Foundation | Pendiente | Validar cadencia y continuidad con la capturadora física, reconexión y convivencia con las rutas actuales. |
| S06. Integración y regresiones funcionales | Pendiente | Verificar selección y respaldo, escenas y programa retenido, formatos independientes, audio, avatar, widgets y grabaciones. |
| S07. Estabilidad prolongada y grabaciones | Pendiente | Ensayos locales de 15–30 min y después una sesión prolongada. Revisar continuidad, recursos, clips, grabación dual y recuperación. |
| S08. Reconexión de extensiones | Los tres vínculos verificados juntos en Edge. Pendiente prueba del operador con las páginas reales | Los tres lectores recuperan su vínculo autorizado sin pegar otro código en el uso habitual. |
| S08b. Apertura individual de lectores | Publicada, pendiente comprobación con el navegador habitual | Cada sección permite abrir solo su página vinculada. Arrancar Broadcast no abre sitios. |
| S09. Peticiones musicales por chat | Implementada y verificada con chats simulados | TikTok y Kick añaden una entrada a la cola de peticiones por comando válido. |
| S09a. Moderación de voz | Filtro publicado y probado con datos sintéticos | Detectar ofensas fragmentadas en comentarios y nombres sin bloquear expresiones normales. |
| S10. Animación de marcas en Avatar | Pendiente | Logos animados en Avatar Studio con salida coherente y coste medido. |

## Avatar Studio · Orden de entregas visibles

**A01–A08 aprobadas.** Sigue pendiente la comprobación física opcional de TikFinity en A07. Mantener S01 como referencia de rendimiento y S10 para los logos de marca. Los efectos del personaje se prueban por separado. Cada fila termina con una demostración local que el operador puede repetir antes de pasar a la siguiente.

| Orden | Estado | Entrega | Cómo verla y comprobarla |
| --- | --- | --- | --- |
| A01 | Aprobada | Buñuelo Celestial con aureola dorada flotante y levitación suave | En **Character**, alternar entre el buñuelo actual y Celestial. Comprobar el personaje sin sofá ni fondo incorporado sobre dos fondos de escena. Verificar cara, boca y una reacción. |
| A02 | Aprobada | Alas de ángel animadas y primeros controles | Activar y quitar alas y aureola por separado mientras se mueve el personaje. Probar **Play PS5** y comprobar que las alas siguen al cuerpo y respetan las capas. |
| A03 | Aprobada | Buñuelo Celestial en la producción | Seleccionarlo en **Avatar Control Center** y en un segmento de **Episodios**. Comparar **Avatar Capture** y el enlace directo de Broadcast en horizontal y vertical. Volver al personaje anterior y comprobar escena, fondo y widgets. |
| A04 | Aprobada | Primera transformación por likes con simulador local | Fijar una meta en 100. Simular 99, 100 y 101 likes. Ver una única transformación con aura al cruzar la meta, probar el control manual y reiniciar. |
| A05 | Aprobada | Editor de accesorios y presets para todos los personajes | Mover, girar y guardar un conjunto, cambiar de personaje y regresar. Reiniciar el perfil de prueba y recuperar los ajustes de cada personaje. Activar y quitar accesorios durante el ensayo. |
| A06 | Aprobada | Cinco formas configurables y efectos originales | Cambiar las metas, asociar formas y accesorios y simular una subida que cruce varias metas. Probar modo automático, selección manual y reinicio. Comprobar el resultado en las dos salidas. |
| A07 | Aprobada · prueba física pendiente | TikFinity opcional mediante WebSocket local | Simular desconexión, reconexión y reenvío de eventos. Comprobar que el contador y los efectos no se duplican. Con TikFinity cerrado, verificar el control manual y el simulador. |
| A08 | Aprobada | Regresión, rendimiento y entrega | Comparar la misma escena con efectos apagados y encendidos, revisar continuidad del programa y publicar los resultados únicamente en la documentación local. |

### Alcance y decisiones de implementación

- **Personaje y dibujo.** Partir del buñuelo existente en [scene.mjs](apps/avatar-screen/scene.mjs). Reutilizar seguimiento facial, sincronización por voz, reacciones y reloj de dibujo. Mantener independientes el personaje y el fondo elegido. Desde A02 compartir la lógica de anclaje de alas y aureola con el futuro editor. Evitar renderizados adicionales y capturas duplicadas.
- **Accesorios.** Incluir alas, aureola, gorro y barba de Santa, gafas, moretones, cuernos, angelitos orbitando, angelito y diablito acompañantes. Cada pieza tendrá posición X/Y, escala, rotación, profundidad, animación y visibilidad propias. Anclar al movimiento del personaje. Guardar presets configurables por personaje y conservar la compatibilidad con escenas y perfiles anteriores.
- **Likes.** Metas iniciales editables de 100 para Super Saiyajin, 500 para Super Saiyajin 2, 1000 para Super Saiyajin Dios, 2500 para Super Saiyajin 4 y 5000 para transformación azul. Usar diseños originales del avatar con aura, partículas, electricidad y transición. Separar la recepción de eventos, el cálculo de metas y el dibujo. Compartir la lógica entre simulador y TikFinity. Definir y probar el comportamiento ante mensajes repetidos, saltos de contador, reinicio y reconexión.
- **Integración.** Conservar Avatar Studio independiente, los controles durante el directo y las conexiones actuales con Broadcast. Verificar las selecciones de personaje en ambas aplicaciones, los cambios de segmento, la animación base, las reacciones temporales y la opción de mantener la escena. Aplicar SOLID y KISS al ampliar los módulos actuales.

### Verificación y traspaso

Al iniciar cada entrega revisar Git y las instrucciones del repositorio, el handoff 1.7 y los README de las aplicaciones afectadas. La propuesta de parche anterior es una referencia opcional. Si falta acceso, continuar desde el código actual. Usar perfiles temporales y señales sintéticas, sin tocar perfiles privados ni grabaciones. Mantener Go LIVE apagado. No hacer commit ni push.

Desde la raíz, con Node 24, Edge y Playwright, ejecutar las pruebas que correspondan a cada entrega y completar la matriz en A08.

```powershell
node apps/avatar-screen/preview.test.mjs
node apps/broadcast/tests/avatar-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
```

Añadir pruebas unitarias para ajustes y metas y simulaciones locales de likes y reconexión a medida que se implementen. Corregir fallos y repetir los casos afectados. Medir antes y después con el protocolo de S01 a 1080 × 1920/30, misma escena y carga. Registrar cambios/s, p95, pausas ≥100 ms y uso de GPU cuando esté disponible. Distinguir los ensayos sintéticos de la validación física con PS5 y la vista previa de TikTok LIVE Studio.

Al cerrar cada entrega actualizar este plan y la documentación aplicable. Crear `HANDOFF-AVATAR-STUDIO.md` con la primera implementación y mantener allí arquitectura, avances, pruebas ejecutadas, limitaciones y pendientes.

### Registro de A01 · Buñuelo Celestial

Implementada en la rama de 1.7 sobre `b62f9f6`. El Tech Lead trabajó solo. Se reutilizaron el dibujo del buñuelo, el reloj, el seguimiento y las reacciones. La escena propietaria decide el fondo. El cuerpo flotante y el accesorio de cabeza comparten las transformaciones del avatar. Se corrigió una separación de brazo con posturas extremas. Se abrió una demostración temporal con dos fondos sintéticos. **Esperar revisión visual antes de A02.**

Pasaron `node apps/avatar-screen/preview.test.mjs`, `node apps/broadcast/tests/avatar-browser.mjs`, `node apps/broadcast/tests/direction-browser.mjs` y las 107 pruebas de `node --test apps/broadcast/tests/*.test.mjs`. Coincidieron 25 imágenes de los personajes anteriores con la referencia. La prueba de boca usó audio sintético.

En Avatar Capture 1080 × 1920/30, 60 s por personaje, se midieron 30,01 cambios/s con Terapia con Potaje y 30,00 con Celestial. Ambos dieron p95 de 33,4 ms y cero pausas ≥100 ms. En la ventana clásica sintética con enlace directo, WGC registró 29,98 y 30,03 cambios/s respectivamente durante 19,98 s, sin pausas ≥100 ms. [Handoff de Avatar Studio](HANDOFF-AVATAR-STUDIO.md) con método, comandos, GPU y limitaciones. S01 conserva prioridad y sigue pendiente de PS5 física y LIVE Studio en local.

### Registro de A02 · Alas y aureola

A01 aprobada por el operador. Celestial incorpora **Angel wings** y **Halo** independientes y persistentes. Se redujo el movimiento de reposo para acompañar el gameplay. Alas detrás del cuerpo con un ciclo de unos 6 s. La prueba de Avatar Studio cubre las cuatro combinaciones durante Play PS5. En Avatar Capture 1080 × 1920/30 se observaron 29,99 cambios/s, p95 de 33,5 ms y cero pausas ≥100 ms en 60 s. Ver [handoff](HANDOFF-AVATAR-STUDIO.md). Esperar revisión visual antes de A03. S01 sigue pendiente de hardware.

## S08–S10 · Mejoras de operación

**Orden actual.** S01 aprobada por el operador tras su prueba de LIVE y grabaciones. El commit `3fdf517` en `codex/masterrec-1-7` queda como la versión más optimizada hasta ahora según esa validación. S08, S08a, S08b, S09 y S09a se publicaron en 94fab84 con 116 pruebas unitarias aprobadas. S02 aprobada y publicada en 668e48d. S03 en verificación. Distinguir quietud deliberada, cuadros repetidos y cortes de entrega antes de optimizar el motor en S03. Pendiente comprobar en el perfil habitual la apertura individual y los avisos, las peticiones y la moderación con mensajes reales.

- **S08a. TikTok en segundo plano y voz.** Conservar la autorización durante una recarga del mismo canal y tolerar interrupciones breves. Mantener el panel cerrado y otra pestaña activa. Mostrar el estado, dejar el chat en primer lugar y poder silenciar los avisos de entradas y seguidores por separado. Validación pendiente del operador con avisos reales. Si TikTok deja de actualizar el DOM en segundo plano, evaluar como alternativa opcional el enlace local de eventos que ya usa Avatar Studio, sin duplicar mensajes ni exigirlo para usar la extensión.
- **Voz.** Revisar en un ensayo largo latencia de recepción a reproducción, errores y lecturas omitidas con las tres voces. Separar los tiempos de síntesis de las pausas configuradas. Comprobar avisos y comentarios superpuestos, nombres no pronunciables, silenciamiento inmediato y escucha privada. Conservar el arranque manual y la prioridad de lectura del operador.


- **S08. Reconexión de extensiones.** Tras la primera autorización, recordar por perfil de navegador cada vínculo de TikTok, Kick y YouTube Music y restaurarlo al recargar la pestaña, reabrir el navegador o reiniciar Broadcast. Mostrar estado, permitir desvincular cada servicio y pedir código nuevo cuando se revoque el permiso o cambie el canal autorizado. Verificar que los tres lectores coexistan y que un perfil nuevo empiece sin vínculos.
- **S08b. Apertura por servicio.** El operador elige cada lector en su sección con **Conectar automáticamente**. TikTok y Kick usan el canal vinculado. YouTube Music abre su portada. Desde el lanzador de escritorio se utiliza el navegador predeterminado de Windows. **Copiar enlace** permite elegir otro perfil. Se mantiene la reconexión de pestañas ya cargadas.
- **S09. Peticiones musicales por chat.** Aceptar `-musica:cancion:"Nombre de la canción"` en los chats de TikTok y Kick ya conectados. Usar el título entre comillas y el nombre público de quien lo pide para crear una entrada en la cola existente de **Peticiones musicales**. Rechazar títulos vacíos, evitar duplicados al reconectar y conservar la edición y moderación manuales. Probar que cada mensaje válido añada una sola petición sin iniciar reproducción y que la lectura de la cola de YouTube Music siga funcionando.
- **S10. Animación de marcas en Avatar.** Alcance inicial: logos y gráficos de marca que el operador ya usa en Avatar Studio. Añadir animaciones opcionales de entrada y salida, con previsualización y configuración por escena. Verificar que **Avatar Capture** y el enlace a Broadcast muestren el mismo efecto, que las escenas guardadas abran con su aspecto anterior y que la animación se mida a 1080 × 1920/30 antes de activarla por defecto.

## S01 · Protocolo de línea base

1. En una sesión local con Go LIVE apagado, usar una sola ventana **TikTok sin bordes** (`MasterRec - TikTok 9x16`), sin minimizar, a 1080 × 1920 y 30 FPS. Seleccionar esa ventana en LIVE Studio y comprobar las cuatro esquinas, la parte inferior, el avatar y los widgets. Mantener fijos la escena, el recorte, la escala de Windows, la vista previa, el método de captura y el recorrido del juego. Elegir una región de juego con movimiento continuo fuera de avatares, rótulos y alertas.
2. Medir por separado durante 60 segundos la ventana de MasterRec y la vista previa de LIVE Studio con el mismo recorrido y sin grabar. Registrar también entrada USB, descartes, composición e intervalos de presentación disponibles. Repetir tres veces, alternar el orden y guardar mediana y peor pasada. Evitar sondas simultáneas y análisis de archivos durante una toma.
3. Con Go LIVE apagado, repetir el recorrido grabando localmente solo en LIVE Studio, si está disponible. Analizar después solo el vídeo de una copia local. Revisar dimensiones, marcas de tiempo, cambios visibles en la región de juego e intervalos de al menos 100 ms. Medir arranque de clips y grabación dual en pasadas separadas, con y sin cuenta atrás.
4. Registrar por pasada el origen, la carga, los segundos útiles, los cambios/s, el porcentaje de repeticiones sobre una secuencia a 30 FPS cuando exista, el p95 y máximo entre cambios y las pausas observadas. Usar como objetivo inicial 30 FPS, menos del 1 % de repeticiones con movimiento continuo, bordes completos y ausencia de pausas perceptibles al iniciar o detener clips. Marcar por separado los datos ausentes, el contenido deliberadamente quieto y las pruebas incompletas.

Desde la raíz, con Node 24 y el FFmpeg local de Potaje Clipper, ejecutar estas pasadas por separado.

```powershell
node apps/broadcast/tests/projector-live-check.mjs 60 baseline
node apps/broadcast/tests/projector-live-check.mjs 60 direct --7700 --sample
```

`baseline` captura la ventana por WGC hasta 60 FPS. `direct` limita la captura y la salida a 30 FPS y añade NVENC a 7700 kb/s hacia una salida nula local. Ambos analizan el cuadro completo a 90 × 160 en las muestras y excluyen el primer segundo. Informan cambios visibles y pausas >51 ms. Las repeticiones de la muestra WGC de hasta 60 FPS y la cadencia objetivo de 30 FPS se interpretan por separado. La medida de la región de juego, las pausas ≥100 ms y la captura de LIVE Studio requieren sus propias observaciones. El comando `direct` usa la ventana clásica por defecto.

La sonda nativa de [Realización](apps/broadcast/REALIZACION.md#ventana-916-y-usuario-de-redes) comprueba la geometría y las esquinas de la clásica con un patrón sintético. Los repintados del navegador y los FPS de un archivo pueden contar imágenes repetidas. El [handoff 1.7](HANDOFF-MASTERREC-1.7.md#evidencia-real-disponible) documenta las pruebas anteriores en hardware.

## Registro de S01 · Inicio

- **Equipo.** El catálogo de la sesión admite GPT-6.3 Astra con Ultra y XHigh y GPT-6.2 Astra con High. Codex CLI 0.179.0 cargó la configuración de `.codex` con GPT-6.3 Astra Ultra para el agente principal y tres plazas de subagente. Los tres especialistas respondieron a las tareas delegadas de S01. La comprobación adicional en una sesión efímera de Codex CLI obtuvo respuesta de `performance_engineer`, `native_engineer` y `qa_engineer` cargados por nombre. El CLI avisó de que la sesión efímera carecía de transcripción al arrancar un subagente y al resolver sus hooks. Tras el reintento, respondieron los tres. Performance revisó la repetibilidad y el coste de la sonda. Native revisó las comprobaciones de tamaño y borde inferior. QA definió el alcance de la evidencia sintética y la aceptación física.
- **Pruebas unitarias.** `node --test apps/broadcast/tests/*.test.mjs` con Node 24.22.3. Pasaron 107 de 107.
- **Ventana clásica sintética.** `node apps/broadcast/tests/diagnostics-browser.mjs --window-only` con Node 24.22.3, Playwright del runtime local, Edge temporal y FFmpeg de Potaje Clipper. La ventana comprobada midió 1080 × 1920 en el navegador. La prueba registró 30,28 FPS en la entrada sintética, 30,00 FPS de composición y 29,96 repintados estimados por segundo. La captura WGC duró 19,98 s, registró 29,98 cambios/s, un intervalo máximo de 50 ms y cero pausas de 100 ms o más. No se activó ninguna salida ni se creó un MKV. Esta pasada es una referencia sintética única en el equipo actual.
- **Pendiente de S01.** En el escritorio se encontró GPU Directo y LIVE Studio abiertos. La prueba física requiere preparar la ventana clásica y asegurar que Go LIVE esté apagado. Quedan por medir la capturadora USB, la presentación clásica con PS5, la vista previa y el archivo local de LIVE Studio. Tampoco se verificó el borde inferior mediante la sonda nativa en esta pasada. Las cifras previas del handoff conservan su condición de referencia histórica.

## S01 · Geometría y cadencia de la ventana clásica

El Tech Lead ejecutó la sonda existente sin convocar especialistas. Se compiló `apps/broadcast/tests/vertical-wgc.cpp` en una carpeta temporal con MSVC x64 y se ejecutó `node apps/broadcast/tests/vertical-window.mjs` con `WGC_PROBE` apuntando al ejecutable y `TEST_SECONDS=15`. Se usaron Node 24, Playwright, Microsoft Edge con perfil temporal y el patrón sintético del ensayo.

Windows Graphics Capture confirmó 1080 × 1920 y el color esperado en las cuatro esquinas del primer cuadro, incluida la fila 1919. En 15 s recibió 899 muestras y distinguió 451 composiciones por sus marcadores (30,07/s). Los marcadores superior e inferior coincidieron en todas las muestras. El p95 fue de 33,38 ms, el máximo de 50,03 ms y hubo cero intervalos superiores a 51 ms. También pasó el cierre y la reapertura a 720 × 1280. La prueba verifica las esquinas una vez y sigue los marcadores durante la toma. La siguiente medición es la PS5 real con movimiento continuo, ventana clásica seleccionada en LIVE Studio y Go LIVE apagado.

## Registro de A03 · Avatar en producción

A02 aprobada. Se sincronizaron alas y aureola por el enlace existente y se verificó la selección de Celestial en Control Center y Episodios, con retorno al fondo y widgets anteriores. Se eliminó el segundo temporizador de captura tras observar caídas a 27 FPS. Dos pasadas de 20 s por orientación registraron 29,99–30,00 FPS en el receptor tras estabilizar el enlace. Pasaron preview.test.mjs, avatar-browser.mjs y 107 pruebas unitarias. Ver [método y límites](HANDOFF-AVATAR-STUDIO.md). Revisión visual pendiente antes de A04. S01 sigue pendiente de hardware.

## Registro de A04 · Simulador de likes

A03 aprobada. Se implementó la transformación dorada del buñuelo al cruzar 100 likes, con un único contador local, activación manual y reinicio en ambas aplicaciones. Pasaron los casos 99, 100 y 101, el salto de meta y los totales repetidos. Avatar Capture vertical con el efecto activo mantuvo 30,00 cambios/s durante 60 s sin pausas ≥100 ms. El enlace directo envió 600 cuadros por formato en 20 s. [Método y pruebas](HANDOFF-AVATAR-STUDIO.md). Esperar revisión visual antes de A05. S01 sigue pendiente de PS5 física y LIVE Studio en local.

## Registro de A05 · Editor y presets

A04 aprobada. Los seis personajes admiten diez accesorios con transformaciones, visibilidad, animación y capa independientes. El perfil temporal recuperó los presets tras cerrar y reabrir Edge. Con seis piezas y transformación activa, Avatar Capture vertical mantuvo 30,00 cambios/s y p95 de 33,4 ms en 60 s, sin pausas ≥100 ms. Pasaron las pruebas de Avatar Studio, enlace directo y 107 unitarias de Broadcast. [Método y limitaciones](HANDOFF-AVATAR-STUDIO.md). Pendiente de revisión visual antes de A06. S01 conserva prioridad de validación física.

## Registro de A06 · Cinco transformaciones

A05 aprobada. Se implementaron cinco metas configurables, accesorios y efectos por forma, selección manual y retorno al automático en el simulador y Broadcast. La pasada vertical de Azul con seis piezas dio 30,00 cambios/s, p95 de 33,5 ms y cero pausas ≥100 ms. En el enlace directo se enviaron 600 cuadros por orientación en 20 s. Pasaron las 7 pruebas de Avatar Studio, 107 de Broadcast y la integración. Se reparó el servidor antiguo en 4173 que devolvía 404 para dos módulos y se reforzó el lanzador. [Detalles y reproducción](HANDOFF-AVATAR-STUDIO.md). Esperar revisión visual para A07. S01 sigue pendiente de hardware.

## Registro de A07 · TikFinity opcional

A06 aprobada. Conexión voluntaria, reconexión automática, protección contra reenvíos y estado en Broadcast. Pasaron 9 pruebas de Avatar Studio, 107 de Broadcast y la integración. En vertical se midieron 29,99 cambios/s sin pausas ≥100 ms. El receptor registró 30,00 FPS en horizontal y 29,94 en vertical con likes sintéticos. [Pruebas y límites](HANDOFF-AVATAR-STUDIO.md). Pendientes revisión visual y validación con TikFinity Desktop. S01 mantiene prioridad física.

## Registro de A08 · 26 de diciembre de 2026

A07 aprobada. La comparación de Azul cambia aura, partículas y rayos mediante el editor. Mismo escenario dentro de cada pareja. Avatar Capture a 1080p con seis accesorios, demo y 8124 mensajes sintéticos en total. Cada tramo dura 60 s. GPU global con nvidia-smi a 1 Hz, 59 muestras por tramo. El enlace directo usa otro ensayo de 20 s por caso, con Azul, configuración estándar de accesorios y likes sintéticos. El receptor decodifica a 1280 × 720 o 720 × 1280.

| Formato | Efectos | Cambios/s | p95 ms | Máx. ms | Pausas ≥100 ms | GPU media | FPS decodificados | Descartes WebRTC |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Horizontal | Apagados | 29,99 | 33,4 | 50,0 | 0 | 28,98 % | 29,90 | 0 |
| Horizontal | Encendidos | 30,01 | 33,4 | 33,6 | 0 | 29,37 % | 29,97 | 0 |
| Vertical | Apagados | 29,96 | 33,4 | 83,3 | 0 | 29,63 % | 29,99 | 0 |
| Vertical | Encendidos | 29,99 | 33,4 | 49,8 | 0 | 29,85 % | 30,00 | 0 |

Una primera pasada se detuvo en vertical sin efectos con 29,94 cambios/s y una pausa de 100 ms. No se repitió en la matriz completa. El máximo de 83,3 ms en la repetición coincidió con el máximo del reloj de muestreo. Causa inicial sin determinar. Una pareja por orientación no permite atribuir las diferencias de GPU al efecto.

Pasaron 9 pruebas de Avatar Studio, 107 unitarias de Broadcast y las integraciones de avatar, Realización, Episodios y espacio de trabajo. Realización comprobó el programa retenido, reinicio de captura y dos MKV temporales H.264/AAC a 720p. FFprobe dio 29,90 cuadros/s en ambos por marcas de presentación con un intervalo máximo de 92 ms. El diagnóstico de la ventana vertical de Realización al cambiar calidad indicó 29 FPS de composición, 27 repintados estimados y una pausa de 148 ms. Es un escenario distinto de la captura de avatar estable. No se garantiza continuidad física. S01 sigue pendiente con PS5 y LIVE Studio. [Reproducción y límites](HANDOFF-AVATAR-STUDIO.md).

## S01 · PS5 física y vista previa local de LIVE Studio · 26 de diciembre

A08 aprobada por el operador. PS5 por USB2 Video a 1920 × 1080/30, ventana clásica de 1080 × 1920, escena con juego arriba y avatar y widgets abajo. Se vio la imagen completa hasta la parte inferior en LIVE Studio vertical, con Go LIVE apagado. No se inició ninguna transmisión. La captura de la interfaz de LIVE Studio mide 1920 × 1040 y contiene una vista previa escalada. La resolución de salida se verificó por separado en el MKV local.

### Seis pasadas sin grabación

Una captura WGC por vez, a un máximo de 60 muestras/s. Se excluyó el primer segundo y se midieron 60 s por pasada. Se comparó la huella de la luminancia de la zona del juego a 160 × 90. Las repeticiones de una sonda de 60 Hz no equivalen a pérdidas de una salida de 30 FPS. El juego tuvo movimiento variable y no se pudo imponer el mismo recorrido de consola.

| Orden | Ventana | Cambios/s | p95 ms | Máx. ms | Pausas ≥100 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 1 | Clásica | 29,75 | 33 | 200 | 3 |
| 2 | LIVE Studio | 26,43 | 67 | 167 | 10 |
| 3 | LIVE Studio | 26,97 | 67 | 283 | 19 |
| 4 | Clásica | 29,68 | 33 | 167 | 5 |
| 5 | Clásica | 29,85 | 33 | 100 | 1 |
| 6 | LIVE Studio | 27,70 | 67 | 267 | 14 |

Mediana y mínimo de 29,75 y 29,68 en la clásica frente a 26,97 y 26,43 en LIVE Studio. En 37 muestras de diagnóstico de Broadcast, la entrada varió de 27,47 a 30,52 FPS, sin avisos de descartes de pista. La composición y los repintados estimados dieron 29,99 FPS de media de muestras, con un intervalo máximo de composición de 96 ms. Los registros son selectivos y no representan una media ponderada por tiempo. GPU global puntual de 38–39 %.

### Aislamiento

- En otra pasada de 60 s de la clásica se midieron 29,87 cambios/s en el juego, máximo de 83 ms. En la siguiente, LIVE Studio dio 28,47 cambios/s y 14 pausas. En las 14 quedó quieta también la región inferior. Nueve coincidieron con una fase de cinco segundos. El mayor intervalo de composición de Broadcast registrado en esa pasada fue de 39 ms. Esto sitúa la mayor pérdida en la ruta de captura o presentación de la vista previa. No identifica el hilo o servicio responsable.
- Con grabación local de LIVE Studio y reducción previa en GPU a 1/4 por eje, la vista previa dio 28,67 cambios/s y 10 pausas. En siete tampoco cambió la región inferior. La reducción baja a 1/16 los píxeles transferidos, pero cambió también la carga de grabación. La siguiente pasada clásica abarcó el fin de la grabación y dio 29,68 cambios/s con tres pausas durante las que sí avanzó la zona inferior. Separar pausas de juego o entrada USB de congelaciones de toda la ventana.
- La codificación independiente a salida nula NVENC de 7700 kb/s dio 1800 cuadros, 1762 cambios en 1770 muestras útiles (0,45 % repetidas), p95 de 33,33 ms y máximo de 66,67 ms. Mide el cuadro entero. El avatar puede ocultar una pausa del juego. En cuatro controles de 20 s del diagnóstico interno a 30/60/60/30 Hz solicitados, se observaron 30,00/29,95/30,00/30,00 cambios/s sin pausas. WGC entregó cerca de 60 muestras/s incluso solicitando 30. No se cambió el reloj de producción.

### Grabación de LIVE Studio

Solo vídeo de una copia temporal del MKV local aportado para S01. H.264 1080 × 1920 a 30/1, duración del contenedor 95,866 s. 2871 cuadros, 29,98 FPS entre el primero y el último, p95 de 34 ms. Un salto de 100 ms entre los dos últimos cuadros. Las diferencias medias de luminancia (YDIF) en el juego y la zona inferior se evaluaron sin contar el primer cuadro. A umbral 0,10 se estimaron 29,74 cambios/s del juego y 5 de 2870 transiciones casi inmóviles en ambas regiones (0,17 %), ninguna consecutiva. Con umbrales 0,05/0,15/0,25 fueron 5/8/52. La compresión y el contenido quieto afectan al resultado. No se demostró el patrón periódico de la vista previa en el archivo ni se midió la recepción de espectadores.

### Ajuste en Broadcast y regresión

Se amplió la ruta directa de los clips a la grabación local WebCodecs. A igual tamaño y sin intro se evita una copia de 1080 × 1920 por cuadro desde la ventana limpia. Se vuelve al lienzo privado al cerrar la ventana, cambiar de tamaño o activar una intro. Se conservan las rutas de MediaRecorder, streaming y modo combinado. El ajuste no interviene cuando solo graba LIVE Studio.

Ensayos sintéticos en Edge con perfil temporal, manteniendo abierta la sesión física. El primer arranque de la ventana aislada agotó el tiempo de espera. El reintento funcionó. Antes del ajuste, los clips con y sin cuenta atrás dieron 29,95 y 30,01 FPS sin pausas de 100 ms en archivo. La ventana tuvo una pausa de 117 ms en el primer caso. Grabación doble a 1080p, con los dos MKV analizados después de cada toma:

| Ajuste y arranque | FPS H / V | Mayor intervalo sin cambios H / V (ms) | Cambios/s ventana | Pausas ventana ≥100 ms | Máx. ventana (ms) |
| --- | --- | --- | ---: | ---: | ---: |
| Antes, cuenta atrás | 29,87 / 29,87 | 69 / 85 | 29,78 | 1 | 100 |
| Después, cuenta atrás | 29,93 / 29,96 | 74 / 63 | 29,78 | 0 | 83 |
| Antes, inmediato | 29,74 / 29,74 | 155 / 156 | 28,68 | 6 | 150 |
| Después, inmediato 1 | 29,79 / 29,79 | 93 / 96 | 26,58 | 11 | 583 |
| Después, inmediato 2 | 29,93 / 29,93 | 71 / 66 | 29,33 | 3 | 117 |
| Después, inmediato 3 | 29,98 / 29,98 | 63 / 56 | 29,85 | 0 | 67 |

La primera pasada inmediata modificada falló el mínimo de 27 cambios/s en WGC. Se conservó el resultado. Las dos siguientes se ejecutaron sin otras consultas durante la medición y pasaron. Los archivos mejoraron en las tres tomas, pero la variabilidad impide atribuir todo el cambio a la copia evitada. No se ha garantizado una vista previa sin tirones. Se mantienen pendientes los clips y la grabación doble en el perfil físico tras recargar, así como una comparación de métodos de captura de LIVE Studio con la misma escena en movimiento. No se modificaron el perfil ni los ajustes privados.

### Reproducción desde la raíz

Node 24, Playwright mediante PLAYWRIGHT_PATH, Edge y FFmpeg local. Ajustar las coordenadas si se mueve el juego o cambia el tamaño de la interfaz. Para las seis pasadas usar las dos primeras órdenes en orden clásica, Studio, Studio, clásica, clásica, Studio. El último rectángulo opcional permite comparar el avatar usando la misma captura. Usar --quarter solo después de verificar la geometría original. La sonda de archivo toma hasta 120 s de una copia local con el encuadre anterior.

```powershell
node apps/broadcast/tests/game-region.mjs classic 120,195,840,780 60
node apps/broadcast/tests/game-region.mjs studio 740,212,360,333 60
node apps/broadcast/tests/game-region.mjs classic 120,195,840,780 60 120,1210,840,640
node apps/broadcast/tests/game-region.mjs studio 740,212,360,333 60 740,645,360,270
node apps/broadcast/tests/projector-live-check.mjs 60 direct --7700 --sample
node apps/broadcast/tests/s01-local.mjs $copiaTemporal
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --clip
node apps/broadcast/tests/diagnostics-browser.mjs --clip --instant
node apps/broadcast/tests/diagnostics-browser.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --instant
node apps/broadcast/tests/direction-browser.mjs
node apps/broadcast/tests/recording-browser.mjs
node apps/broadcast/tests/workspace-browser.mjs
```

Pasaron 108 unitarias y las integraciones de Realización, grabación y espacio de trabajo. La grabación con intro conservó audio y programa, con cero duplicados o descartes registrados por FFmpeg en ambas salidas.

## S01 · Verificación física tras reiniciar Broadcast

Se comprobó en el módulo servido que la grabación local usa `directRecordingSource`. Se cerró la sesión habitual para liberar USB2 Video. La prueba con Edge temporal solicita solo vídeo físico a 1920 × 1080/30, sin micrófono ni audio de consola. Usa el bus estéreo del grabador y bloquea los arranques con destinos. Se abrió una sola ventana clásica de 1080 × 1920 y LIVE Studio permaneció sin emitir. La escena de ensayo contiene solo la consola ajustada al ancho, de modo que el juego ocupa la franja central. No sustituye al encuadre del operador.

En el primer intento se completó la doble y falló el registro de una muestra de clip sin contador de repintados. Se corrigió la sonda y se repitió la serie. Al volver a seleccionar la ventana en LIVE Studio reapareció la PS5. El operador confirmó que no cambió el método de captura. El reloj de las salidas y el de los clips se midieron por separado. La opción de 5 s afecta a las salidas, los clips empiezan inmediatamente.

| Ensayo | Cuadros | FPS por PTS | Máx. primeros 2,2 s / total (ms) | Lecturas directas verticales | Transiciones con YDIF ≤0,10 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Doble con cuenta, H | 995 | 29,97 | 81 / 81 | — | 46 |
| Doble con cuenta, V | 991 | 29,99 | 82 / 82 | 991 | 36 |
| Clip con cuenta activada | 902 | 30,00 | 35 / 35 | 902 | 15 |
| Clip con cuenta desactivada | 903 | 30,00 | 35 / 37 | 903 | 45 |
| Doble inmediata, H | 956 | 30,00 | 36 / 38 | — | 23 |
| Doble inmediata, V | 956 | 30,00 | 36 / 39 | 956 | 9 |

Los seis MKV H.264/AAC dieron p95 de 35 ms y cero intervalos de presentación ≥100 ms. Se contaron lecturas de VideoFrame sobre el lienzo limpio durante las tomas. El análisis posterior del centro del juego, escalado a 160 × 90, sí detectó intervalos de poco cambio de hasta 496 ms en el primer par y 300 ms en el segundo clip. Con umbral 0,05 el segundo clip pasó de 45 a 14 transiciones casi iguales. Se observó el mapa al principio y no hubo un recorrido constante. En la primera doble la entrada cayó hasta 23,14 FPS mientras la composición registró 29,54 FPS. No equiparar cuadros con marcas continuas a imágenes únicas ni dar por cumplido el objetivo de menos del 1 % en todas las tomas. No se hizo una comparativa física contra la versión antigua.

En tres pasadas de 60 s sin grabar tras la reselección, LIVE Studio con la consola sola dio 29,92 / 29,85 / 29,93 cambios/s, p95 de 33 ms, máximos de 83 / 67 / 67 ms y cero pausas ≥100 ms. Se usó --quarter en la primera y la tercera. La ventana clásica en otra pasada dio 29,95 cambios/s, p95 de 33 ms, máximo de 100 ms y una pausa. La sonda sin reducción verificó 1920 × 1040 para la interfaz de TikTok.

```powershell
node apps/broadcast/tests/ps5-window.mjs 30 --usb2-video --hold
node apps/broadcast/tests/game-region.mjs studio 740,444,360,194 60 --quarter
node apps/broadcast/tests/game-region.mjs classic 120,740,840,448 60 --quarter
node apps/broadcast/tests/game-region.mjs studio 740,444,360,194 60
node apps/broadcast/tests/ps5-window.mjs 30 --analyze $carpetaTemporal
```

Usar las sondas una por vez después de las grabaciones. La opción --hold mantiene la ventana nueve minutos tras el análisis. Para repetir únicamente el análisis usar la carpeta temporal que imprime la primera orden. No publicar el contenido de la carpeta.

## S08a · Validación local del lector TikTok y TTS

La extensión 1.6.0 conserva en memoria de sesión la pestaña y el canal autorizados. Se evita el descarte automático mientras están vinculados cuando el navegador lo permite. El lector distingue segundo plano de falta de respuesta y reintenta hasta 40 s. Al cambiar de canal se invalida el enlace. El conector solo observa avisos y comentarios renderizados. No puede obligar al sitio a actualizarse en una pestaña congelada.

Entradas y seguidores se activan de forma independiente. El modo automático empieza desactivado. Los nombres filtrados son opcionales solo en Todos los aptos. No se hablan entradas como comentarios ni se cuentan como votos o seguidores. Límite de un saludo cada 20 s y un aviso de seguimiento cada 5 s. Se descartan avisos con más de 10 s de atraso y se priorizan lecturas manuales y comentarios.

Pasaron 111 pruebas unitarias y las siguientes comprobaciones en Edge con perfil temporal. Otra pestaña permaneció activa 65 s con el panel cerrado. Se simularon cuatro fallos consecutivos, recarga del mismo canal, suplantación de aviso mediante comentario ordinario en la lógica de voz, cambio de canal y mensajes en ráfaga. Se verificaron por separado las voces Clásica, Ald y Clara. Ningún LIVE real. Falta contrastar las filas de actividad del sitio real y su comportamiento con el ahorro de energía del equipo.

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/tab-focus-browser.mjs --background
node apps/broadcast/tests/chat-window-browser.mjs --voice
node apps/broadcast/tests/chat-window-browser.mjs
node apps/broadcast/tests/quick-audio-browser.mjs
```

## S08 · TikTok persistente por perfil

Extensión local 1.7.0. Tras actualizar Broadcast y la extensión y recargar el LIVE, vincular una vez y esperar a ver **vínculo guardado**. Al volver a abrir el mismo LIVE en ese perfil, el lector recupera el enlace aunque Broadcast arranque después. La pestaña debe estar cargada. Cerrar la página conserva la autorización. **Desconectar y olvidar** la elimina de Broadcast. Cambiar de canal en la pestaña conectada requiere vincular de nuevo. La lectura automática de voz empieza en Manual.

La extensión guarda una clave privada no exportable en IndexedDB y la referencia del canal y puerto local. Broadcast guarda solo la identidad pública del vínculo por origen en el perfil, fuera del proyecto. Cada recuperación verifica una firma sobre un desafío temporal de un solo uso y asigna otra clave de sesión. Las autorizaciones anteriores a 1.7.0 no contienen esa identidad y necesitan un último emparejamiento. El navegador no se abre automáticamente ni se solicitan permisos nuevos.

Validación con Node 24, Playwright, Edge y perfiles temporales. Pasaron 112 pruebas unitarias, la prueba de reinicios independientes y conjuntos, el arranque en orden inverso y la regresión de segundo plano de 65 s. Se verificaron perfil nuevo, canal distinto, desconexión persistente, rechazo de respuestas antiguas, ausencia de historial al reconectar y recepción de nuevos comentarios. No se usaron cuentas reales ni se inició un LIVE. Falta validación del operador con el sitio real.

## S08 · Tres lectores persistentes

La extensión local 1.8.0 conserva la autorización de TikTok 1.7.0. Reinicia Broadcast, recarga la extensión y las pestañas y vincula una vez Kick y YouTube Music. Espera **vínculo guardado** en cada servicio. En los siguientes arranques utiliza el mismo perfil y puerto de Broadcast y vuelve a cargar las páginas en el navegador vinculado. Kick reconoce el canal del chat emergente, incluso con otro idioma de la interfaz. YouTube Music reconoce el sitio en el perfil, independientemente de la cuenta, y usa una pestaña a la vez. La lectura de metadatos se reactiva al iniciar Broadcast. Cada lector tiene su propia clave. **Desconectar y olvidar** o desmarcar la lectura de música elimina la autorización correspondiente en Broadcast.

Desde `apps/broadcast` con Node 24, Edge y Playwright pasaron `node --test tests/*.test.mjs` (113 pruebas), `node tests/tiktok-resume-browser.mjs` y `node tests/tab-focus-browser.mjs`. Se verificaron recepción simultánea, reinicios del navegador y Broadcast por separado y juntos, arranque en orden inverso, cambio de canal de Kick, revocación independiente y lectura en segundo plano. Se usaron perfiles temporales, páginas simuladas y vídeo sintético sin audio. Pendiente comprobar el contenido real de los tres sitios con el operador. No se inició un LIVE ni se usó hardware de captura.

## S08b · Verificación de apertura individual

Desde `apps/broadcast` pasaron `node --test tests/*.test.mjs` (114 pruebas) y `node tests/tiktok-resume-browser.mjs`. Edge con perfiles temporales verificó los tres destinos por separado, inicio sin aperturas, doble clic, reconexión y desvinculación. Se interceptaron las aperturas y se simuló la entrega al navegador de Windows. Falta verificar el perfil predeterminado del equipo y la respuesta de las páginas reales. Sin cambios de permisos ni de versión de la extensión.

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/tiktok-resume-browser.mjs
node apps/broadcast/tests/tab-focus-browser.mjs --background
```

## S09 y S09a · Peticiones del chat y moderación de voz

Las peticiones usan los mensajes de TikTok y Kick que superan el control de duplicados del chat. Los lectores omiten el historial inicial. Cuando no hay un identificador estable se compara plataforma, nombre y texto durante 12 segundos. No se deduplica por título entre personas distintas. La recepción se puede pausar por proyecto y conserva las ediciones, el borrador y la lista vinculada de YouTube Music. El título y el nombre público quedan guardados en la cola local y pueden salir en pantalla. La voz automática omite el comando.

El caso comunicado por el operador se reproduce en pruebas. El filtro compara variantes sin signos, con letras mudas, separaciones y deletreo antes de aceptar un mensaje o un nombre. Se corrigió un falso positivo con «vehículo». Las reglas no garantizan detectar cualquier pronunciación. Para minimizar el riesgo de texto libre se recomienda Frases aprobadas.

Desde apps/broadcast pasaron node --test tests/*.test.mjs (116 pruebas), node tests/tiktok-resume-browser.mjs, node tests/workspace-browser.mjs y node tests/tab-focus-browser.mjs. Se verificaron ambos conectores, duplicados, reinicios, moderación, deshacer, cola vinculada y bloqueo de la entrega del ejemplo al sintetizador en Todos los aptos. Ensayos en Edge con perfiles temporales y datos sintéticos. Sin LIVE real ni comprobación acústica con el equipo del operador.


## S02 · Detección de congelaciones reales · 27 de diciembre de 2026

Tech Lead solo. Base local 94fab84, referencia aprobada 3fdf517. Sin publicar. Se mantiene la ventana clásica a 1080 × 1920/30. Perfiles y grabaciones de ensayo temporales, USB2 Video sin audio físico, sin LIVE, credenciales ni destinos. Pasadas consecutivas, una sonda WGC cada vez y archivos analizados después. Sin cambios en el motor, sus colas, el reloj ni la exclusividad de grabación por formato.

### Instrumentación y límites

El botón de diagnóstico observa el lector existente de VideoFrame, el timestamp usado una vez por ciclo, el fin de composición, el repintado estimado y la entrega a cada grabador. El mismo cálculo de intervalos sirve para WGC y PTS. Informa FPS, cambios/s, repeticiones, p50/95/99, máximo, retrasos de 50 a <100 ms y cortes ≥100 ms. Detalla hasta 24 eventos por tramo. El tiempo de cada pausa incluye el intervalo completo. La cuadrícula clásica promedia muestras parciales de dos segundos y puede omitir los extremos. Para localizar incidentes usar el detalle por cuadro. Windows tiene reloj propio y cubre unos 20 s de los 30. Una marca repetida en el lector significa que se reutilizó el cuadro. Una huella idéntica con marcas nuevas no revela por sí sola la intención. Con movimiento conocido se señala como posible congelación. La interfaz y los informes no guardan capturas ni identificadores de pistas.

### Sintético en Edge

| Ensayo | Composición FPS | Cambios/s WGC | Máx. sin cambio ms | Pausas ≥100 | GPU pico |
| --- | ---: | ---: | ---: | ---: | ---: |
| S01 histórica | 30,00 | 29,98 | 50 | 0 | — |
| 94fab84 antes de editar | 30,00 | 29,98 | 50 | 0 | 41 % |
| S02 misma prueba | 30,00 | 29,98 | 50 | 0 | 41 % |
| S02 inyección | 30,00 | 26,48 | 833 | 3 | 40 % |
| S02 doble inmediata y tercer codificador | 30,00 | 29,98 | 33 | 0 | 40 % |

Contadores JS medidos dentro de la función de registro, 20,9 ms/30,01 s (0,070 %) en ventana sola y 28,2 ms/30,02 s (0,094 %) con triple codificación. Es tiempo acumulado de instrumentación con resolución limitada, excluye llamadas externas, finalización y sondeo WGC/GPU ya presentes en S01. Una pareja antes/después no demuestra coste cero. La inyección congeló la posición 800 ms a los 4 y 9 s y dejó de producir a los 13 s durante 800 ms. WGC contó 833, 833 y 767 ms. Solo el último caso interrumpió la lectura (825 ms y 23 reutilizaciones, composición máx. 42 ms). La quietud deliberada y la congelación con cuadros nuevos son indistinguibles sin el guion. Se corrigió el criterio de movimiento continuo que fallaba al inyectar pausas y el selector del ensayo de chat tras añadir el detalle.

MKV sintéticos H/V a 30,01/30,01 FPS, p95 de 35/35 ms y máximos 44/41 ms, cero repeticiones exactas. Tercer clip a 30,00 FPS, 450 cuadros, p95 35 y máximo 37 ms. El botón REC y el servidor excluyen otra grabación del mismo formato. Solo en la página temporal Playwright añadió un tercer localRecorder WebCodecs sobre el mismo lienzo y bus durante 15 s. El MKV queda en memoria y se verifica después. Mide codificación y empaquetado simultáneos, no una tercera escritura sostenida a disco ni el flujo del botón. El REC real se midió aparte.

### PS5 física

USB2 Video a 1920 × 1080/30, juego centrado como en la última prueba física de S01. El operador confirmó que vio el juego tras volver a seleccionar la ventana. La preparación de Studio y la primera toma estuvieron próximas. El movimiento de consola no estuvo controlado.

| Tramo físico | FPS | p95 ms | Máx. ms | Cortes ≥100 ms |
| --- | ---: | ---: | ---: | ---: |
| S01 doble inmediata H / V por PTS | 30 / 30 | 35 / 35 | 38 / 39 | 0 / 0 |
| S02 lectura durante doble y clip | 28,56 | 59 | 457 | 11 |
| S02 composición vertical | 29,99 | 35 | 61 | 0 |
| S02 repintado estimado | 29,95 | 35 | 69 | 0 |
| S02 doble H / V por PTS | 29,96 / 29,96 | 36 / 35 | 88 / 62 | 0 / 0 |
| S02 clip adicional por PTS | 30,00 | 35 | 51 | 0 |
| S02 lectura con REC individual | 29,85 | 36 | 169 | 2 |
| S02 REC individual por PTS | 30,00 | 35 | 41 | 0 |

En la doble, 43 reutilizaciones en 30 s. Corte de lectura de 457 ms a 2,998 s y mismo timestamp durante 442 ms a 3,038 s. El MKV V tuvo hasta 442 ms de poco cambio con YDIF ≤0,05 y ≤0,10. Con 0,10, H/V dieron 60/54 transiciones casi iguales sobre 1200, por encima del 1 %. Cambiar a 0,05 reduce a 53/30. El clip individual tuvo 2 de 1183 con 0,10 y cero con 0,05. La composición continuó mientras se interrumpió el lector. Había cortes antes del tercer codificador. No permite separar HDMI, dispositivo, controlador, planificación o navegador ni culpar al clip. GPU/codificador global pico 39/25 % en doble y 34/12 % con REC. Registro JS 53,9 y 25,1 ms en unos 30 s. S01 no llevaba tercer codificador, por lo que no se infiere regresión causal.

### Ventanas sin grabar después de reseleccionar

Una región de juego por pasada de 60 s. Studio completo 1920 × 1040, clásica 1080 × 1920, Studio reducido en GPU tras verificar geometría. En ese orden, 29,85 / 29,97 / 29,98 cambios/s, p95 entre cambios 33 ms en las tres, máximos 150 / 83 / 83 ms. Ningún corte de muestras WGC. En la primera vista previa, pausas visuales de 100 y 150 ms a 36,249 y 50,683 s. Cero en las otras dos. S01 pasó de mediana 26,97 con avatar y widgets a 29,92 con consola sola tras reseleccionar. No se reprodujo el patrón de cinco segundos. Las pasadas separadas y el cambio de escena impiden demostrar causalidad. WGC no mide la recepción interna o remota.


### Archivo de LIVE Studio y conclusión

El operador grabó localmente tras las sondas WGC. Se verificó una copia temporal del vídeo sin audio en el análisis. H.264 1080 × 1920, duración del contenedor 204,266 s, 6125 cuadros en 204,13 s entre marcas, 30,00 FPS, p50/95/99 de 33/34/34 ms y máximo de 34 ms. YDIF a 160 × 90 en el centro del juego, umbral 0,10, dio 29,83 cambios/s, 34 de 6124 transiciones casi iguales (0,56 %) y máximo sin cambio de 67 ms. Con 0,05/0,15/0,25 fueron 15/40/46. Los dos últimos umbrales detectan 100 ms a los 74,167 s. S01, otra escena y región, dio 29,98 FPS y 29,74 cambios/s del juego. No hay evidencia de una congelación periódica en la grabación actual. Es una comprobación de la señal procesada localmente. No hay acceso al contador de entrada interno de TikTok ni medición de espectadores. La doble física pudo coincidir con la apertura y reselección en Studio. No comparar esos picos como si la carga fuese idéntica.

### Regresión y reproducción

Node 24.22.3 del runtime local, PLAYWRIGHT_PATH apuntando a su node_modules/playwright, Edge y FFmpeg de Potaje Clipper. Desde la raíz, una orden por vez. La sesión física espera 90 s antes de la doble. Tras el análisis, --hold deja nueve minutos para las sondas y la grabación manual independiente. Ajustar regiones al encuadre y verificar el tamaño antes de --quarter. La opción --console-only usa hasta 300 s de una copia vertical con PS5 centrada.

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --window-only
node apps/broadcast/tests/diagnostics-browser.mjs --window-only --inject
node apps/broadcast/tests/diagnostics-browser.mjs --instant --parallel-clip
node apps/broadcast/tests/ps5-window.mjs 30 --usb2-video --s02 --hold
node apps/broadcast/tests/game-region.mjs studio 740,444,360,194 60
node apps/broadcast/tests/game-region.mjs classic 120,740,840,448 60
node apps/broadcast/tests/game-region.mjs studio 740,444,360,194 60 --quarter
node apps/broadcast/tests/s01-local.mjs $copiaTemporal --console-only
node apps/broadcast/tests/direction-browser.mjs
node apps/broadcast/tests/recording-browser.mjs
node apps/broadcast/tests/workspace-browser.mjs
git diff --check
```

120/120 unitarias. Pasaron Realización, programa retenido, reinicio simulado, espacio de trabajo, grabación con intro, MKV y AVI. La doble con intro dio 30,00/29,95 FPS, máximos de 51/48 ms y cero duplicados o descartes de FFmpeg. Tras precisar el ciclo de vida de las pistas y los avisos, la repetición sintética inyectada detectó 831 ms de corte, 800 ms de reutilización y tres pausas visuales. La segunda triple sintética dio H/V/clip a 30,01 cada uno, máximos de 45/42/41 ms y WGC a 29,98 cambios/s sin pausas ≥100 ms. Contadores 39,7 ms en 30,02 s (0,132 %). Las cifras físicas corresponden a la primera instrumentación, antes de afinar el informe y el seguimiento de altas y bajas.

La última pasada de ventana sola dio 30,03 cambios/s, máximo 33 ms y 20,9 ms de contadores JS en 30,01 s. También pasó `node apps/broadcast/tests/diagnostics-browser.mjs --clip --instant`. REC preparado en 31 ms, 30 FPS antes y después, MKV de 1003 cuadros a 30,00 FPS, p95 35 ms y máximo 41 ms, sin repeticiones exactas.

### Propuesta para S03, sin iniciar

1. Repetir en orden alterno consola sola, doble y doble con tercer codificador. Esperar a que Studio esté estable antes de cada toma. Usar la misma repetición de juego y tres pasadas por condición. Comparar p99 de lectura, cortes, reutilizaciones y cambios/s antes de modificar el motor.
2. Correlacionar timestamps de origen, entregas del lector y bloqueos del hilo principal. Separar carga de apertura de Studio, arranque del codificador y lectura USB. Conservar la cola actual hasta tener evidencia. Objetivo de trabajo, cero cortes de 100 ms y menos de 1 % de repeticiones con movimiento verificado.
3. Si reaparece la periodicidad, medir la vista previa antes y después de reseleccionar exactamente la misma escena. Comparar con el MKV local y la ventana clásica. No introducir reconexiones automáticas ante una imagen estática.

S02 aprobada por el operador. Se publicaron exclusivamente 15 archivos de Broadcast en 668e48d, verificado mediante git ls-remote origin refs/heads/codex/masterrec-1-7.


## S03 · Entrada física y coste de abrir codificadores

Tech Lead solo. No publicar S03 sin autorización. USB2 Video 1920 × 1080/30, ventana clásica 1080 × 1920/30, sin audio de consola, destinos ni LIVE. Al principio Edge y DirectShow no pudieron abrir la capturadora. Windows indicaba acceso a cámara de MediaSDK_Server, hijo de LIVE Studio. El operador confirmó y liberó el dispositivo. La reapertura funcionó. Es un conflicto de apertura distinto de los tirones durante la captura.

Sonda sobre el lector existente, sin otro lector ni WGC. Mide intervalos de entrega, diferencias de timestamp de VideoFrame, reutilizaciones en el motor y tareas largas del navegador. Tres rondas de 20 s nominales por condición en orden solo/doble/triple, doble/triple/solo, triple/solo/doble. Incluye el arranque en cada grabación y un tercer codificador de ensayo durante 15 s en triple. Como en S02, el tercero queda en memoria. Los tiempos de espera de inicio y cierre pueden prolongar las pasadas. No se impuso un recorrido idéntico. Las mediciones no representan la recepción de TikTok.

### Referencia y primer ajuste

Al iniciar doble sin cuenta atrás, la primera interrupción de lectura fue de 297/251/252 ms. Al iniciar las triples, 259/296/298 ms. El primer cuadro después de esos cortes tenía diferencias de timestamp de 33–66 ms, seguidas por saltos en las marcas. No aparecieron tareas largas en esas seis tomas. No atribuirlo solo a USB. La apertura independiente del tercer codificador coincidió con otros 303/323/299 ms. Sin grabar también hubo variabilidad, máximos 50/291/125 ms.

Preparar horizontal junto con vertical antes de grabar eliminó el corte inicial en las seis tomas. Sin reutilizar, se detectaron 627 ms al preparar y 484/281/255/494/494/527 ms de máximo al parar y volver a preparar. Se descartó ese ajuste aislado por trasladar el problema a las paradas.

### S03 · Preparación y reutilización

Se conserva la cola de entrada y el reloj. Con ventana clásica y ambos formatos en Grabar, se reserva también la superficie y el codificador horizontal. Una reserva ocupa recursos de hardware. Solo tras vaciar el codificador WebCodecs local y terminar la entrega se puede ofrecer de nuevo. Se desvinculan escuchas y pista de audio y se reinician tiempos, paquetes, cabecera y primer cuadro clave. Se conservan el arranque de respaldo y las salidas independientes. El diagnóstico muestra por incidencia la diferencia entre lecturas y la diferencia de marcas de origen. No atribuir al HDMI los timestamps de Chromium.

| Métrica de entrada | Referencia | Preparar y reutilizar |
| --- | --- | --- |
| Corte ≥100 ms en primeros 2,2 s de doble, con o sin clip posterior | 6/6 | 0/6 |
| Doble sola, FPS de lectura | 29,41 / 29,60 / 29,75 | 29,99 / 30,03 / 29,92 |
| Doble sola, máximo ms | 297 / 251 / 252 | 66 / 56 / 104 |
| Doble sola, p99 ms | 67 / 53 / 42 | 51 / 39 / 43 |
| Doble sola, cuadros reutilizados | 13 / 9 / 6 | 0 / 0 / 2 |
| Con tercer codificador, máximo ms | 303 / 323 / 299 | 312 / 261 / 288 |
| Consola sola, máximo ms | 50 / 291 / 125 | 49 / 40 / 161 |

Mediana de máximos en doble sola 252 → 66 ms. Los máximos al parar fueron 50/76/54/66/49/47 ms, cero cortes frente a seis con preparación sin reutilización. No se instrumentó el paro de la referencia inicial. La tercera doble registró 104 ms a los 20,631 s. El coste de abrir en frío sigue siendo visible, 581 ms en la preparación inicial y una interrupción al crear el tercer codificador en cada triple. No se mantiene una tercera reserva. La consola sola también tuvo un corte de 161 ms. No se acredita continuidad absoluta ni se cambia la captura al detectar quietud.

Los doce MKV temporales de la tercera serie dieron H.264 y AAC, seis 1920 × 1080 y seis 1080 × 1920. FPS 30,00–30,01, p95 34–35 ms, máximo 47 ms. El último clip de ensayo dio 450 cuadros, 30 FPS y máximo 36 ms. La sonda física no midió simultáneamente WGC ni evaluó la recepción de TikTok. El movimiento y la carga de fondo no se fijaron con precisión. Tras la serie se ajustó la reserva horizontal para evitar recrearla al utilizar el clip vertical individual.

### Verificación final de S03

122/122 unitarias. Pasaron Realización con programa retenido, espacio de trabajo, audio con intro y grabación doble, MKV y AVI. La integración sintética con tercera codificación dio 30,00 FPS en H/V/clip, máximos de 49/50/41 ms y 30 cambios/s en WGC sin pausas ≥100 ms. REC individual preparado en 34 ms, 30 FPS. FFprobe comprobó PTS de vídeo estrictamente crecientes en los 12 MKV físicos. FFmpeg decodificó el primer segundo de audio y vídeo de cada uno. El muxer nulo con base por defecto redondeó DTS a valores coincidentes. Con -fps_mode passthrough -enc_time_base:v 1:1000 no hubo avisos.

Desde la raíz, Node 24 y PLAYWRIGHT_PATH como en S02. Repetir por separado y con USB libre.

```powershell
node apps/broadcast/tests/ps5-window.mjs 20 --usb2-video --input-probe
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --instant --parallel-clip
node apps/broadcast/tests/diagnostics-browser.mjs --clip --instant
node apps/broadcast/tests/recording-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
node apps/broadcast/tests/workspace-browser.mjs
git diff --check
```

S03 pendiente de aprobación. Sin publicar S03 ni iniciar S04.


### S03 · Configuración habitual, PS5, avatar y LIVE Studio, 27 de diciembre

Se inició el servidor local con el perfil de escritorio habitual y la opción --vertical-scene=PS5. Se comprobó dualStandby en el módulo servido. Edge bloqueó la apertura automática y el operador abrió TikTok sin bordes y confirmó juego, avatar y parte inferior visibles en Studio, sin emitir. Registro de sesión temporal. Sondas de región de S01 de una en una, 60 s útiles, juego y referencia inferior en la misma captura. Primera clásica durante la preparación de Studio, selección confirmada para las siguientes. Geometría comprobada 1080 × 1920 y 1920 × 1040. Sin cargas de grabación en estas seis pasadas.

| Orden | Ventana | Juego cambios/s | p95 ms | Máx. ms | Intervalos ≥100 ms | Cortes WGC ≥100 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | Clásica | 29,92 | 33 | 100 | 1 | 1 |
| 2 | Studio | 28,95 | 33 | 383 | 7 | 1 |
| 3 | Studio | 29,20 | 33 | 167 | 7 | 0 |
| 4 | Clásica | 29,90 | 33 | 100 | 1 | 0 |
| 5 | Clásica | 29,98 | 33 | 67 | 0 | 0 |
| 6 | Studio | 29,30 | 33 | 200 | 7 | 0 |

Medianas clásica y Studio 29,92 y 29,20 frente a 29,75 y 26,97 en S01 con la escena completa. S01 tuvo 9 y 43 intervalos ≥100 ms, ahora 2 y 21, incluyendo un corte de la sonda en cada ruta. En 19 de 21 de Studio tampoco cambió la referencia inferior. Los dos de 383 ms de la primera pasada de Studio coinciden aproximadamente con 27,99 FPS de entrada y 36 ms de máximo de composición en una muestra selectiva. Las mediciones son alternas y sin recorrido idéntico, por lo que no demuestran causalidad ni recepción de espectadores. No confundir la vista previa local con el archivo de Studio.

En 120 s adicionales de clásica con --quarter y sin grabar, 29,81 cambios/s, p95 33 ms, cero cortes WGC y tres intervalos de 133/433/100 ms. Durante el de 433 ms hubo 12 cambios abajo. Muestra de entrada cercana de 28,02 FPS y composición de 29,99 con máximo de 41 ms. Persiste un incidente localizado en la zona de juego, compatible con entrada irregular o quietud del contenido.

```powershell
node apps/broadcast/tests/game-region.mjs classic 120,195,840,780 60 120,1210,840,640
node apps/broadcast/tests/game-region.mjs studio 740,212,360,333 60 740,645,360,270
node apps/broadcast/tests/game-region.mjs classic 120,195,840,780 120 120,1210,840,640 --quarter
```

### S03 · Grabación doble en la escena habitual · 27 de diciembre

En el registro temporal de esta sesión consta un ciclo de ambas salidas con cero destinos. Hora local UTC−5, solicitudes V/H a las 11:17:50,545/563 y parada conjunta a las 11:18:55,958/959. Coinciden los recuentos finales de FFmpeg con las dos copias analizadas. Los dos archivos H.264/AAC empiezan con fotograma clave, sin duplicados ni descartes declarados por FFmpeg.

| Archivo | Cuadros | FPS por PTS | p95 / máx. PTS ms | Máx. entre cambios de juego primeros / últimos 3 s, ms | Transiciones YDIF ≤0,10 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Horizontal 1920 × 1080 | 1960 | 30,00 | 36 / 50 | 37 / 37 | 24 de 1959 |
| Vertical 1080 × 1920 | 1961 | 30,00 | 35 / 41 | 37 / 36 | 22 de 1960 |

No se observó un corte del juego ≥100 ms al principio o al final de los archivos. Entrada de 30,00 FPS en muestras cercanas al inicio, 29,96 antes de terminar y 29,53 y 30,02 después. El registro usa muestras selectivas de unos dos segundos y el MKV termina al parar. No permite descartar un corte corto antes del primer cuadro o después del último.

A los 33–34 s y 40 s de toma se observaron pausas del juego en ambas orientaciones. Muestras de entrada a las 11:18:25,606 y 11:18:31,667 de 25,62 y 28,04 FPS, con composición a 30,06 y 30,01 FPS y máximos de 39 y 41 ms. Centro H a 0,10 con intervalos de 100, 170, 268 y 195 ms. Juego V a 0,10 con 171, 101, 167 y 127 ms. El máximo V sube a 268 ms a 0,15. Compatible con irregularidad de entrada durante la toma, sin identificar componente. No confundir los 5 FPS del editor con la salida.

Análisis local secuencial sobre copias temporales. FFprobe con -show_entries stream=index,codec_type,codec_name,width,height:packet=stream_index,pts_time,flags -of json. FFmpeg con -an -sn -dn -vf "crop=1000:600:460:240,scale=160:90:flags=fast_bilinear,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-" -fps_mode passthrough -enc_time_base:v 1:1000 -f null -. Para V usar crop=840:780:120:195. Primer cuadro excluido de las diferencias. Se probaron umbrales 0,05/0,10/0,15. Sin publicar.

### S03 · Investigación de interrupciones espontáneas

El operador confirmó una sola toma con dos archivos. No falta otra pareja. Se revisó el registro temporal de la sesión habitual iniciada a las 15:54 UTC. Hasta las 16:25 UTC hubo nueve muestras de entrada inferiores a 29 FPS, dos durante la doble. No se observaron descartes declarados por la pista en los dos incidentes de esa toma. En otros intervalos hubo descartes aislados separados aproximadamente dos minutos. Las muestras son selectivas. El registro anterior no permite reconstruir la marca de cada cuadro ni atribuir al codificador los incidentes de los segundos 33–34 y 40. Se excluye del análisis comparativo la actividad del perfil habitual durante pruebas sintéticas posteriores.

Tras cerrar el operador Broadcast y Studio se hicieron pasadas secuenciales, una por condición, USB2 Video 1920 × 1080/30, sin grabación, audio físico ni WGC. No se guardaron imágenes. Tres segundos de estabilización y 90 s nominales por condición.

| Ruta | FPS de llegada | p95 / p99 ms | Máx. llegada / marcas ms | Cortes ≥100 ms |
| --- | ---: | ---: | ---: | ---: |
| DirectShow MJPEG sin decodificar | 30,01 | 51 / 53 | 54 / 33 | 0 |
| Edge solo, lector VideoFrame | 30,00 | 35 / 36 | 40 / 38 | 0 |
| Broadcast clásico, consola sola | 30,00 | 35 / 38 | 43 / 39 | 0 |

DirectShow y Edge recibieron 2700 paquetes y cuadros respectivamente. En DirectShow la llegada incluye FFmpeg y la tubería de salida, no es una medición eléctrica del USB. Broadcast no reutilizó marcas ni detectó tareas largas. No se excluyen fallos intermitentes de hardware, decodificador, controlador o navegador. Ninguna pasada representa la carga habitual completa.

Control alterno C/E/E/C/C/E sobre la misma sesión física de Broadcast. En ambos casos se creó el lienzo horizontal, con E se preparó además el grabador WebCodecs H.264 a 20 Mb/s con preferencia de hardware, cuadro negro, sin audio, datos de archivo ni segunda captura. Cada fase duró unos 10 s. Controles con máximos 45/59/39 ms, cero cortes y cero reutilizaciones. Preparaciones de 251/231/243 ms, cortes de lectura 240/221/247 ms y 6/5/6 reutilizaciones. El primer cuadro tras el retraso tenía una diferencia de marcas de 33/32/34 ms, seguida por saltos de 198/201/233 ms. Ninguna tarea larga observada. La cadencia de uso continuó con máximo de 36 ms. Se reprodujo un mecanismo de corte al crear un codificador, no la causa concreta de las pausas espontáneas. No se cambió la cola ni se añadieron reinicios automáticos.

Se amplió el registro local del proyector. Cada muestra con corte conserva máximos independientes de lectura y de marcas. Los intentos de preparación del grabador de producción quedan registrados al finalizar con duración y formato. No se registran imágenes ni identificadores. Para el siguiente incidente, cruzar la ventana de unos dos segundos con las preparaciones y confirmar con Diagnóstico por pista. Si no hay preparación coincidente, comparar misma escena y carga con Studio cerrado y abierto sin que abra el USB. Pendiente de reproducción en el perfil habitual con el nuevo registro.

```powershell
node apps/broadcast/tests/usb-delivery.mjs dshow 90 --usb2-video
node apps/broadcast/tests/usb-delivery.mjs edge 90 --usb2-video
node apps/broadcast/tests/ps5-window.mjs 90 --usb2-video --input-only
node apps/broadcast/tests/ps5-window.mjs 10 --usb2-video --cold-encoder
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --window-only --inject
node apps/broadcast/tests/diagnostics-browser.mjs --instant --parallel-clip
```

Verificación del registro nuevo. 122/122 unitarias, git diff --check e integraciones de inyección y doble con clip correctas. Inyección de 800 ms con 831 ms entre lecturas, 825 ms entre marcas y 801 ms de reutilización. Se comprobó la presencia de ambos tipos de evento en el registro temporal. Ensayo sintético simultáneo H/V/clip 30,01/30,00/30,00 FPS, máximos 44/41/39 ms y cero repeticiones exactas. S03 continúa en local. Sin LIVE, publicación ni S04.

## S03 · Cuatro pruebas en perfil habitual · 27 de diciembre

Tech Lead solo, sin delegar ni ejecutar el instalador. El operador confirmó PS5 en movimiento y Go LIVE apagado. Perfil habitual a 1080 × 1920, una sonda WGC por vez, sin destinos de emisión ni cambios en el código. Se descartó de la comparación una referencia anterior a un reinicio con región inferior estática. En la nueva sesión se comprobó que el módulo servido contenía measurePreparation. La preparación inicial H/V de 635 ms coincidió con lectura de 588 ms y salto de marcas de 533 ms. Se separa de las ventanas de medición. Horas locales UTC−5.

| Estado | Inicio sonda | Juego cambios/s | p95 / máximo entre cambios ms | Pausas ≥100 ms | Muestras con corte de lectura o marcas ≥100 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| 1. Studio cerrado | 17:51:39 | 29,97 | 33 / 100 | 1 | 0 |
| 2. Studio abierto, fuente oculta | 18:01:22 | 29,83 | 33 / 133 | 3 | 4, lectura máx. 127 ms |
| 3. Studio con fuente visible | 18:04:43 | 29,94 | 33 / 100 | 1 | 4, lectura máx. 122 ms |
| 4. Studio visible y doble local | 18:14:17 | 28,39 | 50 / 383 | 27 | 23, lectura máx. 399 ms |

Las sondas de 90 s se hicieron sobre la ventana clásica. El registro agrupa máximos independientes por muestras de unos dos segundos, con precisión limitada en los extremos. Ocultar la fuente con el ojo no demuestra que Studio haya liberado su capturador. El operador recuperó la imagen al mostrarla sin volver a seleccionarla. No hubo preparaciones de WebCodecs de Broadcast en las cuatro ventanas. Los máximos de composición registrados fueron 38, 55, 47 y 93 ms respectivamente.

**Transición al abrir Studio.** Proceso desde 17:57:41. Entre 17:57:41 y 17:59:52 hubo 44 muestras de cortes, pico de lectura de 1262 ms, pico de composición de 436 ms y ninguna preparación local registrada. A las 17:58:20 se inició una sonda de clásica de 90 s que dio 22,79 cambios/s y 48 cortes WGC. El primer pico de 1262 ms ocurrió antes de iniciar la sonda. La captura del operador mostró la composición ya visible. Se desconoce cuándo empezó a capturarse. Se excluyó esa transición de la prueba 2 y se repitió con la fuente confirmada oculta.

**Vista previa de Studio.** Otra pasada independiente desde las 18:06:31 de 60 s sobre la interfaz de 1920 × 1040 dio 29,30 cambios/s, p95 33 ms, máximo 100 ms y cero cortes de entrega WGC. Juego y avatar quedaron quietos simultáneamente durante 100 ms a 6,533 / 6,700 / 16,500 / 21,500 / 46,534 / 51,501 s. Cinco intervalos coinciden con una fase de cinco segundos, sin repetirse en todos los ciclos. Cero muestras de cortes de entrada y cero preparaciones locales durante esa pasada. Compatible con un problema de captura o presentación de la vista previa. Sin medición de espectadores ni del codificador interno de TikTok.

**Doble local.** El operador inició ambas salidas a las 18:14:15,6 con cero destinos y las detuvo a las 18:16:04,5. No se emitió ni se abrió un nuevo codificador local WebCodecs durante la toma. En los 90 s de clásica hubo 3 cortes WGC y 22 de 27 pausas del juego con cambios simultáneos abajo. En los 90 s previos a grabar, sin sonda WGC, 6 muestras de cortes, máximo 161 ms. Durante los 109 s completos de doble se registraron 28 muestras con corte, mínimo de entrada 23,18 FPS. Son resúmenes selectivos, no medias temporales ni recuentos de congelaciones individuales. Observación cercana al inicio de 100 ms de lectura y otra a las 18:16:05,693 de 189 ms en una muestra que cruza el final. No es posible atribuirlas al clic.

Copias temporales, FFprobe y análisis YDIF de la región de juego como en la doble anterior, umbral 0,10. H.264/AAC a 1080p, cero duplicados y descartes registrados por FFmpeg en ambos. Horizontal 3263 cuadros a 29,977 FPS, vertical 3264 a 29,976 FPS. P95 de PTS 37 ms, máximos 87/93 ms. Primeros tres segundos sin cambios hasta 70/71 ms, últimos tres 38/38 ms. Primeras pausas de 189 ms a 3,043/3,079 s. Hubo 160/3262 (4,91 %) y 157/3263 (4,81 %) transiciones casi iguales, 31/35 intervalos de poco cambio ≥100 ms y máximos 302/264 ms. A 0,05/0,15, H 158/162 y V 151/158. En torno a 15,75 s hubo 302 ms de poco cambio H y 169+229 ms V. Muestra a las 18:14:32,794 de lectura 399 ms, salto de marcas 401 ms, entrada 23,60 FPS y composición 30 FPS con máximo 53 ms. Compatible con un corte anterior a la composición. El reloj del archivo no asegura imágenes únicas.

**Balance.** La combinación de doble y Studio activo empeoró la continuidad del juego en esta serie. El patrón de la vista previa y el incidente de entrada de la doble son distintos. Las cuatro condiciones se midieron una vez y en orden fijo. Sin atribución exclusiva al USB, GPU o Studio. El siguiente control recomendado dentro de S03 es comparar la misma doble con Studio cerrado y abierto, alternando el orden, sin sonda WGC durante la grabación para excluir su coste. Sin publicar, sin S04.

```powershell
node apps/broadcast/tests/game-region.mjs classic 120,195,840,780 90 120,1210,840,640
node apps/broadcast/tests/game-region.mjs studio 740,212,360,333 60 740,645,360,270
```

### S03 · 27/12/2026 · Tres dobles físicas sin sonda WGC adicional

PS5 habitual, ventana clásica abierta, Studio sin emitir, cero destinos en los seis inicios, sin Medir 30 s. Orden fijo, una toma por condición. El ojo de powershell.exe recuperó la imagen sin reselección. Ocultarla no demuestra que Studio libere la captura. Horas locales UTC−5. Comparación de los primeros 90 s por archivo y desde la solicitud de inicio para el log. H/V en ese orden.

| Studio y hora | Muestras lectura ≥100 ms | Pico lectura / marcas ms | FPS efectivos H/V | P95 PTS ms H/V | Máx PTS ms H/V | Repetición estimada % H/V | Intervalos visuales ≥100 ms H/V | Máx visual ms H/V |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Cerrado 18:23:03 | 0 | sin alerta | 30,000 / 30,000 | 35/35 | 41/40 | 0,11/0,04 | 0/0 | 67/65 |
| Oculta 18:30:38 | 10 | 628/534 | 29,994 / 29,994 | 36/35 | 66/68 | 1,11/1,11 | 2/2 | 265/332 |
| Visible 18:33:51 | 10 | 193/134 | 30,002 / 30,001 | 37/36 | 56/54 | 1,26/1,30 | 6/6 | 165/166 |
| Referencia visible con sonda, 108,8 s completos | 28 | 399 de lectura | 29,977 / 29,976 | 37/37 | 87/93 | 4,91/4,81 | 31/35 | 302/264 |

- Seis MKV cerrados, H 1920×1080 y V 1080×1920. FFmpeg informó cero duplicados y descartados. Duraciones H/V en segundos 95,27/248,20, 91,39/91,39 y 104,26/104,26. En la primera se detuvieron individualmente a las 18:24:38 y 18:27:11. En la vertical completa hubo dos intervalos ≥100 ms, máximo 134 ms en el segundo 152,33. En la tercera completa hubo 12 muestras de lectura ≥100 y 8/6 intervalos visuales ≥100.
- Registro broadcast.log, máximos independientes de pistas visibles en ventanas de unos 2 s, sin identificar dispositivo ni contar cada corte. El arranque de Studio desde las 18:27:51 produjo 29 muestras de lectura ≥100 en 120 s, máximos 639/599 ms y composición 183 ms. Antes de la tercera doble ya hubo 335/300 ms. En segundos 3–87 de grabación hubo 0/8/10 muestras con máximos de lectura sin alerta/321/193 ms.
- Solo la segunda doble tuvo preparaciones WebCodecs inmediatas de 634/633 ms. Primera muestra a +1,4 s con 628 ms de lectura. Máximo visual en los primeros 3 s de esa toma 64/64 ms. Los máximos visuales compartidos se situaron a +7,2 s en la segunda y +38,79 s en la tercera. En los 10 s posteriores a las paradas se registraron lecturas de 111 y 293 ms (primera H y V), 181 y 158 ms (segunda y tercera). La primera parada V coincidió con preparación H de 294 ms. La agregación impide atribuir cada pico al botón.
- Verificación secuencial tras las tres tomas sobre copias temporales. ffprobe -show_entries stream=index,codec_type,codec_name,width,height:packet=stream_index,pts_time,flags -of json video.mkv. FFmpeg con -threads 3 -an -vf crop=840:780:120:195,scale=160:90:flags=fast_bilinear,format=yuv420p,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=- -fps_mode passthrough -enc_time_base:v 1:1000 -f null - para V, crop=1000:600:460:240 para H. Una medición por cuadro verificada. Transiciones YDIF ≤0,10 sobre intervalos totales e intervalos entre cambios medidos por PTS. Sensibilidad 0,05–0,15, máximo V oculta 167–332 ms. La quietud del juego o compresión puede alterar la estimación.
- Solo la primera doble cumple en 90 s el objetivo de <1 % y cero intervalos ≥100 ms. Con vista visible sin sonda hubo 4 intervalos/min por salida frente a 17,1/19,3 con sonda. Movimiento no sincronizado y condiciones sin contrabalancear. No se midió la imagen interna de Studio ni se aisló el coste causal de WGC. Persisten interrupciones durante la toma incluso sin preparar codificadores. Próximo control S03 sugerido con orden inverso y misma repetición de PS5, separando preparación en frío y ejecución estable. Sin publicación ni avance a S04.

### S03 · Optimización y automatización local del 27/12/2026

- La parada individual H seguida de V liberaba la reserva H y obligaba a prepararla de nuevo (294 ms en la toma física anterior, 324 ms en el control sintético). Se conserva el codificador H vaciado mientras V graba localmente y se permite reutilizarlo en un arranque individual. Sin reservas adicionales. En la serie corregida hubo cero preparaciones tras la inicial.
- En ventana normal sin reservas se reprodujo un fallo al iniciar la doble. La preparación V de 581 ms se solapó con H y la salida H terminó en error con cero cuadros. Ahora la doble local con ventana vertical espera las dos preparaciones antes de iniciar los relojes. Se mantienen cancelación, respaldo y rutas de emisión separadas. Es una coincidencia temporal, sin prueba de saturación del controlador.
- Serie automática en tests/ps5-window.mjs, sin WGC. Tres dobles por condición, una con parada separada y dos conjuntas, seis MKV analizados después. Primer generador sintético con dos relojes dio 28,81–29,08 fps de llegada y hasta 4,11 % de repeticiones. Se sustituyó por un reloj de 30 Hz con solicitud explícita de cuadro. La diferencia de repetición entre generadores no se atribuye al motor.
- Última serie sintética de 10 s solicitados por toma, entrada 29,97/30,00/29,98 fps, máximo de lectura en toma 82/68/74 ms, al parar 48/55/86 ms. MKV 29,95–30,01 fps, p95 35–36 ms, máximo PTS 73 ms. Cero intervalos visuales ≥100 ms, repetición YDIF ≤0,10 de 0–0,24 %. Preparaciones iniciales V/H de 806/828 ms. Las pruebas no acreditan continuidad física ni eliminan los cortes espontáneos.
- Node 24 y PLAYWRIGHT_PATH local. 122 unitarias correctas. projector-recording-browser.mjs tuvo dos fallos de voz y dos esperas de parada agotadas durante la investigación. Tras coordinar las preparaciones pasó completo con voz y cuatro archivos a 29,49–29,93 fps. No se modificó la voz ni queda demostrado el origen de los fallos intermitentes de TTS. direction-browser.mjs correcto incluido programa retenido. Pruebas en serie, sin LIVE, publicación ni S04.

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/projector-recording-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
node apps/broadcast/tests/ps5-window.mjs 10 --dual-series --synthetic
```

### S03 · Validación física automática del 27/12/2026 a las 19:01–19:06 locales

`node apps/broadcast/tests/ps5-window.mjs 90 --dual-series --usb2-video`. PS5 centrada sin avatar, USB2 Video 1920 × 1080 a 30 Hz, ventana clásica y Studio local visible confirmado por el operador. Confirmación recibida ya iniciada la primera toma, sin marca exacta del cambio en Studio. Sin sonda WGC adicional. Seis inicios con cero destinos. Dos preparaciones iniciales V/H de 562/563 ms unos 90 s antes, ninguna más durante las tres dobles. Las seis salidas cerraron sin duplicaciones ni descartes declarados por FFmpeg.

| Toma | FPS entrada | p95/p99/máx entrada ms | Intervalos de lectura ≥100 ms | Máx al parar ms | Máx PTS H/V ms | Máx visual H/V ms | Intervalos visuales ≥100 H/V |
|---|---:|---:|---:|---:|---:|---:|---:|
| Separada | 29,59 | 37/58/408 | 10 | 41 | 55/46 | 215/394 | 5/5 |
| Conjunta | 29,90 | 38/48/151 | 2 | 37 | 43/36 | 136/135 | 2/2 |
| Conjunta | 29,95 | 36/44/108 | 3 | 41 | 45/45 | 133/100 | 1/1 |

Lectura real por pista con inicio de observación antes de cada clic. Primeros cortes a +15,316/+51,367/+5,278 s, sin cortes al iniciar ni en la ventana de parada. Sin tareas largas observadas. El compositor usó la pista a 29,99–30 fps con máximos 55/48/46 ms y 38/9/5 reutilizaciones de marca. La lectura de 408 ms llegó con avance de origen de 69 ms y la siguiente con 360 ms. En la tercera toma el máximo de marcas fue 67 ms. El retraso de entrega al lector no prueba un fallo físico USB.

Los seis MKV dieron 30 fps redondeados y p95 35 ms. YDIF ≤0,10 H/V 1,49/1,61 %, 0,72/0,97 %, 4,34/1,45 %. Con ≤0,05 fueron 1,28/1,00 %, 0,36/0,22 % y 0,47/0,69 %. El umbral alto confunde poco movimiento con repetición, en especial en la última horizontal. Se mantienen ambos resultados. No comparar directamente con encuadres del proyecto habitual. No se midió la vista interna de Studio. La preparación de grabaciones queda verificada en esta serie, la continuidad espontánea sigue pendiente. S03 abierta sin publicar. No repetir pruebas manuales para este diagnóstico.

### Antes de retomar S03 · Ajustes locales y diagnóstico
El acceso directo de Avatar Studio inicia maximizado y conserva el inicio minimizado con -Broadcast. Parser de PowerShell y compilación de C# correctos, apertura visual pendiente. node apps/broadcast/tests/tab-focus-browser.mjs pasó en Edge con perfiles temporales, chat y voz simulados, likes exactos y seguidores. Falta confirmar la configuración del perfil real y la tarjeta visual. La extensión alimenta las metas de Broadcast, el avatar usa TikFinity o el simulador. Una integración opcional de likes de extensión requiere definir prioridad, reinicio y modo manual. No se activó. Retomar S03 desde la validación automática de las 19:01, sin repetir la batería manual. Sin publicar ni pasar a S04.

## Reanudación 1.8 · S03 y mejoras de TikTok

Punto de partida del 27/12/2026 para una sesión corta. Leer esta sección, «Uso de agentes y cuota», instrucciones y README de raíz y de las aplicaciones afectadas. Consultar por tema los criterios originales de S03, REALIZACION.md y las mediciones anteriores, especialmente «Validación física automática» de las 19:01. Revisar git status antes de editar. Conservar todo el trabajo local, incluidos los archivos nuevos sin seguimiento.

**Estado** — D:\MasterRec, rama codex/masterrec-1-7, último commit publicado 668e48d (S02). Referencia de rendimiento aprobada en LIVE 3fdf517. A01–A08, S01 y S02 aprobadas. S08, S08a, S08b, S09 y S09a publicadas. S03 avanzada, local y sin aprobar. 122 unitarias correctas en la última ejecución. Acceso directo de Avatar Studio maximizado, inicio desde Broadcast minimizado, comprobación visual pendiente.

**Cuota y autonomía** — Tech Lead solo por defecto, delegación únicamente por necesidad concreta conforme al plan. Preferencia opcional de interfaz Sol Medium y Standard si están disponibles. No cambiar la configuración de agentes. Reutilizar evidencia, limitar lecturas y pruebas a los cambios, hacer una regresión final. Informar solo de avances importantes, bloqueos o decisiones. Evitar pedir al operador que inicie y pare grabaciones. Como máximo una validación física final si resulta imprescindible.

### 1. Terminar el trabajo técnico de S03

Priorizar la continuidad de la PS5. Ya existen medición por lector y marcas, reutilización de WebCodecs, preparación conjunta en frío, conservación de la reserva H al parar por separado y tres dobles automatizadas con análisis secuencial de seis MKV. No reconstruir esas herramientas. Consultar apps/broadcast/tests/{ps5-window,input-probe,usb-delivery}.mjs. Node 24 y PLAYWRIGHT_PATH de la sesión anterior.

```powershell
node apps/broadcast/tests/ps5-window.mjs 10 --dual-series --synthetic
node apps/broadcast/tests/ps5-window.mjs 90 --dual-series --usb2-video
```

Son alternativas según el ensayo. Ejecutar la física solo con hipótesis nueva y cambio que justifique medirla, USB2 Video libre y PS5 en movimiento. No repetir la batería manual ni mezclar cargas. Sin sonda WGC adicional. La última serie física usó PS5 centrada sin avatar y Studio en vista previa local. Entrada 29,59/29,90/29,95 FPS, 10/2/3 cortes, máximos 408/151/108 ms. Al detener 41/37/41 ms. Seis archivos a ~30 FPS sin duplicados ni descartes declarados por FFmpeg. Cero preparaciones adicionales y sin cortes en el arranque o la parada. Persisten interrupciones espontáneas aunque el compositor mantenga 30 FPS. No atribuirlas aún a USB, GPU, navegador, Studio o Broadcast. La imagen interna de Studio no se midió en esta serie.

Buscar mejoras medibles sin interpolar ni ocultar repeticiones. Conservar motor clásico, 1080 × 1920 a 30 FPS, audio, doble grabación, clips, escenas, programa retenido, avatar y compatibilidad. Evaluar los criterios originales, documentar lo pendiente y proponer cierre al usuario si procede. Solo el usuario aprueba S03. Tras agotar el trabajo técnico viable, abordar por separado las mejoras siguientes, sin pasar a S04.

### 2. Chrome, extensión TikTok y texto a voz

Chrome será el navegador principal. Mantener Edge. Extensión local MasterRec · Enfocar pestaña 1.8.0 en D:\MasterRec\apps\broadcast\tab-extension. En el perfil de Chrome adecuado, abrir chrome://extensions/, activar Modo de desarrollador, Cargar descomprimida, seleccionar esa carpeta y fijar la extensión. Si ya está instalada, recargarla y actualizar la pestaña. No hace falta descargar otra copia ni quitarla de Edge.

Guía actual para el operador cuando ya exista un LIVE. En Broadcast → TikTok LIVE · experimental → Copiar nuevo código. En la pestaña web silenciada www.tiktok.com/@usuario/live del perfil elegido, pegarlo en la extensión → Vincular esta pestaña y comprobar «Vínculo guardado». La vista previa de LIVE Studio por sí sola no proporciona esa pestaña. Voz del chat comienza en Manual en cada sesión. Elegir Todos los aptos o Frases aprobadas según corresponda. Si faltan likes, usar Elegir likes y señalar la cifra exacta. Evitar duplicar TikTok mediante Social Stream Ninja.

El operador tuvo problemas reales de lectura. tests/tab-focus-browser.mjs pasó en Edge con perfiles temporales, filas y TTS simulados. No acredita el perfil real. Investigar emparejamiento y persistencia, reconexión, pestañas en segundo plano, selectores, comentarios, likes, espectadores y seguidores, configuración y funcionamiento de voz. Distinguir vínculo guardado, pestaña detectada y recepción efectiva. Mostrar estado de extensión, comentarios, likes y TTS, último evento, errores y correcciones concretas. Mantener privacidad, moderación e inicio manual de voz. Usar datos sintéticos y perfiles temporales.

### 3. Likes automáticos de Buñuelo Celestial

Hoy la extensión alimenta las metas de Broadcast. El avatar recibe el simulador o TikFinity Desktop con TikFinity · local en Avatar Studio. Integrar el total de la extensión como fuente opcional directa, sin dependencia de TikFinity. Mantener TikFinity, simulador y control manual. Mostrar origen activo y estado, definir prioridad sin sumar proveedores, evitar duplicados y gestionar pérdidas de datos, reconexiones, reinicios y cambios de LIVE. Preservar las cinco transformaciones, metas, efectos y accesorios. Analizar abreviaturas 1.2K, 9.2K, 10K y formatos regionales, hoy ignorados. Distinguir estimaciones de totales exactos y evitar activaciones falsas.

### 4. Alertas de seguidores

Revisar detección desde la extensión, tarjeta en H/V y escenas, cola, duración, deduplicación y voz opcional. Facilitar prueba local previa sin emitir. Guía actual con salidas detenidas — Añadir fuente → Alertas de seguidores → Ambos formatos → propiedades → TikTok → Probar alerta. Ajustar posición por formato. Para voz, Texto a voz → Anunciar nuevos seguidores. Probar panel es privado. La alerta real depende de que aparezca una fila compatible en el chat. Falta validar la tarjeta y la recepción real.

**Límites y entrega** — SOLID, KISS y DRY. Reutilizar conexiones actuales, evitar rediseños e instalaciones innecesarias. Preservar perfiles, proyectos, grabaciones y recursos. No iniciar LIVE ni transmitir, tocar destinos, solicitar cookies, claves o tokens ni ampliar permisos innecesariamente. No publicar, no avanzar a S04. Mantener plan.md y configuración de agentes locales. Registrar aquí decisiones, comandos, resultados y límites. Entregar evaluación de S03, comparativa antes/después, pruebas, cambios separados por área, guía breve para Chrome/TTS/avatar/alertas, limitaciones y propuesta de revisión antes de publicar.

## Registro de reanudación 1.8 · S03, TikTok, Avatar y alertas

### S03 · Evaluación técnica

Se conservó el motor clásico y la optimización local que prepara juntos los codificadores H/V y reutiliza la reserva al parar. En la comparación física ya registrada, los cortes de entrada ≥100 ms durante los primeros 2,2 s pasaron de 6/6 a 0/6 y la mediana de los máximos en doble sola pasó de 252 a 66 ms. En la serie física automática posterior hubo dos preparaciones iniciales, ninguna adicional, máximos al parar de 41/37/41 ms y persistieron 10/2/3 cortes espontáneos. El desfase entre entregas del lector y marcas de origen no identifica el dispositivo responsable.

Regresión nueva con Node 24.22.3, Playwright del runtime local y Edge temporal. `node apps/broadcast/tests/ps5-window.mjs 10 --dual-series --synthetic` pasó. Preparaciones V/H de 550/553 ms, ninguna adicional. Lectura de 30,06/30,03/29,95 FPS con máximos de 41/38/40 ms y al parar 41/44/57 ms. Seis MKV H/V a 30,00–30,02 FPS, máximo PTS de 38 ms, cero pausas de 100 ms y cero repeticiones a ambos umbrales YDIF. Se reutilizó la validación previa de audio, clips y archivos físicos.

Criterio de mejora medible satisfecho para la apertura de doble grabación. Propuesta al operador de aprobar S03 con ese alcance. Quedan por validar continuidad espontánea en el montaje habitual y la imagen interna de LIVE Studio. Las pausas físicas observadas fuera de inicio/parada carecen de una hipótesis nueva demostrable con entrada sintética. Se conserva el registro previo para el siguiente incidente y se omite la repetición manual.

### TikTok y texto a voz

Chrome como navegador previsto para el lector y Edge compatible. La edición conserva la vinculación por perfil y los permisos 1.8.0. El panel diferencia vínculo, respuesta de pestaña, comentarios, seguidores y hora del último evento. Los contadores perdidos se limpian durante la reconexión. La lectura local distingue estimaciones y totales exactos. El botón de voz privada permite activar Web Audio con un gesto en Chrome y el intento de activación pendiente muestra una corrección en 2,5 s. La voz automática arranca en Manual y conserva el filtro y la cola existentes.

### Buñuelo Celestial

La fuente optativa **TikTok · MasterRec extension** toma exclusivamente los contadores validados por la sesión de Broadcast en loopback. Avatar consulta su propio servidor con la autorización local de publicador existente. La muestra vence en cinco segundos y el puente solo entrega el total, la estimación y un identificador opaco de vínculo. Las abreviaturas se muestran sin disparar formas. Un vínculo nuevo inicia otro contador, las lecturas repetidas o decrecientes conservan el máximo y Reconectar mantiene el mismo progreso. **Reset likes** usa el último total exacto como base. Ante cambio de LIVE en el mismo canal se requiere vincular con un código nuevo, porque el DOM disponible identifica el canal. La selección excluye TikFinity mientras se usa la extensión y viceversa. El simulador aporta su propio máximo y el modo manual conserva el control de las formas.

### Alertas de seguidores

Las filas de sistema aceptan variantes compatibles en español e inglés. El filtro por plataforma y nombre normalizado evita repetir tarjeta, cues y voz por el mismo seguidor durante un minuto. El reloj de producción avanza la cola una vez por ciclo para ambas vistas. La prueba queda en vista previa, la tarjeta dura 5,5 s y los elementos con más de 45 s de espera se descartan. La voz sigue siendo optativa. Consulta las guías actualizadas de Broadcast y Avatar Studio para la carga en Chrome, el ensayo privado y la prueba de ambas orientaciones.


### Verificación de la reanudación

- `node --test apps/broadcast/tests/*.test.mjs apps/avatar-screen/*.test.mjs` · 132/132.
- `MASTERREC_TEST_EXTENSION_BROWSER=chrome` con `node apps/broadcast/tests/tab-focus-browser.mjs` · Chrome con perfiles temporales tanto para el lector como para Broadcast. La carga por parámetro de arranque no produjo un lector en esta instalación. Se cargó la carpeta mediante [Extensions.loadUnpacked de Chrome DevTools](https://raw.githubusercontent.com/ChromeDevTools/devtools-protocol/master/pdl/domains/Extensions.pdl) con depuración habilitada solo en el perfil temporal. Pasaron reconexión, navegación, cola de 24 comentarios, moderación, prueba privada de voz con WAV simulado, seguidores y aislamiento de canal. Integración real de los dos servidores locales · ≈1200 dejó el avatar en cero, 125 exactos activaron la primera forma y tras reiniciar el contador, 140 se mostraron como 15. La muestra de seguidores se dibujó en los lienzos H/V.
- `node apps/broadcast/tests/tiktok-resume-browser.mjs` · Edge. Vínculos persistentes al reiniciar navegador, Broadcast y ambos. Apertura individual, revocación y aislamiento de perfil y canal correctos.
- `node apps/broadcast/tests/direction-browser.mjs` · Edge. Pasó Realización con programa retenido y ambas grabaciones sintéticas.
- `node apps/broadcast/tests/avatar-browser.mjs` · Edge. Pasaron estado de origen de likes en Broadcast, exclusión entre proveedores, TikFinity, control de formas, accesorios y conexión del avatar. La captura decodificó 29,95 FPS en H y 30,00 en V, con cero descartes en ambas.
- `ttsInfo()` y `synthesize()` de `apps/broadcast/tts.mjs` por Node · Classic, Clara y Ald generaron WAV RIFF válidos con texto de prueba en memoria. La prueba de reproducción de Chrome usó un WAV simulado.
- `node --check` sobre los JS/MJS modificados y `git diff --check` · correctos.

Siguen pendientes el perfil habitual de Chrome, la recepción de un chat y de seguidores reales, el retorno de audio y video de LIVE Studio y la aprobación de S03. Los ensayos utilizaron perfiles temporales y fuentes sintéticas locales.


### Aprobación del operador · S03

El operador aprueba S03 por la mejora verificada en la apertura de doble grabación y el alcance descrito en la evaluación técnica. Los cortes de arranque de la comparación física pasaron de 6/6 a 0/6 y la mediana del mayor intervalo de entrada de 252 a 66 ms. La continuidad espontánea en el montaje habitual y la recepción dentro de LIVE Studio siguen pendientes de verificación. La aprobación queda registrada en local.

### Chrome habitual · Extensión, voz y preparación comercial

La extensión local ya estaba registrada en el perfil habitual. Se recargó mediante `chrome.runtime.reload()` y se comprobó 1.8.0 desde una segunda página de la extensión. El control de la interfaz de Windows falló en el arranque del entorno aislado. Se usaron dos recursos efímeros de diagnóstico, retirados al terminar. La prueba en Chrome generó con Clásica un WAV de 203 430 bytes, decodificó y renderizó 4,61 s de señal en Web Audio, y dejó disponible la escucha voluntaria en la pestaña de prueba. Chrome no inició la reproducción automática en esa página. [Política de reproducción de Chrome](https://developer.chrome.com/blog/autoplay)

La extensión es la fuente directa de likes exactos. TikFinity es una alternativa cuando la página web solo muestra estimaciones y el proveedor recupera un total exacto. Avatar Studio usa un proveedor externo a la vez. Para el TTS, cerrar el panel dentro de Broadcast y cerrar la pestaña de Broadcast son operaciones distintas. La página aloja el mezclador y la cola. El lector aporta los eventos y el servidor local genera el WAV. Si se pierde la voz, mirar primero si cambia el último comentario del lector y luego si TTS marca audio bloqueado, error o monitor desactivado. Un fallo con el sitio real puede producirse antes de llegar a la síntesis. [Temporizadores de Chrome en segundo plano](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)

Para ampliar las voces retro, el eSpeak NG instalado generó PCM distinto con `es-419+m1`, `+m2`, `+f1` y `+f2`, además de las variantes Clásica `+m3` y Clara `+f3`. Las cuatro candidatas pueden evaluarse como voces nuevas sin agregar un motor. Para incorporarlas, ampliar el catálogo permitido de `tts.mjs` y del API, resolver cada ID a una variante fija en `tts.py`, y mostrar solo las disponibles en el selector. Conservar los IDs de voz guardados en los perfiles y comparar las candidatas con el mismo texto y volumen antes de elegir nuevos presets. La compilación avisó que carece del sintetizador Klatt, por lo que se excluye ese candidato. La prueba de PCM no acredita equivalencia de timbre con una voz Loquendo. Para voces comerciales específicas, consultar la edición y la licencia de Vocalizer, cuyo catálogo incluye voces como Jorge, Carlos y Soledad. El nombre de catálogo no confirma equivalencia con la edición clásica. [Variantes eSpeak NG](https://github.com/espeak-ng/espeak-ng/blob/master/docs/voices.md) · [Catálogo Vocalizer](https://docs.nuance.com/nuance-vocalizer-for-enterprise/voc-dev/lang.html)

Para monetizar el contenido, revisar los derechos del texto y de la voz concreta. La GPL de eSpeak NG distingue el motor de la salida generada. La ficha local de Ald atribuye Unlicense al corpus y CC0 a su voz base. La redistribución de un motor o modelo requiere su propia revisión. Si se quiere condicionar lecturas a regalos, verificar primero las reglas de monetización y elegibilidad de TikTok aplicables a la región y a ese formato. Esta sesión mantiene la lectura moderada y el arranque en Manual. [GPLv3 §2](https://gcc.gnu.org/onlinedocs/gcc-14.2.0/libstdc%2B%2B/manual/manual/appendix_gpl.html) · [Corpus Ald](https://huggingface.co/datasets/rmcpantoja/Ald_Mexican_Spanish_speech_dataset) · [Diamantes de TikTok](https://support.tiktok.com/en/business-and-creator/video-gifts-on-tiktok/diamonds)


### Prioridad de voz · Entonación y pronunciación

El operador prioriza la entonación y la pronunciación por encima del timbre robótico. Se dejó en Chrome una comparación local de Clásica y Ald con la misma frase que contiene pregunta, exclamación y pausa. Ambos WAV se cargaron en la pestaña sin enviar texto a un servicio remoto. Para otra candidata local, la ficha de Claude de Piper documenta español de México y corpus Apache 2.0. Para estilos conversacionales y expresivos, Azure lista JorgeNeural y DaliaNeural de México. Los términos del servicio permiten el uso comercial de la salida de voces preconstruidas del nivel de pago. La comparación debe medir prosodia de los mismos mensajes y latencia antes de añadir un proveedor. [Ficha de Claude](https://huggingface.co/rhasspy/piper-voices/blob/main/es/es_MX/claude/high/MODEL_CARD) · [Voces y estilos de Azure](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/language-support?tabs=tts) · [Términos de Azure](https://www.microsoft.com/licensing/terms/en-US/product/MicrosoftAzure/all)

Se corrigió la adaptación fonética para conservar completos los nombres con arroba aunque incluyan puntos o guiones. Por ejemplo, `@canal.live` queda intacto y el término aislado `live` se sigue leyendo como «láiv». Se verificaron nombres, puntuación, palabras cortas y términos comunes con Python 3.10. Los ejemplos de nombres o palabras que más fallen servirán para decidir las siguientes entradas del diccionario.


### Regresión local · Cambio a la pestaña de música

`MASTERREC_TEST_EXTENSION_BROWSER=chrome`, Node 24 y Playwright del runtime local. `node apps/broadcast/tests/tab-focus-browser.mjs --dashboard-background` pasó con perfiles temporales. Se cerraron los paneles de voz y TikTok, se activó otra pestaña en el mismo contexto y se comprobó pérdida de foco en Broadcast. El comentario sintético llegó desde la extensión, se solicitó su WAV de prueba y terminó la lectura con Broadcast todavía sin foco. La emulación de foco de Playwright se desactivó para esta parte. Chrome en automatización mantuvo `visibilityState=visible` incluso con otra pestaña al frente, por lo que la prueba acredita el cambio de foco. La suspensión o descarte por ahorro de memoria y el incidente en un LIVE real siguen pendientes.

Pasaron ocho unitarias de voz y enlace TikTok, la comprobación de sintaxis de la prueba Chromium y `git diff --check`. Tras la corrección del diccionario, Clásica y Ald generaron WAV RIFF válidos con un nombre de usuario y el anglicismo aislado. Las pruebas se hicieron en local.


### Peticiones musicales y lectores con Chrome minimizado

El comando reportado `musica-cancion:"my name is mud"` usaba otra sintaxis. Se admite ese formato junto al histórico `-musica:cancion:"…"`. La recepción sigue disponible desde TikTok y Kick con las peticiones habilitadas. El panel **Acciones → Peticiones musicales** añade el widget a los formatos activos de la escena y completa los que falten sin duplicar la capa existente. La cola sigue aceptando mensajes aunque la escena no tenga el widget.

El servidor local marca el ritmo de los lectores vinculados de TikTok, Kick y YouTube Music. Las consultas activas vuelven a arrancar con la respuesta de red, a intervalos equivalentes, aunque Chromium retrase los temporizadores de la página. Se conserva la recuperación del vínculo y la protección de la pestaña ya implementadas. La conexión requiere páginas abiertas en ejecución y las filas de chat siguen dependiendo de lo que publica TikTok en su página web. La prueba usa la pestaña web de TikTok en Chrome, distinta de la aplicación LIVE Studio.


Verificación local con Node 24 y Playwright del runtime local. Pasaron 132 pruebas unitarias y `git diff --check`. `node apps/broadcast/tests/tiktok-resume-browser.mjs` en Edge comprobó el comando reportado antes de añadir la fuente, un único widget incluido en horizontal y vertical, el comando anterior por Kick, la pausa, los duplicados, el orden de la cola y los reinicios. `node apps/broadcast/tests/workspace-browser.mjs` pasó también.

Con `MASTERREC_TEST_EXTENSION_BROWSER=chrome`, `node apps/broadcast/tests/tab-focus-browser.mjs --minimized` pasó con las dos ventanas temporales en estado minimizado confirmado por Chrome. Se retrasó el temporizador de consulta del chat a 60 s y se suprimió la llamada periódica de metadatos en la página. El comentario simulado de TikTok llegó y se completó su lectura con un WAV de prueba. También se actualizó el metadato simulado de YouTube Music. La prueba acredita la ruta local y el estado minimizado. La actualización del DOM de un LIVE público requiere una comprobación aparte.


Para el contraste público, se abrió el listado de TikTok LIVE en un perfil temporal sin sesión y con el tráfico del reproductor bloqueado. El listado no presentó enlaces de LIVE utilizables en ese contexto. Falta un enlace directo activo para probar la llegada de filas reales, sin escribir en el chat.

### Contraste con un LIVE público facilitado por el operador

Chrome con perfil temporal sin sesión y Broadcast local con TTS en Manual. Se permitió la solicitud de entrada como espectador que hizo la página de TikTok. Se bloquearon la reproducción multimedia y las rutas de envío de mensajes. La página del canal devolvió HTTP 200 y la extensión se vinculó. Se tomaron 20 s con la ventana visible y 25 s con estado minimizado confirmado por Chrome. El enlace siguió activo en ambas condiciones. El endpoint de entrada a la sala devolvió HTTP 403 y no se estableció un WebSocket de chat. En ambos intervalos se observaron cero filas compatibles en la página y cero eventos en Broadcast. Esta prueba acredita el vínculo con la página durante la minimización. La entrega de comentarios reales queda sin verificar para este acceso temporal.



### Contraste en el perfil habitual del operador

Se usó un receptor temporal en loopback con la lógica de enlace de Broadcast. Los códigos de sesión se limitaron al canal facilitado y se emitieron sin guardar una nueva vinculación en Chrome. El receptor solo contó lecturas y eventos en memoria. La visibilidad provino de la pestaña de Chrome, sin controlar el reproductor ni el chat.

- Primera pasada. Con la pestaña visible se recibieron dos comentarios antes de minimizar. En el tramo con la pestaña oculta se registraron 249 respuestas correctas, cero comentarios y cero consultas sin respuesta. Al volver a mostrarla llegaron tres comentarios durante el resto de esa toma.
- Segunda pasada. Se recibieron 22 comentarios en 522 lecturas antes de minimizar. Chrome volvió a reportar la página visible a los 47 s de ocultarla, antes de que se cumpliera el objetivo de tres minutos. En el tramo oculto se registraron 268 respuestas correctas, cero comentarios y cero consultas sin respuesta. Tras volver a estar visible llegaron 17 comentarios en los primeros 16 s.

El enlace siguió activo durante los dos tramos ocultos. La distribución de eventos apunta a una interrupción o acumulación en el tramo de la página y sus filas de chat. Esta prueba no distingue si TikTok aplazó el renderizado de las filas o si el lector no pudo leerlas estando ocultas. Falta una pasada continua de tres minutos, idealmente con una vista del mismo chat en otro dispositivo como referencia.



### Instrumentación para separar DOM y lector de TikTok

El lector admite un diagnóstico solicitado por un receptor local vinculado. Compara el texto bruto de las filas del chat con las filas que pasan los filtros de visibilidad y con los eventos entregados. El mensaje de diagnóstico contiene únicamente contadores. El servidor de producción ignora el campo adicional, la extensión no solicita permisos nuevos y la lectura normal conserva su comportamiento. La extensión local del perfil habitual se recargó para poder hacer la prueba.

En el enlace público anterior se detectaron seis filas y cero descartes de visibilidad. Durante esa referencia visible también hubo cero comentarios nuevos, por lo que el tramo corto no sirve para atribuir la falta de eventos al estado oculto. El código preparado para una toma de 20 minutos venció antes de vincularse. El operador indicó que usará otro LIVE. Se necesita un enlace con chat activo y una referencia visible con mensajes antes de minimizar.

Verificación local con Node 24. Se simuló por separado una fila nueva en el DOM sin rectángulo de diseño y un chat inmóvil. El contador bruto detectó la fila local aun cuando el filtro la omitió. En la restauración la fila llegó por la ruta normal. Con el diagnóstico desactivado el campo desapareció. Pasaron también las nueve unitarias de enlace de pestañas y TikTok.


La regresión de extensión y TTS pasó en Chrome con `MASTERREC_TEST_EXTENSION_BROWSER=chrome` y `node apps/broadcast/tests/tab-focus-browser.mjs --minimized`, con perfiles temporales y chat sintético.

En el intento con otro LIVE, la extensión mostraba que no encontraba el lector y el receptor local no recibió una solicitud de código. Se reprodujo un caso equivalente al pasar de un canal a otro con navegación interna: el lector conservaba la ruta inicial de la pestaña. Ahora confirma la ruta actual para vincular y mantiene la validación del canal de cada sesión de lectura. Se verificó que el vínculo previo se revoca y que el nuevo canal puede responder sin recargar después de una navegación entre LIVE. La integración de Chrome también pasó con el cambio de canal mediante navegación interna. Se recargó la extensión local y se preparó una página temporal para generar el código en el momento de usarlo.

### Resultado real del diagnóstico de chat con Chrome minimizado

LIVE público facilitado por el operador, con el chat abierto en su perfil habitual y un vínculo de diagnóstico de solo lectura. La toma excluyó los cambios de pestaña previos al aviso de minimizar. En la referencia visible, 179 consultas correctas detectaron 9 filas nuevas de comentarios en el DOM y entregaron los 9 comentarios. Con la pestaña oculta durante 980 s (16 min 20 s), las 5710 consultas devolvieron diagnóstico válido. Hubo cero filas nuevas, cero comentarios, cero descartes por visibilidad y cero consultas sin respuesta. Las 15 filas conocidas siguieron siendo legibles. Se detectaron 240 cambios en el texto del contenedor en ese tramo, que por sí solos no son comentarios nuevos. Durante los primeros 53 s tras restaurar llegaron 31 filas nuevas y los 31 comentarios correspondientes. El operador pidió restaurar antes de los 20 min previstos.

En esta toma el enlace y la lectura de las filas existentes siguieron activos. TikTok dejó de añadir filas compatibles a la lista del chat mientras Chrome marcaba la página como oculta. El lector no descartó filas por visibilidad. La prueba observa el DOM y no determina qué mensajes recibió TikTok internamente durante ese intervalo. El receptor temporal se cerró al terminar.



### TikFinity Desktop como fuente opcional de comentarios

Broadcast escucha `ws://localhost:21213/` cuando el operador activa **Usar TikFinity Desktop para los comentarios**. Usa la API de eventos existente como entrada y reutiliza la moderación, mezcla, TTS, encuestas y peticiones musicales de MasterRec. En este modo se excluyen los comentarios de TikTok recibidos por la extensión y por Social Stream Ninja. Se conserva el enlace de la extensión para sus contadores y otros eventos. Al cambiar de fuente, la voz vuelve a Manual y se vacían las lecturas automáticas pendientes. Al abrir Broadcast, la opción empieza apagada. El WebSocket local reintenta si el cliente de escritorio deja de responder. [API de TikTok LIVE de TikFinity](https://tikfinity.zerody.one/es/tiktok/dapi)

La prueba `MASTERREC_TEST_EXTENSION_BROWSER=chrome`, `node apps/broadcast/tests/tab-focus-browser.mjs --minimized` pasó con las dos ventanas de Chrome minimizadas y un WebSocket de TikFinity simulado. Se comprobó lectura de comentarios válidos, exclusión de comentarios provenientes de la extensión, moderación, deduplicación al reconectar y peticiones musicales. Una comprobación local adicional validó los dos formatos de datos, los tamaños permitidos, el historial explícito y los eventos ajenos al chat. No se encontró un proceso de TikFinity Desktop escuchando en el puerto 21213. Queda pendiente el ensayo con el cliente real conectado al LIVE, con las salidas de Broadcast detenidas.
Prueba posterior sin LIVE con TikFinity Desktop instalado. Broadcast temporal en el puerto 24968 y Chrome sin interfaz ni salida de audio, mediante Playwright. Con el puerto local real, Broadcast mostró TikFinity conectado y conservó la voz en Manual. En un segundo contexto, se simuló solo el WebSocket con un evento de chat y se comprobó que `/api/tts` devolvió 199 500 bytes de WAV con señal del sintetizador local. Queda pendiente validar comentarios procedentes de TikTok y su continuidad con Chrome minimizado. El catálogo público de TikTok no documenta una API para leer el chat LIVE. TikFinity remite al esquema de TikTok-Live-Connector. Una conexión propia basada en ese cliente sería experimental y dependería de un protocolo no oficial.


## MasterRec 1.8 · Plan de conexión directa al chat de TikTok

**Primera implementación local, con validación parcial.** S03 sigue aprobada. Este trabajo pertenece a las mejoras de TikTok de 1.8. El objetivo es introducir un @usuario en Broadcast y recibir comentarios aunque la pestaña de TikTok esté cerrada y la ventana de Broadcast esté minimizada. Broadcast debe seguir abierto para sintetizar, mezclar y reproducir la voz. La primera entrega cubre comentarios, TTS, encuestas y peticiones musicales.

### Decisión y alcance

En el diagnóstico anterior hubo 5 710 consultas válidas al DOM durante 980 s oculto y cero filas nuevas. Reutilizar esa evidencia y las pruebas previas de TikFinity. Trasladar la recepción a Node permite medir por separado la llegada a Broadcast, la entrega al navegador y la reproducción. Mantener disponibles TikFinity Desktop y la extensión como alternativas seleccionables.

Evaluar `tiktok-live-connector` como dependencia opcional del servidor de Broadcast. Antes de integrarla, comprobar versión publicada, licencia, compatibilidad con Node 24, límites y datos enviados a terceros. Fijar la versión probada y cargarla solo al elegir conexión directa. El cliente es extraoficial y depende de Euler Stream para la firma de conexión, con límites de uso. El servicio puede intervenir también en la resolución de la sala. Usar solo lectura pública por @usuario, sin sesión de TikTok, cookies del perfil ni claves del operador. Si cambia ese requisito, dejar la opción directa como no disponible y explicar la causa. [Documentación del cliente](https://github.com/zerodytrash/TikTok-Live-Connector) · [API de eventos de TikFinity](https://tikfinity.zerody.one/es/tiktok/dapi)

### Orden de implementación

1. **Probar el recorrido sin LIVE.** Definir un adaptador sustituible en el servidor con conectar, desconectar, estado y comentario. Inyectar una sala sintética en pruebas. Cada evento incluye sala, ID de mensaje como texto, autor, comentario y hora de recepción. En Acciones rápidas → TikTok LIVE, añadir **Probar comentario en privado**. Una frase de prueba debe pasar por la normalización y el filtro y sonar por la escucha privada. Separar la prueba del programa, los widgets, los votos y la cola musical. Mostrar si falló el filtro, la síntesis o el audio. El ensayo funciona sin cuenta, red externa ni TikFinity.
2. **Conectar por @usuario.** Ofrecer **Conexión directa · experimental**, **TikFinity Desktop** y **Extensión** en un selector de origen. Conservar el modo actual al abrir. Validar el identificador en el servidor y ofrecer Conectar y Desconectar. Mostrar canal, estado de sala, último comentario recibido y estado de voz. Distinguir canal fuera de línea, sala conectada en espera, recepción activa, reconexión, límite del proveedor y fin de LIVE. Un periodo de silencio por sí solo no implica desconexión.
3. **Entregar los eventos a Broadcast.** Mantener una sola conexión por sesión activa en Node. Usar un flujo HTTP local mediante `fetch` con los controles existentes de origen y token en `server.mjs`. Enviar los eventos a medida que llegan para evitar depender de temporizadores de una pestaña oculta. En `web/studio.mjs` enrutar los comentarios a `chatWidget.live` y reutilizar `chatGate`, TTS, encuestas y peticiones. Excluir entradas duplicadas de TikTok por TikFinity, extensión y Social Stream Ninja. Mantener Kick independiente. Al cambiar de origen o canal, cortar las lecturas automáticas, vaciar pendientes y volver a Manual.
4. **Recuperar la conexión.** Desactivar el historial inicial y deduplicar por sala e ID, conservando la memoria acotada al reconectar a la misma sala. Usar el filtro temporal existente si falta ID. Descartar eventos tardíos de sesiones anteriores. Reintentar fallos transitorios con espera creciente y respetar las pausas del proveedor. Detener los reintentos al desconectar, cerrar la sesión o terminar el LIVE. Si cambia la sala, avisar y requerir reactivar la voz. Permitir cambiar de origen manualmente ante un fallo. Registrar solo contadores, tiempos y categorías de error.
5. **Ampliar tras validar el chat.** Tratar likes exactos para Avatar Studio y avisos de seguidores como entregas posteriores con un origen por tipo de evento y canal. Mientras tanto, identificar el origen de esos eventos y evitar mezclar canales distintos. Para monetizar el TTS más adelante, validar la identidad estable de quien envía el regalo y del autor del comentario, el fin de racha y la deduplicación antes de asignar una lectura. La primera entrega mantiene la política de voz actual.

### Validación y decisión de uso

- **Automática sin LIVE.** Perfil temporal, proveedor sintético y salidas detenidas. Ensayar canal fuera de línea, pérdida de conexión, límite de uso, reconexión, historial, duplicados, mensajes filtrados, dos comentarios iguales con IDs diferentes, sala nueva y cancelación durante la conexión. Confirmar una sola petición para `musica-cancion:"my name is mud"` con búsqueda y reproducción externas desactivadas. Verificar el voto y una síntesis real con audio decodificable. Comprobar que la prueba privada deja intactas las colas del programa.
- **Chrome minimizado.** Automatizar una serie de 20 min con el emisor sintético en Node, sin pestaña de TikTok y con TikFinity desactivado. Enviar un comentario breve cada 15 s y comparar los 80 IDs esperados con recepción, aceptación e inicio de reproducción. Medir p95 y máximo por etapa en visible y minimizado, con audio de prueba silenciado. Exigir 80 entregas y 80 reproducciones únicas, ninguna lectura atrasada al restaurar y cero lecturas de historial. Probar las ráfagas por separado para distinguir límites de cola de pérdidas de transporte.
- **Regresión prevista.** Ampliar la integración existente con el proveedor simulado. Ejecutar desde la raíz `node --test apps/broadcast/tests/*.test.mjs`, `node apps/broadcast/tests/tab-focus-browser.mjs --minimized` con `MASTERREC_TEST_EXTENSION_BROWSER=chrome` y `node apps/broadcast/tests/chat-window-browser.mjs --voice`. Comprobar el regreso a TikFinity y a la extensión, voz en Manual, independencia de Kick y ausencia de mensajes de prueba en H, V y programa retenido.
- **Validación externa posterior.** Cuando el operador elija un LIVE público ya activo, observar en solo lectura con salidas detenidas. Comparar el mismo intervalo visible y minimizado contra una referencia independiente con actividad confirmada, manteniendo un único origen de voz. Si falta actividad de referencia, el resultado es inconcluso. Mantener el lector como experimental hasta confirmar recepción continua, ausencia de relecturas y recuperación tras un corte. El ensayo local por sí solo acredita el recorrido interno.

### Registro de la implementación y primera prueba pública

La prueba del operador con Broadcast minimizado durante 20 minutos terminó con 52 comentarios acumulados de @canal3 y el conector directo activo en la captura. Sin un contador de partida o una marca de restauración no se puede calcular cuántos llegaron durante el tramo. La captura muestra el TTS listo para leer. Queda sin confirmar la reproducción durante ese tramo.

Se incorporó **Últimos mensajes leídos** al menú de widgets de escena. El comentario nuevo aparece al comenzar su audio y el anterior queda debajo en una tarjeta reducida. El nombre y el texto hablado se dibujan en el programa. Las fotos disponibles se cargan por el proxy de imágenes validado y las iniciales cubren los demás casos. Las pruebas de voz privada no alimentan el widget.

### Pausa y controles de voz en Broadcast

Se ajustó la pausa mínima y predeterminada a 2 s, conservando los valores mayores válidos. El reproductor comprueba el intervalo desde el fin de la lectura anterior también en el reloj de audio. Acciones rápidas y Stream Tools comparten los controles y el estado de la misma cola. Prueba local en Edge temporal con tres comentarios sintéticos, voz local silenciada, cambio de pausa desde ambos paneles y regreso a Manual. Pasaron las 125 pruebas unitarias de Broadcast.

### Sesión 1.8 · Revisión y mejoras de UI/UX en Broadcast y Avatar Studio

**Revisión local realizada.** El Tech Lead delegó ambas interfaces en `ui_ux_designer` (Sol, medio). Se tomó de TikFinity la agrupación por tarea y el estado visible del enlace, sin añadir dependencias. El alcance revisado fue el siguiente.

1. **MasterRec Broadcast.** Recorrer preparación y cambio de escena, incorporación de fuentes y widgets, conexión de TikTok, TTS, música y alertas. Revisar la navegación entre Acciones rápidas, Stream Tools y Sonidos y música. Detectar controles difíciles de encontrar, estados contradictorios y paneles que quitan espacio a la vista previa.
2. **Avatar Studio (Avatar Center).** Revisar selección y previsualización del personaje, formas, accesorios, efectos, metas de likes y cambio entre modo manual y automático. Comprobar que se entienda qué origen está activo, qué se verá al aire y cómo recuperar la conexión con Broadcast.
3. **Priorizar e implementar.** Corregir primero las acciones que puedan interrumpir el directo o causar errores de operación. Después reducir pasos y desplazamientos en tareas frecuentes. Unificar nombres, jerarquía, contraste, foco de teclado y estados de conexión donde la revisión detecte diferencias. Conservar los accesos rápidos útiles y el uso independiente de cada aplicación.
4. **Validar.** Comparar antes y después con las mismas tareas, capturas locales y número de pasos cuando corresponda. Comprobar ventanas pequeñas y maximizadas, ambas aplicaciones por separado y juntas, formatos horizontal y vertical y programa retenido. Usar perfiles temporales y datos sintéticos con las salidas detenidas. Registrar hallazgos por prioridad, cambios realizados, pruebas y pendientes en este plan.

**Hallazgos y cambios.** Prioridad alta en Avatar Studio porque no se distinguía la previsualización local del enlace con Broadcast. Avatar Capture ahora señala conexión, recuperación o vista local sin prometer que la fuente esté al aire. A 760 × 620 la vista previa empezaba a 874 px y ahora a 235 px. Desde 651 px queda junto a personaje, transformación, metas y efectos. Accesorios devuelve el foco al cerrar. En Broadcast, TikTok pasó de dos acciones a una y admite teclado. Se unificó «Detener voz y vaciar cola». Se conservaron los accesos duplicados a TTS porque operan la misma cola y evitan cambiar de panel en directo. Se comprobaron música, widgets, selección de escenas, voz en Acciones, Stream Tools y Sonidos y música, likes manuales y automáticos y edición de metas.

**Evidencia local.** Edge temporal a 1600 × 900, Broadcast a 830 × 680 y Avatar a 760 × 620 sin desbordamiento horizontal. Capturas antes y después en `%TEMP%\masterrec-ui-before-wTf9EF` y `%TEMP%\masterrec-ui-after-WjIzcD` con el ensayo temporal `masterrec-ui-settings.mjs`. En workspace-browser la selección de una fila desplazaba la ventana también con la interfaz previa. Se restablece el desplazamiento medido antes de comparar las dos capas. Pasó el recorrido completo, incluidos 1024, 1366 y 1600 px y programa vertical retenido.

### Sesión 1.8 · Alertas de regalos de TikTok

**Implementada y verificada localmente.** El Tech Lead integró el evento gift de la conexión directa existente. TikTok conserva la gestión del saldo y las recompensas. S03 sigue aprobada y S04 no se inició. Criterios de la entrega.

1. Normalizar el evento de regalo en el conector directo. Conservar sala, ID del mensaje, identificador del remitente, nombre y foto si está disponible, regalo, grupo de racha y cantidad. Comprobar el significado de los campos con la versión instalada del cliente. Usar el nombre del regalo cuando esté disponible.
2. Emitir un agradecimiento por cada regalo individual o racha completada. Ignorar las actualizaciones intermedias de racha y los duplicados dentro de la misma sala incluso al reconectar. Aislar los eventos al cambiar de LIVE. Acotar la cola visual y permitir que una ráfaga de regalos conviva con la voz del chat.
3. Añadir **Alertas de regalos** como widget configurable por escena y formato. Mostrar remitente, regalo y cantidad. Reutilizar el diseño de alertas, la carga validada de fotos y la cola de voz local. Ofrecer voz de agradecimiento opcional y una prueba privada. Las reglas que habiliten lecturas por regalos quedan para una entrega posterior.
4. Validar con regalos sintéticos que se vea una alerta por regalo, una por racha completada y ninguna por repeticiones. Probar reconexión, cambio de sala, ráfagas, voz activada y desactivada, ambas orientaciones y programa retenido. Ejecutar las pruebas unitarias de Broadcast y la integración de navegador que corresponda. Registrar resultados, comandos y límites. Mantener las salidas detenidas y usar perfiles temporales, sin iniciar un LIVE ni publicar.

**Decisiones.** Según el cliente 2.6.0 y WebcastGiftMessage v3 instalados, se usa gift.type 1 para rachas, repeatEnd 1 para el cierre y repeatCount como acumulado. El servidor filtra historial y clientes obsoletos. Conserva 4096 claves en memoria por proceso, separadas por sala, con ID de mensaje y grupo de racha por remitente y regalo. Sin claves fiables se aplica una ventana de 5 s que puede agrupar regalos idénticos. Reiniciar el servidor o expulsar claves elimina esa protección. El evento normalizado incluye senderId cuando existe. Para monetización queda validar la misma identidad estable en comentarios, exigir un cierre verificable y definir derechos de lectura. No se asignan créditos ni se altera el cooldown.

**Operación.** Fuentes → Alertas de regalos permite posición, tamaño, visibilidad e iniciales por formato. Se reutiliza la carga validada de fotos. Tarjeta de 5,5 s, hasta diez pendientes y caducidad de 45 s. El simulador privado ofrece ×1 y ×12. La voz al aire exige activar Agradecer regalos y un modo automático. Usa frases fijas sin nombres, cola compartida y prioridad del chat frente a avisos. Una ráfaga puede perder tarjetas o avisos. Las metas de regalos siguen manuales.

**Pruebas desde la raíz.** Node 24.22.3, PLAYWRIGHT_PATH del runtime local y Edge con perfiles temporales. Pasaron `node --test --test-reporter=dot apps/broadcast/tests/*.test.mjs apps/avatar-screen/*.test.mjs` (127 + 10), `git diff --check` y `node apps/broadcast/tests/<archivo>` para gifts-browser.mjs, tab-focus-browser.mjs, workspace-browser.mjs, avatar-browser.mjs y quick-audio-browser.mjs. direction-browser se interrumpió y no cuenta como aprobado. La prueba de regalos inyectó eventos, audio WAV silencioso y un proyecto sin direction ni ajuste de regalos. Verificó H/V, configuración independiente, fallo de foto, retención vertical, voz desactivada y privada, ráfaga de 30 y comentario. En 3 s de ráfaga hubo 181 callbacks de animación en Edge, intervalo p95 de 16,8 ms y máximo de 17,8 ms. Son tiempos del navegador, no FPS codificados. Las 24 entradas de tab-focus llegaron a la lista en 214 ms.

**Pendiente.** Confirmar campos con regalos reales solo en una sesión autorizada, calidad audible de las voces y carga sostenida con dispositivos físicos y Broadcast minimizado. Sin LIVE ni publicación en esta sesión. No se requirió otro especialista.

### 1.8 · Usuario habitual de TikTok en Broadcast

Por decisión del operador, el panel muestra solo la conexión directa. Se conservan los adaptadores anteriores para compatibilidad sin reactivar la extensión al arrancar. La lista local guarda únicamente identificadores públicos normalizados, sin enlaces, credenciales ni datos de proyecto. Guardar o elegir un usuario lo coloca primero. Conectar es manual y permite probar otro canal sin cambiar el habitual. Avatar Studio mantiene sus proveedores independientes. La vía directa de Broadcast cubre comentarios y regalos, sin likes, entradas ni seguidores de la extensión. Se verificó con Node 24 y Edge temporal mediante `node --test apps/broadcast/tests/tiktok-direct.test.mjs` y `node apps/broadcast/tests/gifts-browser.mjs`, incluyendo lista, duplicados, recarga, olvido y ausencia de conexión al abrir.

### 1.8 · Voz en Acciones rápidas y estabilidad del desplazamiento

Por petición del operador, la configuración completa de voz se concentra en Acciones rápidas. Se retiraron el duplicado de Stream Tools y el panel de Sonidos y música. TikTok y la fuente de regalos abren el mismo bloque lateral. Un solo selector controla la lectura. Se conserva la serialización de voz. El historial de 30 mensajes tiene desplazamiento propio y espacio reservado, al igual que los estados variables. El panel lateral queda fuera del anclaje automático de scroll del navegador.

En Edge temporal a 1440 × 900, `node apps/broadcast/tests/gifts-browser.mjs` midió 0 px de movimiento máximo de la página, la barra lateral y el botón de conexión al recibir 60 mensajes sintéticos con los ajustes abiertos. También se comprobó la voz con audio simulado y la composición H/V. Sin conexión a un LIVE real.

### 1.8 · Likes, seguidores y sonido de regalos

El conector 2.6.0 entrega WebcastLikeMessage.total como cadena decimal y emite follow al procesar mensajes sociales de seguimiento. Broadcast usa el máximo total exacto por sala, sin sumar deltas ni estimaciones. Reporta muestras a las metas con permanencia y expone el total por el enlace local existente de Avatar Studio. La sesión opaca conserva la referencia de Reset likes ante reconexiones a la misma sala. Un cambio de sala la reinicia. En Buñuelo Celestial, marcar TikTok · Broadcast y Automatic · likes. Continúa disponible el control manual. Los seguidores pasan por la alerta, la voz y las metas existentes. Se conservan hasta 2048 identificadores de seguidores por sala activa.

Sonido de regalos usa el reproductor de la ruleta con preferencias globales independientes, apagado por defecto. Puede reproducir la campanilla o un archivo del operador de hasta 10 MB. Se limita a 3,3 s y se lanza al activar una tarjeta de la cola, una vez para los formatos visibles. El ensayo es privado. No se modifican los recursos existentes.

**Voz inicial.** Al conectar TikTok se pregunta una vez si se activa el TTS. Aceptar abre los ajustes, prepara el audio con el gesto del operador y activa Todos los aptos con Escuchar a la par marcado. Al abrir Broadcast se recupera la escucha local incluso si un proyecto anterior la tenía apagada. Antes de aceptar, al descartar el aviso, detener la cola o desconectar, la lectura automática queda apagada. Los reintentos de transporte conservan la elección y las conexiones manuales nuevas vuelven a preguntar.

**Verificación.** Node 24 y Edge temporales, sin LIVE. Pasaron 138 pruebas con `node --test --test-reporter=dot apps/broadcast/tests/*.test.mjs apps/avatar-screen/*.test.mjs` y las integraciones de Broadcast `gifts-browser.mjs`, `tab-focus-browser.mjs` y `node apps/broadcast/tests/direct-avatar-browser.mjs --voice`. El proveedor simulado se inyecta únicamente en el proceso de prueba. Se comprobaron los dos servidores, transformaciones a 125 y 500 likes efectivos, reinicio, reconexión, cambio de sala, seguidor duplicado, WAV persistente y una reproducción por racha, además de la prueba de la ruleta. La síntesis real de Ald para «Hola» entregó señal a la escucha de Web Audio con Edge silenciado. Quedan sin verificar el dispositivo físico, la sesión del operador y las condiciones de un LIVE real.

### Antecedentes del conector directo

Broadcast ofrece **Conexión directa** por @usuario o enlace de TikTok. Instalada la dependencia opcional `tiktok-live-connector` 2.6.0 con Node 24.22.3 y `npm ci --ignore-scripts` disponible para reproducir la instalación. El servidor abre una sola conexión de solo lectura y entrega comentarios por HTTP local con token. Cambiar de origen o desconectar vuelve a voz Manual. La prueba privada recorrió el filtro y completó una reproducción con síntesis real.

La sonda del cliente recibió 10 comentarios de @canal1 en 8 s antes de cerrar Chrome. Durante la prueba con @canal2 terminó el LIVE y el ensayo agotó su tiempo de espera. Con @canal3, Broadcast temporal en el puerto 24979 y Edge aislado recibieron cinco comentarios, sintetizaron dos lecturas e iniciaron ambas. Se observó una reproducción completa antes de cortar la prueba. El operador informó que había cerrado Chrome. Windows detectó procesos de Chrome y una comprobación posterior encontró una ventana, así que la ausencia completa de Chrome durante la muestra quedó sin confirmar. La prueba registró cero conexiones a TikFinity y usó voz silenciada y salidas detenidas. No se guardaron mensajes ni nombres del chat. Pasaron 125 pruebas unitarias de Broadcast y `node apps/broadcast/tests/tab-focus-browser.mjs` en Edge. Queda pendiente la serie de 20 min y la continuidad con Broadcast minimizado.
También pasaron con Node y perfiles temporales los ensayos de apps/broadcast/tests/ direction-browser, neon-browser, gifts-browser, tts-antispam-browser, audio-trim-browser y avatar-plaza-browser (.mjs), incluida grabación doble y salida vertical retenida.

## Avatar Studio 1.8 · Primera entrega de Directo · 31/12/2026

S00 publicado y verificado contra origin/codex/masterrec-1-7 en dbafa0b. Se autorizó publicar esta primera entrega en la misma rama, sin etiqueta. Se excluyen comparativas locales y adjuntos del chat. Tech Lead asumió la interfaz y la integración lingüística. QA revisó de forma independiente 1366 × 768 horizontal ES y 760 × 620 vertical EN. Se unificó «Me gusta» en el estado español. El zoom deliberado puede recortar las alas dentro del lienzo vertical. Se conserva la composición de salida.

Directo mantiene el mismo canvas, motor, conexión, controles flotantes y animación base. El catálogo ofrece doce reacciones y hasta seis favoritas por perfil. Personalizar y Configuración reutilizan los editores actuales con categorías y selector de idioma. Los diccionarios no requieren dependencias. El adaptador de textos heredados conserva el original de cada nodo y evita editar campos de usuario. La prueba de idioma incluye el texto de un neón y la cancelación del reinicio.

Verificación desde la raíz con Node 24.22.3, Edge, PLAYWRIGHT_PATH y perfiles temporales, sin emisiones públicas.

- node apps/avatar-screen/live-browser.mjs pasó en 760 × 620, 1024 × 768, 1366 × 768, 1600 × 900 y 1920 × 1080, en ambos idiomas y formatos. Se mantuvieron la reacción en bucle, el panel externo, el lienzo de captura y la forma.
- node apps/avatar-screen/preview.test.mjs pasó con cámara simulada, edición, deshacer y captura a pantalla completa. También pasaron cats.test.mjs y forms-browser.mjs del mismo directorio y las 171 pruebas de lógica de S00. Con las dos pruebas adicionales de node --test apps/avatar-screen/language.test.mjs, la regresión final suma 173 pruebas correctas.
- node apps/broadcast/tests/avatar-browser.mjs mantuvo la conexión al cambiar de idioma. En horizontal y vertical se decodificaron 600 fotogramas por muestra a 29,99 y 30,00 fps con cero descartes. También pasaron direct-avatar-browser.mjs y neon-browser.mjs, incluido el programa retenido.
- Quedan sin verificar una cámara y un micrófono físicos, fijación nativa por encima de OBS, plataformas reales y la revisión exhaustiva de cada mensaje excepcional en los dos idiomas. La matriz de veinte combinaciones se refiere a Directo. La evaluación de facilidad de uso por el operador sigue pendiente.

### Compatibilidad con Potaje Plaza

La primera entrega PP01–PP04 y la zona de paseo editable ya están en S00 (c40a32f y e588857). Pasaron node apps/broadcast/tests/plaza-walk-browser.mjs y node apps/broadcast/tests/avatar-plaza-browser.mjs con la nueva navegación. Se abre TV retro desde Widgets y se compara el programa limpio con la misma entrada de vídeo congelada antes y durante la edición. Se verificaron los dos recorridos, sofá, TV, retorno, rosas, demostración privada y vertical retenida. El ensayo sobre escena con dos visitantes y el anclaje automático a muebles siguen como propuestas.

## Integración posterior a 43da5b6 · 31/12/2026

1. Revisar Personalizar, Configuración y el cambio ES/EN con acceso por teclado. Mantener la vista previa y los valores de los controles.
2. Ensayar dos visitantes sobre una capa privada del editor. Separar su reloj y sus datos de los visitantes del programa. Conservar los puntos manuales y permitir seguir el sofá, la TV, los gatos y Cheems visibles por formato.
3. Incorporar PP05 y PP06 de forma opcional. Solo aceptar gestos con autor y evento inequívocos, deduplicar por sala y aplicar el filtro del chat antes de mostrar burbujas temporales.
4. Probar compatibilidad y continuidad en Edge, con doble salida, programa retenido, perfiles temporales y carga sintética prolongada. Documentar por separado los límites de validación física. Mantener los cambios locales.

### Resultado de la integración local

- Avatar Studio incorpora filtros de widgets por nombre y visibilidad, paneles plegables, navegación por teclado, etiquetas de fase y traducciones dinámicas ES/EN. El selector conserva el perfil y los textos de emisión. No se añadieron dependencias.
- Plaza ensaya con Luna y Teo en un lienzo privado. El seguimiento utiliza coordenadas normalizadas de Avatar Studio y descarta destinos fuera del recorte. El paseo conserva los puntos manuales. Los gestos y las burbujas arrancan apagados. Se eligieron tres compartidos distintos por visitante como umbral inicial y cinco segundos para el último mensaje filtrado.
- Desde la raíz con Node 24 y Playwright local, `node --test "apps/broadcast/tests/*.test.mjs" apps/avatar-screen/accessories.test.mjs apps/avatar-screen/likes.test.mjs apps/avatar-screen/transformations.test.mjs apps/avatar-screen/language.test.mjs` pasó 178/178.
- `node apps/avatar-screen/live-browser.mjs` pasó 20 combinaciones de Directo y 120 de los otros paneles en Edge. Se probaron 760 × 620, 1024 × 768, 1366 × 768, 1600 × 900 y 1920 × 1080, con ambos idiomas y formatos. Se comprobaron teclado, búsqueda, persistencia, panel flotante, captura y conservación del texto de neón. En la misma carpeta pasaron `node preview.test.mjs`, `node cats.test.mjs` y `node forms-browser.mjs`.
- Desde apps/broadcast/tests pasaron `node avatar-browser.mjs`, `node direct-avatar-browser.mjs`, `node neon-browser.mjs`, `node avatar-plaza-browser.mjs` y `node plaza-walk-browser.mjs`. Se verificaron reconexión, sala, doble formato, guías privadas, destinos visibles, programa vertical retenido y recuperación.
- Con PLAZA_SOAK_SECONDS=240, `node avatar-plaza-cadence-browser.mjs` registró 7201 fotogramas a 30 fps en vertical 1080 × 1920 con seis visitantes. Intervalo p95 de 35 ms, máximo de 36 ms y dibujo p95 de 1 ms. La medición corresponde a la ventana de prueba local.
- `node direction-browser.mjs` pasó con ambas grabaciones sintéticas activas. En esta prueba separada hubo un intervalo de repintado de 71 ms en la ventana vertical, con composición a 30 fps.
- El Tech Lead completó la integración y las pruebas sin informe independiente de los especialistas. Pruebas con perfiles desechables y datos sintéticos. Quedan fuera la cámara física, OBS, el proveedor en directo, una sesión de varias horas y la revisión humana exhaustiva de textos y accesibilidad.
