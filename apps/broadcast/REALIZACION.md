# Realización · MasterRec Broadcast 1.5

El objetivo es dirigir un programa mientras juegas. Una transición cambia de escena. Una animación mueve una fuente. Una secuencia combina acciones locales y puede esperar una señal tuya.

## Grabar con la ventana de TikTok y el chat activos

### Diagnóstico de streaming

Abre **Diagnóstico** junto a **Ver registro**. Antes de medir, abre la ventana **TikTok sin bordes** y empieza una grabación local. Con movimiento continuo en la escena, pulsa **Medir 30 s**. La medición se limita a las salidas que ya están abiertas. Nunca inicia un LIVE, cambia de escena o activa una grabación. Puedes guardar el informe como texto. Incluye el nombre de la escena, así que revísalo antes de compartirlo.

- **Entrada USB** muestra la media de la pista visible más lenta en cada muestra. Si hay varias, pruébalas por separado. **Composición** y **Repintados estimados** describen el trabajo de Broadcast. Las tasas del archivo se toman de FFmpeg mientras graba. El guion indica que falta la medición.
- **Cambios en Windows** usa una muestra de unos 20 s de la ventana creada por este servidor. FFmpeg usa el identificador nativo de la ventana y reduce la captura a 180 × 320 antes de comparar las imágenes. No guarda estos fotogramas ni captura el escritorio. Requiere Windows y FFmpeg con gfxcapture. Los picos de uso de GPU y codificador requieren nvidia-smi. La medición añade algo de carga.
- **Ensayo de chat y voz** es opcional. Añade primero un widget de chat visible para probar su dibujo. La simulación sustituye temporalmente el texto mostrado, sin votar ni enviar mensajes al chat externo. La voz se escucha en el monitor. La captura de sonido del sistema puede incluirla. Cierra el diálogo para detener el ensayo. Úsalo fuera del aire, ya que Broadcast no puede saber si otra aplicación está transmitiendo.
- **Revisar una grabación** admite MP4, MKV, MOV o WebM de hasta 2 GB. El servidor local procesa una copia temporal, la elimina al terminar y analiza hasta dos minutos de vídeo. Elige un clip corto con movimiento constante. Los saltos de tiempo entre fotogramas son distintos de las repeticiones de imagen. Una pausa del juego puede generar imágenes idénticas y el ruido de compresión puede ocultarlas. El informe indica el segundo del mayor salto y el máximo después de los primeros dos segundos. Analiza los archivos con las grabaciones ya detenidas para evitar carga adicional.

Para comprobar el preview de LIVE Studio, usa la misma fuente y el mismo recorrido del juego en dos grabaciones locales. Mantén resolución, bitrate y NVIDIA H.264 constantes y compara 30 y 60 FPS en modo manual. El programa de MasterRec entrega 30 FPS. Si el archivo de LIVE Studio se ve fluido y su preview da tirones, revisa el repintado de LIVE Studio. Si solo falla ese archivo, revisa captura y codificación. La prueba local no mide la red ni el reproductor del espectador.

El lector de dispositivos comparte un fotograma de vídeo por ciclo de composición y admite uno de reserva cuando llegan dos seguidos. Solo se utiliza mientras está abierta la ventana vertical. Utiliza una pista clonada, libera los fotogramas al salir y conserva la ruta del elemento de vídeo en navegadores sin soporte. Puede añadir un intervalo de vídeo de latencia.

Prueba en Windows con `node apps/broadcast/tests/diagnostics-browser.mjs` y las opciones independientes `--horizontal`, `--vertical` o sin opción para ambas. `--instant` omite la cuenta atrás. Se abre una ventana de ensayo diferenciada con movimiento sintético, un perfil temporal y el audio del navegador silenciado. Se comprueban la medición y el análisis de los archivos. Una prueba superada no garantiza que todos los intervalos sean regulares. Revisa también el máximo del primer segundo y el resto del archivo.

### Configuración del ensayo

Al grabar ambos formatos o tener la ventana vertical abierta, Broadcast intenta inicializar el codificador H.264 de WebCodecs antes de empezar el archivo. El primer cuadro sintético se descarta. La mezcla estéreo de 48 kHz empieza a leerse al iniciar la toma. FFmpeg copia el vídeo y convierte el audio a AAC de 192 kbps. Busca «captura directa H.264/PCM» en el registro para confirmar que se utilizó esta ruta. Si el navegador o el equipo no permiten preparar el codificador, se conserva MediaRecorder y puede reaparecer el salto inicial. La salida RTMP y la cámara virtual conservan sus rutas.

Prueba el inicio con y sin cuenta atrás mediante `node apps/broadcast/tests/diagnostics-browser.mjs` y `node apps/broadcast/tests/diagnostics-browser.mjs --instant`. FFprobe comprueba la continuidad inicial de ambos archivos, el códec y los canales. `node apps/broadcast/tests/recording-browser.mjs` verifica además el sonido de intro y el silencio del micrófono. Para incluir una segunda ventana ya abierta de forma explícita, añade `--probe-existing`. Esta opción aumenta la carga al medir dos instancias. La segunda se codifica a 30 FPS y 7700 kbps hacia una salida nula. No se guarda el contenido de la segunda ventana ni se controla LIVE Studio. Para interpretar el resultado compara el tiempo de ejecución con la duración analizada y considera las escenas quietas.

1. Fuera del directo, reinicia Broadcast, recarga la extensión MasterRec 1.8.0 y actualiza la pestaña del LIVE. Vincula una vez el chat en Acciones. Comprueba que aparezca **vínculo guardado**. Hazlo antes de grabar para que la voz local tenga tiempo de cargar. La primera apertura puede tardar varios segundos.
2. En Voz del chat elige Todos los aptos para leer mensajes nuevos con filtro local. Frases aprobadas solo admite la lista cerrada y deja ocho segundos entre lecturas. Cada sesión comienza en Manual por seguridad. Para capturar la voz con el audio del equipo, activa Escuchar a la par y comprueba el medidor de LIVE Studio. Evita duplicar ese audio si ya capturas la mezcla.
3. En ráfagas, el lector da prioridad a las lecturas manuales y mantiene hasta tres comentarios automáticos en espera. Los demás se pueden leer en la lista reciente. El panel de voz indica el tiempo estimado desde la recepción en Broadcast hasta el inicio programado de la lectura, las omisiones por atraso y los fallos. La pausa inicial es 0,5 s. Los proyectos anteriores conservan su valor.
4. Usa la ventana vertical a 1080 × 1920 y 30 fps. Al grabar se conserva el reloj del proyector con respaldo si Windows deja de repintar. Se reduce la frecuencia del editor y se evitan codificadores de calentamiento mientras esté abierta la ventana. La composición y los archivos mantienen la resolución elegida. Los descartes de entrada proceden de estadísticas de la pista cuando están disponibles.

### Verificación local desde la raíz

- `node --test apps/broadcast/tests/*.test.mjs` comprueba la lógica y los filtros.
- `node apps/broadcast/tests/tiktok-resume-browser.mjs` cierra y vuelve a abrir Edge y el servidor de Broadcast con perfiles temporales. Verifica que un comentario nuevo llegue tras cada reinicio, que no se repita el historial, que otro canal y otro perfil queden aislados y que la revocación sobreviva al reinicio. No requiere credenciales ni LIVE público.
- `node apps/broadcast/tests/tab-focus-browser.mjs --background` verifica la extensión en Edge con datos sintéticos, panel cerrado y otra pestaña activa durante 65 s. Simula cuatro errores de lectura, recarga del mismo canal, entradas, seguidores, ráfagas y cambio a otro canal. La prueba intercepta el servicio de voz. Usa el ensayo de voz local por separado. No verifica el DOM ni la suspensión real del sitio TikTok.
- `node apps/broadcast/tests/chat-window-browser.mjs --voice` usa las voces instaladas, con mensajes locales y un relevo simulado de Social Stream Ninja. Para controles de audio e intro ejecuta también `node apps/broadcast/tests/quick-audio-browser.mjs` y `node apps/broadcast/tests/recording-browser.mjs`.
- `node apps/broadcast/tests/projector-recording-browser.mjs` requiere Edge, Playwright, voz local, FFmpeg y FFprobe. Usa entrada sintética a 1080p, una segunda codificación AVC a 6 Mb/s, grabaciones individuales y duales en un directorio temporal. Añade `--burst` para repetir solo la grabación dual con y sin carga de chat. Comprueba dimensiones, audio, intervalos y ritmo de los archivos. La muestra del lienzo cuenta entregas al capturador. No mide fotogramas únicos ni la recepción en TikTok.
- Para comprobar la ventana nativa en Windows con NVIDIA, fuera del directo y con una única ventana sin bordes abierta, `node apps/broadcast/tests/projector-live-check.mjs 30 direct` captura esa ventana y codifica localmente a salida nula. Usa contenido sintético con movimiento continuo para distinguir repeticiones. El resultado depende del equipo, la capturadora, la carga gráfica y la frecuencia de pantalla. El transporte por internet y la reproducción del espectador quedan fuera de ambas pruebas.

## Preparar Gameplay y Solo cara

1. Abre **Realización → Escenas**. En Gameplay encuadra la cámara para cada formato que utilices.
2. Pulsa **Duplicar escena** y ponle **Solo cara**. Conserva la misma fuente de cámara. Oculta el juego, ajusta su audio si hace falta y amplía la cámara en cada formato. El ojo controla solo la imagen.
3. Pulsa **Inteligente** para ver una simulación privada. Prueba 600 ms. Pulsa el nombre de la escena de destino para cambiar al aire. La cámara se moverá entre los dos encuadres si comparte identificador en ambas escenas.
4. Para cambiar sin salir del juego, selecciona la escena y pulsa **Asignar atajo a esta escena**. Presiona la combinación. Retroceso la quita y Escape cancela. El soundboard comparte el interruptor y el límite de 64 atajos.

El estilo global se aplica a las escenas que indican **Usar global**. En **Entrada** puedes configurar y probar una transición para volver a la escena actual. Los proyectos existentes mantienen su estilo global y los que carecen de ajustes empiezan con corte directo. Un [segmento de episodio](EPISODIOS.md) puede elegir otra entrada. Deslizar y barrer se adaptan al eje del lienzo. Una salida con otra escena retenida conserva sus capas y audio. El modo Desactivada permite preparar un formato habilitado sin emitir.

Para un stinger, elige el estilo correspondiente e importa un WebM de duración finita de hasta 10 segundos. Se reproduce silenciado y centrado, cubriendo el lienzo. Coloca el cambio donde la cortinilla tape la imagen. Si el archivo no está listo, se usa fundido.

## Animar una fuente

En **Realización → Efectos**, elige la fuente y el formato. **Formatos disponibles** aplica cada modificación a los formatos habilitados que incluyen la fuente. Si los ajustes difieren, verás los del primer formato. Selecciona cada uno para revisarlo.

- El ojo dispara la entrada y la salida. Para resaltar la fuente mientras está visible, usa **Aplicar al aire**.
- **Vista privada** simula el efecto con la composición actual en un lienzo pequeño. Los botones de ejecución sí afectan a las salidas activas.

## Usar la ruleta

1. Abre **Realización → Ruleta**. Si falta, pulsa **Añadir ruleta a la escena**. Puedes limitarla a un solo formato desde Fuentes.
2. Pega dos o más opciones, una por línea. No hay un máximo fijo de opciones. Las líneas vacías se ignoran. La vista privada muestra nombres hasta 16 entradas, números hasta 60 y rangos para listas más largas. El panel muestra el resultado completo.
3. Elige **Ocultar tras el resultado**. El valor inicial es cinco segundos a partir de la parada. Puedes elegir 3, 5, 10, 15 o 30 segundos, mantenerla visible u ocultarla manualmente. La lista y la preferencia se guardan por escena.
4. Pulsa **Girar ahora** para empezar directamente. **Presentar primero** añade cortinilla, atenuación y entrada. Espera a que termine la entrada y pulsa **Girar ahora**. Ambas salidas comparten un solo resultado.
5. La plantilla de la ruleta usa el paso **Tiempo elegido en Ruleta**. Las secuencias personalizadas con una espera explícita conservan sus tiempos.

### Rondas y variedad

**Sin repetir hasta terminar la ronda** está activo por defecto. Con 50 objetivos diferentes, los 50 salen una vez antes de empezar otra ronda. Si hay más de un objetivo distinto, el último ganador tampoco puede abrir la siguiente. El contador se actualiza al iniciar el giro, incluso si después retiras la ruleta. Los giros directos y con presentación comparten el progreso de la escena. El perfil local conserva la ronda entre sesiones.

Los objetivos iguales, incluso con diferencias de mayúsculas o espacios, cuentan como uno. Si tienen tiempos o descripciones diferentes se elige una de sus filas al azar. **Reiniciar ronda** vuelve a habilitar toda la lista. Importar un CSV también reinicia la ronda. Desmarca la opción si quieres sorteos independientes donde cada fila tenga la misma probabilidad en cada giro.

### Sonido al girar

Abre **Realización → Ruleta → Sonido al girar**. Elige **Campanilla** o pulsa **Elegir MIDI o audio**. Ajusta el volumen y pulsa **Probar en privado** para escuchar el efecto sin enviarlo al programa. La configuración se guarda por escena. El valor inicial es **Sin sonido**.

El efecto comienza al girar, no al presentar. Suena una vez en los formatos participantes y respeta la escucha local del soundboard. Admite archivos de hasta 10 MB y reproduce un máximo de 3,3 segundos. Los MIDI de tipo 0 o 1 con división métrica se interpretan localmente con un timbre de sintetizador y sin silencio inicial. Si necesitas conservar los instrumentos originales, usa un archivo de audio como WAV o MP3.

### Reemplazar la lista con un CSV

En **Realización → Ruleta**, pulsa **Descargar plantilla** para obtener un ejemplo. Edita el archivo y pulsa **Importar CSV**. Cada importación válida reemplaza todas las opciones de la escena actual. Un archivo con errores conserva la lista anterior. El desafío ya fijado en pantalla permanece hasta que termine, lo retires o haya otro ganador.

```csv
objetivo,descripción,minutero,URL,premio
Sin saltar,Juega sin usar el salto,02:30,,10 mil dólares
Solo caminar,Avanza sin correr,5,https://example.org/guia,"Un carro, una moto y un yate"
El chat elige,"Espera la votación, luego empieza",,,
```

Objetivo, descripción y minutero son obligatorios. **URL** y **premio** son opcionales. Puedes mantener tu CSV anterior o dejar el premio vacío en ciertas filas. Se admite cualquier orden de columnas y se necesitan al menos dos objetivos. Se aceptan comas o punto y coma, UTF-8 o Windows-1252 y encabezados con o sin tilde. El minutero acepta minutos o MM:SS. Cero o vacío deja la opción sin reloj. La descripción puede quedar vacía. El premio admite texto libre y se desplaza cuando supera el ancho disponible. La importación es local.

### Consultar guías y controlar el directo

Usa direcciones web completas con HTTPS o HTTP, sin credenciales. Si gana un reto con URL, **Abrir guía** muestra el dominio en el panel y abre la página en otra ventana o pestaña al pulsarlo. La guía funciona incluso con el rótulo desactivado. No se abre automáticamente ni se dibuja en el programa. Si compartes el escritorio entero, las ventanas que abras en ese escritorio podrían verse en la captura.

Pulsa **Ver controles junto a las vistas** para ir a la barra de realización situada sobre las composiciones. Desde allí puedes presentar, girar, ocultar la rueda, ejecutar secuencias y controlar el desafío. **Ruleta ⚙** vuelve a los ajustes. En ventanas bajas o muy estrechas la barra no se fija para dejar espacio a las vistas.

### Desafíos con reloj opcional

En **Ruleta**, deja activado **Fijar el desafío ganador en pantalla**. Abre **Tiempo y premio por opción** y asigna los minutos, segundos y premio a cada fila. Cero en ambos campos de tiempo significa que el desafío no tiene límite de tiempo. También puedes pegar la lista directamente.

```text
Jugar sin saltar | 02:30
El chat elige la siguiente partida
Solo caminar | 03:00
```

El sufijo de tiempo se guarda en la línea para que viaje con ella al reordenar las opciones. El público ve el nombre del desafío y, si corresponde, la cuenta regresiva. El reloj empieza cuando se detiene la rueda. La ruleta se puede ocultar sin retirar el desafío.

El rótulo aparece centrado en la parte inferior del formato vertical y en la parte superior del horizontal. Puedes pausar, reanudar, reiniciar el reloj o quitar el desafío. Al llegar a cero, se muestra **Tiempo cumplido** durante cuatro segundos. Sin reloj, el objetivo permanece hasta que lo quites o salga otro ganador. Los ajustes se guardan por escena y el desafío activo solo dura durante la sesión. Desactiva la casilla para sorteos sin rótulo.

Arrastra la tarjeta del ganador o del objetivo manual directamente en la vista previa. Si está ampliada, cambias la posición de la alerta ampliada. Pulsa **Contraer alerta** y arrástrala de nuevo para colocar la versión minimizada. Las alertas cortas usan la posición minimizada desde el principio. Cada escena conserva las posiciones por separado para horizontal y vertical.

Arrastra la esquina superior izquierda o inferior derecha para ajustar el tamaño. En **Realización → Ruleta → Posición y tamaño de la alerta ganadora** puedes prepararlo incluso sin un desafío activo. Escoge el formato y elige **Ampliada**, **Minimizada** o **Ambos estados**. Cada deslizador modifica solo su propio valor. El tamaño solicitado va del 50 % al 200 %. La tarjeta limita el aumento para caber en el cuadro y conservar las páginas de la descripción ampliada. **Usar posición y tamaño comunes** quita el ajuste del estado elegido. **Restablecer posición y tamaño** recupera los valores iniciales del formato.

El movimiento se ve al aire. El contorno al pasar el cursor solo se ve en el editor. Se puede deshacer con **Ctrl+Z** y rehacer con **Ctrl+Y**. La tarjeta conserva un margen dentro del lienzo. Si ocupa casi todo el ancho, el recorrido horizontal será corto.

### Objetivos manuales

Pulsa **Objetivo manual** en la barra de las vistas o en **Realización → Ruleta**. Si hay un desafío activo, el editor carga su título, descripción y duración inicial. Puedes cancelar y conservarlo. Al confirmar, se reemplaza la alerta de la escena en los formatos elegidos y se retira de los demás. El reloj vuelve a empezar. Si dejas ambos campos de tiempo en cero, se mantiene hasta que lo quites o lo reemplaces.

El objetivo usa el encabezado **Objetivo del directo** y comparte posición, páginas de descripción, reloj y controles con el ganador. Para añadir una guía pega un enlace HTTP o HTTPS. La guía anterior se retira al reemplazar el objetivo. El enlace solo se ve en el panel del operador.

Durante un giro espera a que salga el resultado. Un objetivo manual no cuenta como giro, no modifica la ronda ni dispara automatizaciones de ganador. Puedes usarlo con la opción de fijar el ganador desmarcada. El siguiente resultado de ruleta sustituye al manual según los ajustes de ese giro. Como los ganadores, los objetivos activos duran la sesión.

### Descripciones largas en pantalla

En **Realización → Ruleta**, elige **Tiempo por página antes de contraer la alerta**. Las descripciones largas se amplían al anunciar el ganador. Cada página permanece 10 segundos por defecto. También puedes elegir 5, 15 o 30 segundos, o **Solo manual**. La preferencia se guarda por escena.

En horizontal se muestran hasta cuatro líneas de descripción por página. En vertical se muestran hasta seis. Si participan ambos formatos, comparten páginas de hasta cuatro líneas. Después de la última página queda el objetivo con una línea de descripción y el reloj, si lo tiene.

Cada vez que la alerta se contrae, automáticamente o con **Contraer alerta**, la primera parte de la descripción permanece quieta cuatro segundos. Si el texto no cabe, se desplaza suavemente de derecha a izquierda en bucle. El título y el reloj permanecen en su sitio. Cada formato calcula su propio espacio, así que la misma descripción puede moverse solo en vertical. También funciona con objetivos manuales.

Usa **Expandir alerta**, **Contraer alerta** o **Siguiente** junto al desafío o en la barra de las vistas previas. Al expandir se vuelve a la primera página. Estos controles no cambian el minutero ni la duración de la ruleta. Si el desafío termina antes de completar las páginas, la alerta se retira como de costumbre.

## Crear secuencias y automatizaciones

Abre **Realización → Secuencias → Editar secuencias y atajos**. Elige una plantilla o Vacía y pulsa **Crear secuencia**. Cambia el nombre, añade acciones, ordénalas con las flechas y asígnales sus recursos. La configuración se guarda en el perfil local. Los cambios durante la reproducción se aplican en la siguiente ejecución.

- **Cortinilla** usa una duración en milisegundos. **Título hasta continuar** mantiene el texto hasta pulsar Continuar. **Esperar botón** introduce una pausa sin título.
- **Oscurecer y bajar audio** atenúa las fuentes de medios y capturadoras del programa. Conserva micrófono, entradas de audio independientes, música de fondo, voz, soundboard y monitor local.
- **Sonido en paralelo** inicia un sonido del soundboard y continúa con la acción siguiente. **Reproducir y esperar sonido** espera su final. Ambos reproducen una vez. La restauración corta los sonidos de la secuencia. Añade una espera si necesitas que una pista en paralelo siga sonando.
- **Cambiar escena** usa la transición elegida y espera su final. Cambiar manualmente cancela la secuencia. Cancelar limpia los efectos temporales y conserva la escena seleccionada.
- Puedes asociar una secuencia a cada evento de inicio de salidas, cierre de encuesta, final de giro normal o seguidor recibido. Una asignación nueva reemplaza la anterior para ese evento. Los eventos de widgets requieren una fuente visible. Los cambios de escena siguen la configuración propia de la escena de destino.
- Solo se ejecuta una secuencia a la vez. Los eventos durante otra secuencia se descartan. Ninguna secuencia comienza a emitir o detiene una grabación por sí sola.

## Avatar Control Center

El panel debajo de Fuentes usa el canal de datos `avatar-controls-v1` de la conexión WebRTC de Avatar Capture. `web/avatar-link.mjs` solicita el estado cuando se conecta. `../avatar-screen/link-publisher.mjs` envía únicamente disponibilidad de centrado, reacción y modo. Avatar Studio valida las órdenes y mantiene un único estado para el panel flotante y Broadcast. El video funciona aunque el emisor anterior no responda a las órdenes. El panel se desactiva al perder el enlace. No se guardan órdenes ni se captura otra cámara.

Desde la raíz, ejecuta `node apps/broadcast/tests/avatar-browser.mjs` con Edge y Playwright. Usa los puertos locales 24880 y 24881, un perfil temporal y dispositivos bloqueados. Comprueba el arranque web integrado, los controles externos, reacción temporal, bucle, parada, retirada y reconexión de fuente y cierre. El arranque real minimizado de Windows, el centrado con cámara física y versiones anteriores requieren pruebas aparte.

## Verificación

### Carga de grabación y RTMP

Desde la raíz ejecuta `node apps/broadcast/tests/load-browser.mjs --minute` con Node 24, Edge, Playwright y los binarios de FFmpeg y FFprobe de Potaje Clipper. Usa el puerto local 24882 para Broadcast y el 24883 para el receptor RTMP. El perfil, las claves sintéticas, los registros y los archivos de la prueba se aíslan del perfil habitual. La prueba crea una capturadora sintética con movimiento y audio, abre la ventana vertical, graba dos MKV de 1080p y emite el horizontal a un receptor en el mismo equipo. FFprobe valida dimensiones, códecs, duración y paquetes de video por segundo. Este último dato incluye los cuadros que FFmpeg pueda repetir.

Ejecuta por separado `node apps/broadcast/tests/load-browser.mjs --720` para el ajuste de subida limitada, `node apps/broadcast/tests/load-browser.mjs --drop` para perder el receptor y `node apps/broadcast/tests/load-browser.mjs --recover` para restaurarlo. El último caso requiere un archivo nuevo en el receptor y confirmación de recuperación en el registro. Los ensayos locales no reproducen la compresión de las plataformas, la pérdida de paquetes de internet ni las cargas de una sesión larga con juego y capturadora físicos.

Los fragmentos MP4 pueden llegar en ráfagas. Al grabar y transmitir, el proceso del directo lee a velocidad normal con recuperación de hasta 1,25 veces. La escritura del MKV sigue sin esa espera. La captura se envía por HTTP en partes de hasta 2 MiB. El proceso del directo las recibe en orden, con una sola escritura de hasta 64 KiB en curso. Superar 8 MiB pendientes avisa de una ráfaga local y bajar de 4 MiB retira el aviso. Si el lector se bloquea hasta superar 32 MiB por formato, se cierra solo el envío para proteger la grabación. No se descartan fragmentos intermedios de MP4 o WebM. Se permiten hasta ocho reintentos de recuperación por destino y hasta 12 segundos para vaciar el envío al finalizar el archivo. La ruta NVDEC → escalado bicúbico CUDA → NVENC solo se usa para reducir resolución si pasa la prueba de arranque. La alternativa escala por CPU.

Para comprobar las ráfagas usa `node --test apps/broadcast/tests/delivery-input.test.mjs` y `node apps/broadcast/tests/load-browser.mjs --burst --sustained`. Esta última prueba usa el perfil de codificación de Kick a 1080p30 y 5.000 kb/s contra el receptor local. Retiene una petición durante 6,5 segundos, conserva el orden de los datos, graba ambos formatos y comprueba más de dos minutos de audio y video en los archivos y en la recepción local. No usa credenciales de emisión.

Las vistas de edición que copian un programa ya compuesto adaptan su búfer al tamaño visible y al zoom. Las mediciones del editor usan la resolución del programa. En una ventana de Edge de 1440 × 1000, las vistas ocuparon 624 × 351 y 279 × 496 en lugar de dos superficies de 1920 × 1080. Esto reduce los píxeles de las copias de edición, sin cuantificar la memoria total que reserve el controlador gráfico.

En la prueba local de 63 segundos con GTX 1660 SUPER, NVDEC y NVENC, ambos MKV a 1080p promediaron 29,8 fps. El receptor RTMP local recibió 30,0 fps incluyendo 15 cuadros duplicados por FFmpeg de 1.894. El compositor registró una pausa máxima de 73 ms. Son mediciones de una ejecución con fuentes sintéticas.

Con la GTX 1660 SUPER, la prueba de ráfaga que antes interrumpía el envío produjo 143 segundos de grabación por formato a 29,9 fps y 30 fps en el receptor local, incluidos 11 cuadros repetidos. Los datos pendientes terminaron de enviarse aproximadamente ocho segundos después de detener la captura. En otra prueba, el receptor se desconectó y volvió a aceptar video sin interrumpir los dos archivos. No se probó una emisión pública.

### Pruebas de regresión

Para comprobar el tamaño de la alerta y el orden de las fuentes, ejecuta desde la raíz `node --test apps/broadcast/tests/*.test.mjs`, `node apps/broadcast/tests/workspace-browser.mjs` y `node apps/broadcast/tests/direction-browser.mjs` con Node 24, Playwright y Edge. La última prueba agranda un objetivo manual minimizado, reordena fuentes en horizontal, comprueba que el orden vertical se conserva y deshace los cambios. Usa perfiles temporales y fuentes sintéticas. No requiere una capturadora física ni una emisión pública.

La prueba de Edge en `node apps/broadcast/tests/direction-browser.mjs` simula un error 503 al registrar los atajos y una pulsación después del reintento. Comprueba que el efecto entre en reproducción con la escucha local activada. No mide los altavoces ni pulsa teclas físicas. Para comprobar el registro en Windows se usó `createHotkeys().configure` con Ctrl+Alt+Mayús+F24, una asignación duplicada y un nuevo registro, liberando las teclas al terminar.

Para el Soundboard, `node apps/broadcast/tests/direction-browser.mjs` abre el selector de archivos con datos sintéticos. Comprueba que un archivo inválido conserve el efecto, que el reemplazo mantenga el bucle y que la búsqueda encuentre un audio reciente tras recargar, incluso sin tildes. La prueba automatiza la selección sin teclear una ruta en Windows ni usar atajos físicos.

Las pruebas unitarias de `tests/ticker.test.mjs` cubren separación de mensajes y continuidad al pausar, reanudar o invertir el movimiento. La integración de Edge comprueba objetivos sin ruleta, sustitución de un ganador sin alterar la ronda, temporizador, movimiento y pausa de la cinta, independencia de formatos y restauración del texto publicado. La cinta se dibuja con el reloj de producción y se recorta al cuadro de la fuente, sin crear un lienzo del ancho del texto.

Ejecuta también `node --test apps/broadcast/tests/*.test.mjs` con Node 24. La integración de Edge comprueba el tamaño interno y visible de la ventana, el cambio de calidad, la edición de texto y las posiciones de alerta por formato tras recargar. Para evaluar nitidez y fluidez reales, compara el mismo movimiento de juego en la ventana y en la vista previa local de LIVE Studio, con la misma disposición de fuentes. Comprueba el tamaño visible y los fps del compositor con y sin grabación horizontal. La prueba sintética no mide el escalado de TikTok ni la carga de la GPU con el juego abierto.

Desde la raíz del repositorio ejecuta `node --test apps/broadcast/tests/direction.test.mjs apps/broadcast/tests/wheel.test.mjs`. Para la prueba opcional de integración usa `node apps/broadcast/tests/direction-browser.mjs` con Edge, Node compatible con Playwright y el paquete playwright disponible. Puedes definir PLAYWRIGHT_PATH con su directorio absoluto y FFPROBE con la ruta del ejecutable. Se usa el FFmpeg local de Broadcast.

La prueba reserva el puerto local 24879, usa un perfil temporal sin permisos de dispositivo y guarda dos MKV sintéticos en la carpeta temporal que imprime al terminar. Comprueba formatos, pausa, resultado, cancelación, persistencia y una salida vertical retenida mientras cambia la horizontal. Durante la grabación reinicia una capturadora simulada con pistas activas y después de una desconexión. Verifica ambas imágenes, el medidor de sonido, el volumen y la escucha local. Antes de un directo prueba también la capturadora, atajos, cámara virtual, consumo de GPU y sincronía de audio con tu configuración real.
## Voz y comprobación de las salidas

El nivelador filtra por debajo de 65 Hz y permite hasta 6 dB de refuerzo tras 120 ms de señal suficiente. Cada formato usa un limitador estéreo con 4 ms de anticipación. Si falla el procesador de mezcla se usa el compresor del navegador. El contexto solicita 48 kHz. La captura solicita 192 kb/s de audio y el directo codifica AAC a 128 kb/s.

Con Node 24, Edge y FFmpeg, ejecuta desde la raíz `node apps/broadcast/tests/voice-browser.mjs`, `node apps/broadcast/tests/load-browser.mjs --dual --voices` y `node apps/broadcast/tests/load-browser.mjs --vertical-voice` por separado. La primera compara picos independientes. Las otras decodifican el audio sintético y comprueban cuatro cambios de voz. La última prueba usa el perfil TikTok con receptor local, entrada duplicada, nivel principal inferior y silencio final. No comprueba el micrófono físico ni el retorno real de TikTok. Para objetivos manuales sin descripción y breves, y botones H/V, ejecuta `node apps/broadcast/tests/direction-browser.mjs`.

## Diagnóstico de grabación

Para probar clips durante el directo ejecuta `node apps/broadcast/tests/load-browser.mjs --clips --720` desde la raíz. Usa dos receptores RTMP locales, la ventana vertical y fuentes sintéticas. Verifica que ambos directos sigan activos tras detener los clips y comprueba audio, video, resolución y duración con FFprobe. Se permite una grabación y una transmisión por formato. Comparten la composición a la mayor resolución necesaria, con codificadores independientes para los clips. Esto añade carga. La prueba no mide el consumo de TikTok LIVE Studio, un juego ni una capturadora física.

Con Node 24, Edge y Playwright, ejecuta `node apps/broadcast/tests/recording-browser.mjs` desde la raíz. La prueba verifica que Enter, Espacio y clics sintéticos no activen los controles de grabación, incluso durante la cuenta atrás. También comprueba el doble clic, la parada directa y su origen en el registro local. La prueba usa fuentes sintéticas y carpetas temporales. No simula fallos de hardware.

Para comprobar el micrófono sin usar dispositivos físicos ejecuta `node --test apps/broadcast/tests/voice.test.mjs` y `node apps/broadcast/tests/voice-browser.mjs`. El procesador local usa una anticipación de 4 ms, reducción a partir de un pico de 0,5 y dos líneas de retardo para los cambios de tono. El detector compara huellas de bloques de 10 ms en la señal anterior al efecto. Puede avisar por señales periódicas y omitir distorsiones que no repiten muestras ni introducen silencios digitales. La prueba sintética no reproduce el controlador de un micrófono real.

La prueba `node apps/broadcast/tests/episodes-browser.mjs` comprueba la desconexión explícita y la recuperación del guion. Para el auxiliar de Windows se validaron la sintaxis de PowerShell, la compilación de `WindowIdentity.cs` con Add-Type y una actualización sin ventanas objetivo. No se reprodujo el bloqueo del Explorador durante estas comprobaciones.

Durante la cuenta atrás, cuando no hay otra salida ni cámara activa, se intenta inicializar H.264 en memoria con un lienzo negro sin audio. Se libera antes de arrancar las salidas. Es opcional y no se guarda en el proyecto ni en el archivo. El arranque del codificador todavía puede introducir intervalos largos que no aparecen como descartes. La prueba de grabación informa del mayor intervalo entre marcas de tiempo de video mediante FFprobe.

En `logs/broadcast.log`, cada formato anota aproximadamente cada diez segundos de video los FPS calculados con el tiempo de salida de FFmpeg y los fotogramas menos los duplicados que reporta. El cierre incluye el promedio, los conteos de FFmpeg, la mayor pausa del compositor y cuántos intervalos llegaron a 50 ms. Se registra aparte la cadencia de la vista previa visible. Estos valores no detectan una fuente que repite la misma imagen antes de llegar al compositor.

Las vistas copian el lienzo de salida hasta 30 veces por segundo al grabar. Durante una emisión se limitan a 15 y con cámara virtual a 10. Una pausa de 100 ms o dos de 50 ms en un segundo reducen las vistas a 15 durante dos segundos al grabar. El aviso de prioridad se muestra debajo del lienzo. El objetivo de salida sigue siendo 30 fps. La captura de pestaña o ventana se mide por separado con los cuadros entregados por la pista cuando el navegador expone esta métrica. Una página inmóvil puede producir menos fotogramas.

El perfil compartido en `web/video-profile.mjs` coordina reloj, solicitud de captura, bitrate local, frecuencia de vista previa e intervalo entre cuadros clave de FFmpeg. Antes de ofrecer 60 fps hay que validar el perfil de H.264, las entradas, el uso de GPU y la recepción de cada destino a esa frecuencia. La cámara virtual mantiene su propio contrato de 720p30.

Para el ensayo de carga usa `node apps/broadcast/tests/load-browser.mjs --tab`. Abre una pestaña de Edge con texto y una barra en movimiento, la captura con Multimedia, añade una fuente sintética, prueba el puntero, abre la ventana vertical, graba ambas orientaciones y envía la horizontal a RTMP local. Añade `--record720` para grabar y emitir a 720p o `--720` para reducir solo el directo. Con `--minutes=30` conserva los archivos de prueba en `logs/synthetic` y revisa las salidas cada minuto. Ejecuta cada variante por separado para evitar conflictos en los puertos locales.

Verifica con `node apps/broadcast/tests/recording-browser.mjs`, `node apps/broadcast/tests/episodes-browser.mjs` y `node apps/broadcast/tests/direction-browser.mjs` usando Node 24 y Edge. Son pruebas locales con fuentes sintéticas. No miden la carga de un juego, una capturadora física ni el selector de ventanas real.

### Ensayo local del 15 de diciembre de 2026

Con Node 24, Edge, NVENC y NVDEC se ejecutaron las siguientes variantes de `node apps/broadcast/tests/load-browser.mjs`. Los receptores usaron exclusivamente la interfaz local del equipo. FFprobe comprobó códecs, dimensiones, duración y cantidad de paquetes de video.

| Opciones | Resultado |
| --- | --- |
| `--tab --minutes=30` | Ambos archivos a 1080p con 54.389 cuadros cada uno y 29,99 fps. El receptor horizontal recibió 54.411 cuadros a 30 fps, incluidos 22 duplicados. La pestaña entregó 29,94 fps y las vistas promediaron 14,72 fps. |
| `--tab --dual --minutes=8` | Dos grabaciones a 29,97 fps y dos receptores independientes a 30 fps. El codificador horizontal duplicó 18 cuadros y el vertical 13. El segundo receptor usa el puerto 24885. |
| `--tab --record720` | Ambas grabaciones a 720p promediaron 29,3 fps durante unos 17 segundos. El receptor recibió 30 fps. |
| `--tab --recover --720` | Se recuperó el receptor tras desconectarlo y se conservaron ambos archivos de 1080p. |
| `--tab --burst --sustained` | Una retención de 6,5 segundos activó la cola de recuperación. En unos 144 segundos se obtuvieron 29,9 fps por grabación y 30 fps en el receptor. |

El promedio no describe todos los tirones. En la prueba de 30 minutos los archivos tuvieron intervalos iniciales de hasta 472 ms entre imágenes, y más adelante hasta 112 ms. El receptor mantuvo intervalos de 33–34 ms incluyendo repeticiones. La prueba doble tuvo lecturas breves de 25–26 fps en el codificador. No se validaron sesiones de dos horas, destinos públicos ni las condiciones de subida del operador.

### Rendimiento a 1080p30 · 18 de diciembre de 2026

El reloj de producción y las salidas limpias siguen a 30 fps. Mientras haya una salida activa, la orientación que queda solo en el editor se dibuja al tamaño visible ajustado a la densidad de pantalla. Con emisión normal se actualiza unas 7,5 veces por segundo, frente a 15 antes. Si el compositor detecta una pausa de al menos 100 ms o dos de al menos 50 ms en un segundo, durante dos segundos la vista del directo apunta a 10 fps y la de la orientación en espera a 5. Se cuentan pinturas efectivas del editor para evitar que una actualización tardía deje una vista sin refrescar. Sin salidas se conserva la edición a resolución completa.

Se mantuvo la composición compartida por orientación, la captura de Chromium y la separación de grabación y entrega mediante FFmpeg. La política de cadencia se prueba en video-profile.mjs. studio.mjs todavía concentra la interacción, las escenas, el dibujo y la vida de las sesiones. Conviene separar el planificador de las sesiones antes de cambiar el reloj o introducir otro codificador.

Ensayo en Ryzen 5 3400G, 8 hilos, GTX 1660 SUPER, NVDEC y NVENC, Edge y Node 24.22.3. Desde la raíz se ejecutó `node apps/broadcast/tests/load-browser.mjs --tab --minute` con pestaña y capturadora sintéticas, ventana vertical, dos MKV y un receptor local horizontal a 5500 kb/s de video. El punto de partida fue `e16af44` con la misma instrumentación.

| Medida | Inicial | Con ajuste |
| --- | ---: | ---: |
| CPU de Edge en una muestra de 6 s | 16,5 % | 16,7 % |
| FPS del receptor, incluidas repeticiones | 30,0 | 30,0 |
| Duplicados / descartados del codificador | 7 / 0 | 7 / 0 |
| Pausa máxima del compositor | 63 ms | 67 ms |
| Intervalo máximo MKV horizontal / vertical | 199 / 232 ms | 238 / 271 ms |
| Intervalo máximo RTMP local | 34 ms | 34 ms |

Una muestra por versión no demuestra ahorro de CPU con ambas orientaciones activas. La CPU se calcula con el tiempo de los procesos de Edge presentes al principio y al final, dividido entre el tiempo transcurrido y los procesadores lógicos. Incluye las fuentes sintéticas del navegador y excluye Node, FFmpeg y GPU. Los intervalos se calculan ordenando las marcas de presentación de video. No detectan imágenes idénticas con marcas distintas.

Con `node apps/broadcast/tests/load-browser.mjs --vertical-voice` el editor horizontal en espera usó 576 × 324 en lugar de 1920 × 1080, un 91 % menos de píxeles por dibujo. Edge registró 9,3 % de CPU en esa muestra. El receptor vertical entregó 30 fps y la pausa máxima del compositor fue de 46 ms. Es una carga distinta. Queda por medir con juego, capturadora física, conexión externa y otros equipos.

Como prueba aislada de CPU, `ffmpeg -benchmark -f lavfi -i testsrc2=size=1920x1080:rate=30 -frames:v 300 -an -c:v libx264 -preset ultrafast -tune zerolatency -g 60 -keyint_min 60 -sc_threshold 0 -b:v 5500k -maxrate 5500k -bufsize 5500k -f null -` tardó 1,22 s y comunicó 167176 KiB de memoria máxima. Esta prueba excluye la captura, el navegador, el audio y la red.

Se comprobó además la entrada física por separado, con permiso, sin audio, sin guardar imágenes y sin emitir. `ffmpeg -hide_banner -list_options true -f dshow -i "video=USB2 Video"` anunció a 1080p un máximo de 50 fps MJPEG y 10 fps YUY2 en la conexión probada. DirectShow entregó 751 cuadros MJPEG en unos 25 s a 1080p30. En otra muestra de 25 s, Edge con las restricciones de Broadcast recibió 750 cuadros, sin descartes y con un intervalo máximo de 33,5 ms en los tiempos de presentación. La cadencia de la pista no garantiza movimiento nuevo en cada cuadro ni mide el recorrido completo hasta una plataforma.

Las pruebas de carga simulan el contador de entrada USB con el reloj de la fuente sintética cuando la pista de canvas carece de estadísticas. Sirve para comprobar el indicador. Los tiempos de los archivos y del receptor se miden en las salidas reales de FFmpeg. Para repetir desde la raíz usa `node --test apps/broadcast/tests/*.test.mjs` y ejecuta por separado `node apps/broadcast/tests/load-browser.mjs` con `--vertical-voice`, `--tab --dual --voices` y `--recover --720`. Este último caso recuperó el receptor sin cortar las dos grabaciones a 1080p.

### Inicio de dos emisiones sin grabación

En 1080p30 H.264 nativo se crea un contexto CUDA con nombre antes de recibir el primer fragmento. Se da al controlador una ventaja de 650 ms sobre el inicio del reloj de MediaRecorder. Es un margen empírico, sin señal de disponibilidad del controlador. Si falla la prueba del contexto con nombre se vuelve a probar NVDEC convencional. Las grabaciones, la cámara virtual y el escalado conservan sus tiempos de arranque.

En muestras cortas de 15 s con la capturadora y dos receptores locales, el arranque original produjo 6 duplicados por formato. Preparar CUDA sin margen produjo 12. Con 650 ms se observaron 3 por formato y con 1100 ms también 3. Se eligió el menor de los dos márgenes. Son observaciones individuales y la duración de video fue algo menor al añadir la espera. No se extrapolan a otros controladores.

Para verificar el inicio de las dos salidas sin equipo físico ejecuta `node apps/broadcast/tests/load-browser.mjs --streams-only --voices`. La prueba retiene la respuesta de inicio, cancela antes del primer fragmento, comprueba que el navegador no envió datos y vuelve a abrir ambas orientaciones. El indicador de arranque toma el primer informe de FFmpeg con al menos tres segundos de contenido. Incluye la duración exacta de esa muestra en milisegundos. El tiempo de espera de CUDA queda fuera de esa duración.

### Ensayo con consola y dos receptores locales · 18 de diciembre de 2026

Durante 600 segundos desde el clic se alternaron cada 30 s tres escenas de una copia temporal del proyecto, con 19 cambios. Se conservaron encuadres, imágenes, cinta, ruleta y capa de chat sin conexión externa. Se excluyeron avatar, micrófono, sonido de la consola y servicios externos. Se usó una sola pista USB2 Video y dos salidas H.264 NVDEC/NVENC de 5500 kb/s de video cada una. Los receptores en 127.0.0.1 descartaron el contenido sin guardarlo. La prueba no midió internet, los servidores de las plataformas ni el recorrido audiovisual completo.

| Medida | Horizontal | Vertical |
| --- | ---: | ---: |
| Tamaño recibido | 1920 × 1080 | 1080 × 1920 |
| Duración recibida | 599,321 s | 599,287 s |
| Cuadros recibidos | 17.979 | 17.978 |
| FPS con repeticiones | 29,999 | 29,999 |
| FPS sin duplicados según FFmpeg | 29,99 | 29,99 |
| Duplicados / descartados de FFmpeg | 5 / 0 | 4 / 0 |
| Pausas del compositor ≥ 50 ms | 1 de 51 ms | 1 de 52 ms |
| Muestras del indicador por debajo de 29 fps | 15 de 119 | 0 de 119 |
| Mínimo del indicador | 25 fps | 30 fps |

La pista física acumuló 5 descartes en Edge. En dos muestras de 12 s el servidor usó 0,47 % y 0,15 % de CPU, con 78 y 82 MiB privados. Edge usó 12,17 % y 12,87 %, y los cuatro procesos FFmpeg juntos 4,37 % y 4,27 %. Playwright, independiente del servidor, pasó de 1156 a 1957 MiB privados durante el ensayo. No se verificó la estabilidad de memoria durante varias horas.

El indicador de ese ensayo usaba diferencias de cuadros únicos y de `out_time_us` de FFmpeg. Ese reloj puede avanzar con el audio antes de que se contabilice un lote de video. No se guardaron tiempos individuales de paquetes para aquella prueba con la consola. La métrica de inicio se incorporó durante el ensayo y se verificó después con fuentes sintéticas. En esa prueba, al superar tres segundos se contaron 4 duplicados horizontales y 3 verticales, frente a 4 y 4 al finalizar. Ambos archivos de recepción sintética tuvieron intervalos máximos de 34 ms entre marcas de presentación, incluidas repeticiones.

### Verificación del reloj del directo

Se reprodujo una lectura falsa con 77 paquetes únicos. El reloj conjunto avanzó 3029 ms mientras transcurrían 2562 ms. El cálculo anterior indicó 25,42 fps. La separación de las marcas de video correspondía a 30 fps y la entrega observada antes del multiplexado fue de 30,05 fps. No se pueden reconstruir las quince lecturas iniciales sin sus tiempos individuales.

El directo solicita explícitamente 30 fps constantes. Cada informe usa la diferencia de cuadros menos la diferencia de duplicados. El divisor es el mayor entre el tiempo monotónico transcurrido y la duración de esos cuadros a 30 fps. Así, 75 cuadros en tres segundos y 90 cuadros con 15 repeticiones en tres segundos producen 25 fps en ambos casos. La interfaz usa ventanas de al menos tres segundos, el registro de al menos diez. La media final mide los cuadros sin duplicar por segundo de video. El archivo conserva su propia medición. Los contadores de FFmpeg no identifican imágenes visualmente iguales producidas por la fuente.

Se repitió el ensayo con el Play, sin grabar ni capturar audio, con las tres escenas en perfil temporal y dos receptores en el mismo PC. Se midieron dos cosas distintas. Las marcas de presentación determinan el ritmo de reproducción y la hora de llegada indica si los paquetes se acumulan y salen juntos.

| Ensayo con consola | Horizontal | Vertical |
| --- | ---: | ---: |
| 180 s antes de regular el envío, paquetes por salida | 5378 | 5378 |
| Bajadas falsas del cálculo anterior en esa muestra | 6 | 0 |
| Mayor intervalo antes del multiplexado tras los primeros 3 s | 194 ms | 969 ms |
| 75 s con regulación, paquetes por salida | 2229 | 2229 |
| Mayor intervalo antes del multiplexado tras los primeros 3 s | 61 ms | 61 ms |
| Mayor intervalo observado en el receptor local | 80 ms | 79 ms |
| Mayor separación entre marcas de presentación del receptor | 34 ms | 34 ms |
| Duplicados / descartados del codificador | 4 / 0 | 4 / 0 |

En la segunda muestra el cálculo anterior habría producido tres falsas bajadas por formato. Las 14 lecturas de interfaz por formato marcaron 30 fps. Tres de los cuatro duplicados de cada salida ocurrieron al inicio. No hubo pausas del compositor de 50 ms o más. La primera notificación de progreso del receptor tardó unos 6,1 s desde el clic, frente a 5,3–5,5 s en la primera muestra. El tiempo hasta esa notificación incluye el análisis inicial del receptor. Las muestras tienen distinta duración y no miden la latencia de una plataforma pública.

La prueba de 75 s usó el [filtro realtime de FFmpeg](https://ffmpeg.org/ffmpeg-filters.html) en la ruta de transmisión H.264 a 1080p con CUDA comprobada. Otra ejecución sintética mostró pausas de hasta 356 ms al limitar a la vez el lector de entrada y el video. La versión posterior regula solo el video en esa ruta. El límite de 12 s del filtro permite conservar la referencia temporal ante retrasos cortos.

Al grabar y transmitir, el escritor MKV sigue recibiendo todos los bloques de inmediato. La entrega independiente espera el segundo bloque porque el primero puede contener solo la cabecera MP4. Si el segundo llega antes de tres segundos desde el inicio, se regula el video. Si ya hay retraso al arrancar se permite al lector MP4 consumir a 1,1 veces el ritmo normal y recuperar a 1,25 veces. En esa recuperación pueden salir paquetes agrupados. Se conserva el orden de los bloques. La parada también entrega un primer bloque pendiente.

Para repetir desde la raíz, usa Node 24, Edge, Playwright y el FFmpeg incluido. Ejecuta por separado

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/load-browser.mjs --streams-only --voices --timing --minute
node apps/broadcast/tests/load-browser.mjs --burst --sustained --timing
node apps/broadcast/tests/load-browser.mjs --dual --voices --timing
node apps/broadcast/tests/load-browser.mjs --tab --recover --720
```

La opción de prueba `--timing` activa [estadísticas de paquetes de FFmpeg](https://ffmpeg.org/ffmpeg.html) y guarda tiempos y contadores en `timing.txt` junto a la recepción sintética. Se compara cada ventana con los paquetes correspondientes mediante el índice del cuadro de entrada. En la prueba de doble transmisión acelerada sin cortes se detectan intervalos de 250 ms o más después de los tres primeros segundos, tanto antes del multiplexado como en el receptor. El ensayo de ráfaga exige que la cola se recupere antes de pulsar detener.

### Comparación directa con el respaldo e16af44

Se extrajo el commit a un directorio temporal. Las dos versiones se ejecutaron en serie con el mismo equipo, prueba sintética de un minuto, dos emisiones 1080p30, ventana vertical, sin grabación en Broadcast y dos receptores locales. Se midió la llegada de paquetes con la salida framecrc de FFmpeg y un reloj monotónico tras los primeros 90 paquetes. Una versión intermedia produjo esperas verticales de hasta 544 ms. Se amplió el presupuesto de análisis de la entrada del directo acelerado hasta 1,25 s de contenido y 8 MB para que pueda leer más allá del primer fragmento. Se mantuvo el análisis original del archivo local.

| Medida de la última comparación | e16af44 | Revisión |
| --- | ---: | ---: |
| FPS recibidos por orientación | 30,0 | 30,0 |
| Duplicados horizontal / vertical | 7 / 7 | 5 / 5 |
| Descartes de FFmpeg | 0 | 0 |
| Mayor espera horizontal | 105 ms | 71 ms |
| Mayor espera vertical | 104 ms | 77 ms |
| Separación máxima entre marcas de presentación | 34 ms | 34 ms |
| CPU de Edge, muestra de 6 s | 13,2 % | 13,7 % |
| Duración recibida | 65,287 s | 64,421 s |

La duración incluye el tiempo que tarda la prueba en comprobar que ambas salidas están activas. Las cifras de CPU corresponden a una muestra por versión y varían entre ensayos. No se demostró una reducción del uso de CPU. Las esperas son locales y no miden la red del operador ni el reproductor de una plataforma.

En una revisión intermedia, el receptor llegó a esperar 558 ms aunque los cuadros de video llegaban al multiplexador con separaciones de hasta 64 ms. Se añadió regulación del audio con arealtime junto con realtime para el video. La columna de revisión recoge la última ejecución sin instrumentación interna adicional. Los ensayos anteriores con el Play preceden a estos últimos ajustes.

Las tres verificaciones sintéticas posteriores con estadísticas por paquete cubrieron doble directo durante un minuto, doble directo con voz y doble grabación con voz y emisión. Los seis archivos de recepción tuvieron separaciones máximas de 34 ms entre marcas de video y 22 ms entre marcas AAC. El audio antes del multiplexado aún se procesó en lotes, con intervalos de hasta 868 ms. Los receptores tuvieron esperas máximas de 63 a 146 ms para el video tras el arranque. La prueba aparte de retención de 6,5 s recuperó la cola en unos 47 s mientras continuaba la emisión, con agrupaciones de paquetes de hasta 854 ms en el receptor. Persisten repeticiones al arrancar y pausas iniciales en los archivos locales.

## Ventana 9:16 y usuario de redes

La salida **TikTok sin bordes** reutiliza el canvas limpio como ventana hija de un contenedor WinForms. El servidor valida origen, token y dimensiones. El ayudante solo admite el título aleatorio del popup de Edge o Chrome creado por esa acción. Windows recorta la barra y los bordes fuera del contenedor. No se envían cuadros por HTTP y no se introduce otro codificador. El doble clic cambia de lado y el cierre del navegador libera el contenedor. La opción original permanece disponible para otras plataformas y para escalas de pantalla o navegadores incompatibles.

Si la ventana es la única salida, Broadcast alinea las composiciones al refresco con un temporizador de respaldo. La cámara, las grabaciones y el directo conservan su reloj independiente del refresco. Si hay retrasos se reduce la frecuencia de las copias del editor. El indicador de repintados cuenta como máximo un callback de animación por cuadro compuesto. La medición no detecta contenido congelado ni confirma la recepción externa.

El widget **Redes sociales** reutiliza los iconos del chat. Los borradores se mantienen fuera del proyecto hasta aplicar el texto. Para comprobar edición, deshacer, recarga, formatos y programa retenido ejecuta desde la raíz con Node 24, Playwright y Edge:

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/workspace-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
```

Para comprobar la recepción nativa abre una consola de desarrollo de Visual Studio x64 con Windows SDK 10.0.18362 o compatible. Desde la raíz en PowerShell:

```powershell
$env:WGC_PROBE = Join-Path $env:TEMP 'vertical-wgc.exe'
cl /std:c++17 /EHsc /O2 apps/broadcast/tests/vertical-wgc.cpp windowsapp.lib user32.lib d3d11.lib "/Fo$env:TEMP\vertical-wgc.obj" "/Fe$env:WGC_PROBE"
$env:TEST_SECONDS = '90'
node apps/broadcast/tests/vertical-window.mjs
```

La prueba usa el puerto local 24887, Edge visible con perfil temporal y una fuente sintética. La sonda solo acepta el PID creado para esta prueba y el título del contenedor. Lee las cuatro esquinas y un marcador que cambia en cada composición. Los intervalos usan las marcas de tiempo de Windows Graphics Capture después de 1,5 s de calentamiento. El criterio de cadencia es al menos 29 composiciones distintas por segundo en promedio. También comprueba el cierre y la reapertura a 720 × 1280. No mide cuadros únicos de la capturadora física, el audio, la vista previa de TikTok ni la reproducción en red.

En el Ryzen 5 3400G con GTX 1660 SUPER y pantalla horizontal de 1920 × 1080, la prueba de 90 s recibió 2698 composiciones distintas a 1080 × 1920 (29,98 fps). El percentil 95 de los intervalos fue de 50,23 ms, con dos intervalos superiores a 51 ms y un máximo de 83,47 ms. Las cuatro esquinas mostraron el color esperado. La primera medición basada en la llegada al lector incluía la espera del proceso de prueba. En ensayos exploratorios separados con getDisplayMedia en Edge se observaron solo 7 a 8 fps, aun con 30 fps de composición. Ese resultado depende del receptor. No se probó la captura en LIVE Studio ni otros niveles de escala de Windows.

### Recuperación de lectores

Antes del programa, elige qué lectores usar. En cada sección vinculada pulsa **Conectar automáticamente** para abrir solo su página. Si Windows usa un perfil distinto, pulsa **Copiar enlace** y ábrelo en el perfil vinculado. No hace falta pulsar nada si el lector ya está conectado. Mantén el mismo perfil y puerto local de Broadcast. Con la extensión 1.8.0, vincula Kick y Ahora suena una vez y comprueba **vínculo guardado** en ambos. TikTok conserva el vínculo de 1.7.0. Al reiniciar, verifica un comentario nuevo de cada chat y el título del reproductor. La voz sigue en Manual. Para olvidar un solo lector, pulsa **Desconectar y olvidar** en su chat o desmarca **Leer la pestaña de YouTube Music**.

Para ensayar **TikFinity Desktop** como fuente local de comentarios, selecciona la opción en TikTok LIVE y comprueba que aparece **TikFinity conectado**. Espera un comentario nuevo para validar la recepción. Elige el modo de voz y minimiza Chrome durante la lectura. Cambiar de proveedor vuelve a Manual. En modo TikFinity, los comentarios de TikTok por extensión o Social Stream Ninja quedan fuera de la cola y de las encuestas.

### Verificación local M01–M03

Con Node 24 pasaron `node --test apps/broadcast/tests/*.test.mjs apps/avatar-screen/*.test.mjs` y `node apps/broadcast/tests/NOMBRE.mjs` para `avatar-browser`, `tiktok-resume-browser`, `gifts-browser` y `chat-window-browser` (este último con `--voice`). Se usaron perfiles temporales, entradas sintéticas y salidas H, V, ambas y V retenida.

- M01. En Edge con página local de prueba, el lanzador y `-Broadcast -ShowStudio` maximizaron el estudio. `-Broadcast` lo minimizó. Se reutilizó la ventana y se restauraron 800 × 600. Scroll a 1280 y 520 px. La captura dio 25,8 fps con pruebas simultáneas y 29,98/29,95 fps H/V al repetirla sola.
- M02. Tres comandos enviados dos veces dejaron tres filas sin lectura ni reproducción. Se comprobaron pausa, cola vinculada y persistencia.
- M03. En 640 × 360 y 320 × 570, las filas cortas pasaron de 71 a 65 y de 37 a 34 px. Los textos largos y multilínea de prueba conservaron palabras y emojis. Si el último mensaje supera el alto disponible se indican las líneas restantes con puntos suspensivos.
- Quedan sin verificar Chrome, captura física y canales reales.

### Peticiones y filtro de voz

En **Acciones → Peticiones musicales**, confirma que aceptas peticiones. Un comentario de TikTok o Kick como `musica-cancion:"Tema de prueba"` añade una fila con el nombre público. Pulsa **Añadir widget a esta escena** para mostrar la cola en los formatos activos y comprueba que el botón queda desactivado cuando ya están cubiertos. Comprueba **Quitar**, **Deshacer** y la pausa de peticiones. La lista vinculada de YouTube Music puede seguir visible mientras llegan pedidos. Para limitar el riesgo de lenguaje ofensivo, usa **Frases aprobadas** y deja desactivados los nombres. **Todos los aptos** usa un filtro que puede dejar pasar variantes nuevas.

### Chat, voz, cola vinculada y pausas

El lector de TikTok compara cantidades por firma de las filas visibles. Broadcast comprueba repeticiones antes del voto, la voz y el dibujo. Conserva hasta 512 claves de deduplicación en memoria y reutiliza hasta ocho superficies para el chat. Las frases de lectura automática se resuelven contra una lista local cerrada. El motor guarda en memoria una versión decodificada por frase aprobada y velocidad actual. El primer arranque tiene hasta 30 segundos para cargar el modelo.

Desde la raíz, con Node 24, Playwright y Edge, se verificó con perfiles temporales y datos sintéticos mediante los siguientes comandos.

- `node --test apps/broadcast/tests/*.test.mjs`
- `node apps/broadcast/tests/tab-focus-browser.mjs`
- `node apps/broadcast/tests/chat-window-browser.mjs --voice` con Piper instalado y el navegador silenciado
- `node apps/broadcast/tests/quick-audio-browser.mjs`
- `node apps/broadcast/tests/workspace-browser.mjs`
- `node apps/broadcast/tests/direction-browser.mjs`

Las páginas simuladas cubren reconstrucción de filas, pausa y cambios de cola. Los selectores reales pueden cambiar. La ventana informa de la entrada USB si hay estadísticas y de intervalos de composición de 67 ms o más en los últimos 60 segundos. Son métricas del navegador. Una prueba sintética de 40 segundos con voz y chat terminó con 30 fps de composición y sin intervalos de ese tamaño. La medición del Play y LIVE Studio se interrumpió al reiniciar la aplicación y no permite atribuir los tirones periódicos.

### Dicción de la voz clásica

La opción Clásica usa la biblioteca de eSpeak NG incluida en Piper 1.9.0 para Windows x64 y el perfil es-419+m3. El proceso se abre en modo síncrono para devolver PCM al mezclador sin reproducir audio en el propio motor. Al cambiar de motor se sustituye el proceso porque eSpeak mantiene estado global. Los mensajes en cola conservan el estilo y la velocidad de entrada. La caché de las frases automáticas comprueba los dos valores.

Con `node apps/broadcast/tests/chat-window-browser.mjs --voice` se comprueban la lectura automática, la selección y las peticiones privadas de Ald y Clásica. En el equipo de desarrollo, con velocidad 1, los WAV de Clásica duraron 441 ms para «Sí», 507 ms para «Hi» y 1015 ms para «host prueba», incluidos los silencios. Estas medidas describen los archivos generados y no la latencia del directo. Se escuchó una muestra local de los ejemplos. La pronunciación inglesa es una adaptación por palabras, sin detección automática de idioma.

### Acciones, cola, chat y captura vertical

El arrastre prioriza la selección visible del formato activo y conserva el orden de capas. Un clic sin movimiento permite cambiar la selección. Objetivo manual queda junto a la ruleta. Las peticiones usan el reloj del compositor para desplazar dos de las tres filas cada seis segundos. La cola de YouTube Music solo aporta metadatos y sus cambios dejan intacto el desplazamiento de la cola manual.

En la extensión 1.3.1 las consultas de TikTok y de música son independientes. La prueba retiene una respuesta musical mientras envía comentarios simulados al panel de voz cerrado. El historial de voz muestra hasta 30 mensajes y conserva las restricciones de lectura automática. Clara usa la variante femenina es-419+f3 del motor local eSpeak NG.

Desde la raíz, con Node 24 y perfiles temporales, ejecutar `node --test apps/broadcast/tests/*.test.mjs` y `node apps/broadcast/tests/NOMBRE.mjs` para workspace-browser, quick-audio-browser, tab-focus-browser y direction-browser. Comprobar las voces con `node apps/broadcast/tests/chat-window-browser.mjs --voice`.

La ventana sin bordes vuelve a usar presentación sincronizada. El modo `desynchronized` redujo las esperas en una prueba anterior, pero permitió capturar imágenes a medio dibujar incluso con 30 fps en el panel. La sonda revisa en cada captura un punto azul fijo y compara dos marcadores de la misma composición arriba y abajo. El código de salida 6 indica imágenes incompletas.

Para repetir la comparación, recompila la sonda con el comando anterior y ejecuta `node apps/broadcast/tests/vertical-window.mjs` con `TEST_SECONDS=15` y `WGC_PROBE` definido. Con movimiento sintético a 1080 × 1920 en Edge se detectaron 20 capturas incompletas de 884 antes y 0 de 868 después. Tras el cambio se midieron 29,33 composiciones distintas por segundo y un intervalo máximo de 150 ms. La prueba también reabrió la ventana a 720 × 1280. Estos datos corresponden a Windows Graphics Capture. Quedan sin medir la capturadora física, el juego y LIVE Studio.

### Simular la captura de un directo sin emitir

En Windows abre una única ventana **TikTok sin bordes** y usa una secuencia con movimiento continuo. Con el FFmpeg incluido y una GPU NVIDIA ejecuta por separado desde la raíz

```powershell
node apps/broadcast/tests/projector-live-check.mjs 30 baseline
node apps/broadcast/tests/projector-live-check.mjs 30 direct
node apps/broadcast/tests/projector-live-check.mjs 30 nvenc
node apps/broadcast/tests/projector-live-check.mjs 30 nvenc60
```

La prueba usa el identificador de la ventana de MasterRec. No captura el escritorio completo ni el audio. Descarta la salida localmente. El primer modo mide la captura de Windows con muestras reducidas a 90 × 160. Los demás codifican a 6 Mb/s en H.264 con NVENC a la resolución original. En orden, limitan captura y salida a 30, limitan captura a 60 y salida a 30, o limitan ambas a 60.

Se excluye el primer segundo del análisis. Los modos con codificación comparan imágenes justo antes del codificador. `changesPerSecond` mide cambios visibles por segundo y `maxMs` el mayor tiempo sin cambio. Una imagen quieta, un rótulo animado o una repetición del juego afectan al resultado. Repite los modos en distinto orden con el mismo recorrido. Para comprobar la aplicación de TikTok hay que comparar con una grabación local de LIVE Studio. Aquí no se mide la subida ni el reproductor del espectador.

## Inicio del clip vertical

Al abrir TikTok sin bordes se prepara un codificador H.264 con un cuadro negro. Se conecta el audio solo al iniciar la grabación. Si WebCodecs no está disponible se conserva la alternativa MediaRecorder. Para evitar otra copia, el clip WebCodecs de igual resolución consume directamente el lienzo limpio mientras no tenga intro propia. Al cerrar la ventana continúa con su propio lienzo.

Diagnóstico muestra los tres segundos anteriores y posteriores al clic, el tiempo hasta iniciar el grabador y una muestra al detenerlo. El tiempo de inicio no mide la llegada del primer cuadro a TikTok. La comparación local cuenta cambios visibles en la ventana y cuadros publicados sin duplicar en la cámara virtual de 720p. No equivale a medir lo que recibe LIVE Studio.

Desde la raíz, con Node 24, Edge, Playwright y las herramientas FFmpeg del proyecto, ejecutar por separado

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --clip
node apps/broadcast/tests/diagnostics-browser.mjs --clip --camera
node apps/broadcast/tests/diagnostics-browser.mjs --clip --native
node apps/broadcast/tests/diagnostics-browser.mjs --clip --probe-existing
node apps/broadcast/tests/recording-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
```

El ensayo PS5 usa movimiento sintético a 30 Hz, chat y voz en un perfil temporal. La cámara requiere el puente virtual disponible. La referencia nativa reproduce el archivo sintético con FFplay sin bordes al terminar. No compone en directo. La última variante de diagnóstico añade una segunda captura con NVENC de una ventana ya abierta, sin guardar esa señal. Es una prueba de carga adicional.

En el ensayo con dos capturas se midieron 29,91 fps de composición y 29,89 fps de archivo, pero solo 24,91 cambios por segundo en la muestra parcial de Windows. No superó el umbral de 27. En dos ensayos con cámara faltó la medida concurrente de Windows. Queda pendiente validar la captura con movimiento continuo de la consola y el receptor de LIVE Studio.

### Segunda verificación de ventana y cámara

La cámara intenta entregar H.264 cuadro a cuadro con WebCodecs antes de recurrir a MP4. El puente guarda cinco cuadros iniciales en lugar de tres en el camino sin fragmentos MP4. La reserva adicional introduce unos 67 ms de latencia. El diagnóstico pone un límite de 27 segundos a la espera de FFmpeg y conserva las muestras parciales si se agota.

Al repetir `--clip --camera` con movimiento sintético, la cámara pasó de 27,60 a 29,05 fps sin repetir entre ensayos. Windows midió 29,03 cambios por segundo y tres pausas de al menos 100 ms en el segundo. Con `--clip` solo, Windows midió 29,93 cambios por segundo y una pausa de 100 ms. El clip arrancó en 60 ms y su archivo mantuvo 30,00 fps. Son muestras individuales sometidas a carga variable.

La prueba independiente `node apps/broadcast/tests/projector-live-check.mjs 30 direct --7700 --sample` midió 29,76 cambios por segundo en la ventana ya abierta sin clip. Para validar con la consola, mantener movimiento, pulsar Grabar clip en el formato vertical y comparar la sección de diagnóstico con el clip local. Repetir con la cámara virtual encendida antes de iniciar la medición. Los FPS de cámara cuentan publicaciones del puente. Los cambios de Windows dependen también del contenido.

## Recuperar el audio de la capturadora

En Fuentes, **Recuperar audio** abre solo la entrada configurada y conserva el vídeo y los niveles de Yo y Público. Si Windows rechaza la solicitud se mantiene la conexión anterior. Si falta el audio al restaurar la escena o termina la pista, Broadcast reintenta con permiso concedido y una entrada específica. También revisa entradas ausentes al cambiar los dispositivos. Una pista activa que recibe silencio requiere intervención manual para evitar reinicios durante pausas del juego.

Desde la raíz ejecutar `node apps/broadcast/tests/quick-audio-browser.mjs` y `node --test apps/broadcast/tests/*.test.mjs`. El ensayo de Edge usa un tono sintético, verifica que no cambie la pista de vídeo y comprueba el monitor local con el público silenciado y la entrada ocupada. No comprueba la salida física de los audífonos.

## Sincronización de TikTok sin bordes

El reloj de salida apunta a 30 fps. La ventana elige el refresco cercano al plazo de cada cuadro y corrige gradualmente la diferencia con paneles de 59,94 Hz. Si falta un repintado, el temporizador de respaldo cubre ese cuadro y se vuelve a solicitar el siguiente repintado de inmediato. Con la ventana sin bordes lista se reduce a cinco por segundo la frecuencia de actualización de las previsualizaciones del editor. La resolución del programa se conserva.

Verificar con `node --test apps/broadcast/tests/video-profile.test.mjs` y `node --test apps/broadcast/tests/*.test.mjs`. En Windows se puede medir la ventana con `node apps/broadcast/tests/projector-live-check.mjs 60 direct --7700 --sample`. Para contrastar el envío local se usó una prueba aparte de 60 segundos a 1080 × 1920 con gfxcapture, NVIDIA H.264, 7700 kb/s, GOP 60 y RTMP a 127.0.0.1. Se contaron cambios en el área del juego de ambas ventanas durante los últimos 59 segundos. Una zona inmóvil puede contar como pausa aunque se sigan presentando cuadros.

Con la PS5 real y entrega directa de texturas a NVIDIA se recibieron 1800 cuadros. Hubo dos intervalos de al menos 100 ms sin cambios en MasterRec y nueve en la vista previa de LIVE Studio. El receptor FFmpeg informó un error de lectura al terminar la conexión. El envío local no mide la codificación interna de TikTok ni el servicio remoto. La comparación entre partidas con distinto movimiento no permite atribuir una mejora al cambio de reloj.

## Preparación de la grabación doble y entrada USB

Con la ventana clásica lista y los dos formatos en **Grabar**, Broadcast prepara también el codificador horizontal. Abre la ventana y deja estabilizar la imagen antes del programa. Crear codificadores por hardware puede interrumpir temporalmente la entrega USB. La reserva consume una sesión adicional del codificador y memoria mientras está disponible. No graba audio ni vídeo antes de pulsar el botón. Si falta una reserva, se conserva el arranque habitual.

Al detener, Broadcast vacía el codificador local y puede conservarlo para otra toma compatible. Cada archivo vuelve a empezar con una cabecera, un cuadro clave, reloj y pista de audio propios. Cerrar la ventana libera las reservas. Un cambio de resolución las invalida. Si Windows detecta la capturadora pero no permite abrirla, comprueba que LIVE Studio esté capturando la ventana de MasterRec y no tenga abierta también la entrada USB.

En **Diagnóstico**, cada par de tiempos de pista expresa los ms entre lecturas y los ms entre las marcas de los cuadros recibidos. Una lectura tardía con marca cercana puede preceder a una ráfaga o un salto posterior. El timestamp que proporciona Chromium no identifica por sí solo un fallo de la consola o del dispositivo.

Para repetir el ensayo físico, con USB2 Video libre, usa `node apps/broadcast/tests/ps5-window.mjs 20 --usb2-video --input-probe`. Reserva espacio para doce MKV temporales y mantén la misma escena. La sonda alterna tres veces consola sola, doble y doble con un tercer codificador de ensayo. Las series arrival, pts y used muestran FPS, p95, p99, máximo, número de cortes y repeticiones. Las tareas largas y los cortes se indican en ms desde cada fase. La prueba analiza los archivos tras las tomas. No abre LIVE Studio ni inicia transmisiones.

### Aislar cortes espontáneos de entrada

Con la ventana vertical abierta, **Ver registro** muestra los máximos de lectura y de separación entre marcas cuando alguno alcanza 100 ms. La entrada se escribe al resumir unos dos segundos de actividad. Los máximos pueden proceder de cuadros o pistas diferentes y se calculan al recibir el siguiente cuadro. Si deja de llegar vídeo definitivamente no se puede calcular ese último intervalo. El registro también indica cuándo acaba cada intento de preparar el grabador local WebCodecs y cuánto duró. Una reserva reutilizada no necesita otra preparación. Para ver el detalle por pista, usar **Diagnóstico**. El registro local no mide aperturas de codificadores de otras aplicaciones.

Para las sondas de S03, cerrar antes las aplicaciones que usen USB2 Video. Desde la raíz, con Node 24 y Playwright, ejecutar por separado `node apps/broadcast/tests/usb-delivery.mjs dshow 90 --usb2-video`, `node apps/broadcast/tests/usb-delivery.mjs edge 90 --usb2-video` y `node apps/broadcast/tests/ps5-window.mjs 90 --usb2-video --input-only`. La primera mide paquetes sin decodificar, la segunda lee VideoFrame en una página aislada y la tercera añade Broadcast y la ventana clásica. Descartan tres segundos de preparación. No miden movimiento. Para ensayar la apertura del codificador ejecutar `node apps/broadcast/tests/ps5-window.mjs 10 --usb2-video --cold-encoder`. Alterna tres controles y tres preparaciones sobre negro sin grabar. Evitar estas pruebas durante un directo.

## Diagnóstico de congelaciones

Abre **TikTok sin bordes** y **Diagnóstico → Medir 30 s**. En **Cadencia por tramo** se muestran intervalos en ms y cortes de al menos 100 ms. Marca **Ensayo con movimiento continuo conocido** solo si puedes garantizarlo durante toda la toma. El informe se descarga localmente con **Guardar informe**. Para revisar un MKV de una salida, clip o grabación local de LIVE Studio, analiza una copia una vez terminadas las tomas. El análisis usa hasta los primeros 120 s.

- **Lectura de pista** mide cuándo el lector del motor recibe cada VideoFrame. **Cuadro utilizado** sigue su timestamp al dibujarlo, una vez por ciclo aunque esté en ambas salidas. Un mismo timestamp repetido indica reutilización. Dos timestamps nuevos pueden llevar píxeles idénticos. Los números identifican pistas dentro del ensayo, sin guardar identificadores de dispositivo. Mantén las mismas fuentes durante la toma. Una reconexión o cambio de escena invalida la comparación. El lector depende del hilo de la página y no mide directamente el HDMI.
- **Composición** mide el lienzo vertical terminado. **Repintado estimado** mide la devolución del navegador. **Salida** y **Clip** miden el ritmo antes de codificar, entre su primer y último cuadro. Si se paran todos los contadores del navegador a la vez, comprueba el hilo principal antes de atribuir el corte al USB.
- **Windows** observa la ventana mediante WGC durante unos 20 s tras descartar el primer segundo. Tiene su propio origen de tiempo. Los PTS y las huellas reducidas separan ausencia de muestras de falta de cambio visible. La sonda puede recibir 60 muestras/s para un programa de 30 FPS. Compara cambios/s, no el porcentaje bruto de duplicados. En un archivo, los PTS miden la entrega codificada. La compresión, el ruido y las capas animadas pueden ocultar una imagen inmóvil.
- Un corte describe el intervalo completo entre muestras. Una pausa con entregas regulares es indeterminada sin movimiento de referencia. Si se interrumpe la pista y se reutiliza el cuadro mientras continúa la composición, empieza por la entrada. Si se mantiene la pista y se para la composición, revisa el motor. Si el archivo es fluido y solo se para la vista previa, comprueba la selección de ventana y el escalado de LIVE Studio. Una vista previa por sí sola no mide la entrada interna ni la recepción remota.

En Windows ejecuta por separado `node apps/broadcast/tests/diagnostics-browser.mjs --window-only --inject` para quietud, congelación y corte de entrega, y `node apps/broadcast/tests/diagnostics-browser.mjs --instant --parallel-clip` para dos MKV y un tercer codificador local en memoria durante 15 s. Este último usa el grabador de Broadcast en una página temporal. No añade una segunda sesión de archivo del mismo formato al servidor. Prueba también el flujo normal con `--clip --instant`.

## Pausas en la vista previa de LIVE Studio

Con la ventana vertical abierta y ambas salidas en modo de grabación local, Broadcast prepara el codificador horizontal con un cuadro negro antes de arrancar los dos relojes de grabación. Si hay cuenta atrás, aprovecha ese intervalo. El audio se conecta al empezar. Las salidas de transmisión mantienen el arranque independiente.

Para repetir el ensayo sintético en Windows con Edge y Playwright, ejecutar `node apps/broadcast/tests/diagnostics-browser.mjs` y repetir con `--instant` para omitir la cuenta atrás. Revisar los primeros 2,2 segundos de cada archivo además de la captura de Windows. El movimiento sintético no mide la entrada USB.

Para localizar pausas periódicas en PS5 a 1080p30, comparar por separado la zona del juego en la ventana 9x16 y la vista previa de LIVE Studio. Mantener movimiento continuo y excluir el avatar y las alertas. Medir primero sin grabar. Después, con el LIVE apagado, comprobar una grabación local hecha por LIVE Studio. Una grabación de Broadcast solo permite verificar la señal anterior a la captura de TikTok. Un archivo con 30 marcas de tiempo por segundo puede contener imágenes repetidas.

## TikTok GPU · Beta en Windows

En vertical, cerrar la ventana anterior y elegir **TikTok GPU · Beta**. En LIVE Studio seleccionar **powershell.exe — MasterRec - TikTok GPU Directo** y pulsar **Aplicar**. Comprobar la parte inferior de la escena y el avatar antes de emitir. La ventana solo lleva vídeo. El audio se configura aparte.

Broadcast conserva el lienzo limpio para grabar clips y transfiere la imagen completa a un lienzo de presentación en el siguiente refresco. Si el refresco se retrasa, conserva solo la última imagen disponible. Evita la codificación H.264 intermedia y su posterior decodificación. La aceleración efectiva depende de Edge, Windows y el controlador. El contador de presentación mide las transferencias al lienzo. Para medir lo que captura Windows, usar el diagnóstico con movimiento continuo. Comparar también con la vista previa de LIVE Studio bajo la misma carga.

**Mayús + clic** en **TikTok GPU · Beta** conserva el reproductor anterior **ffplay.exe — MasterRec - TikTok GPU** con H.264 local y Direct3D 11. Para volver a la opción clásica cerrar la ventana GPU, abrir **TikTok sin bordes** y seleccionar **powershell.exe — MasterRec - TikTok 9x16**.

La entrega al reproductor cuenta cuadros aceptados por la tubería. La medición de Windows cuenta cambios visibles y puede ser menor. Medir con movimiento continuo y mantener visible el programa. Hasta verificar el rendimiento del equipo se recomienda la ventana clásica. El modo nativo requiere capacidad para una codificación adicional y una presentación Direct3D 11.

La captura de la ventana OpenGL en un monitor de 1080 píxeles de alto devolvía negro desde la fila 1080 hasta el final del lienzo vertical. Reiniciar Broadcast por completo para cargar el nuevo reproductor. Verificar con `node apps/broadcast/tests/gpu-bounds.mjs`. La prueba crea un patrón de dos colores y verifica mediante Windows Graphics Capture las dimensiones y el color a diez píxeles del borde inferior de ambas resoluciones.

Desde la raíz, con Node 24, Edge, Playwright y FFmpeg del proyecto, ejecutar por separado:

```powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/diagnostics-browser.mjs --window-only
node apps/broadcast/tests/diagnostics-browser.mjs --gpu --window-only
node apps/broadcast/tests/diagnostics-browser.mjs --direct --window-only
node apps/broadcast/tests/diagnostics-browser.mjs --direct --clip
node apps/broadcast/tests/projector-live-check.mjs 60 direct --gpu-direct --7700 --sample
node apps/broadcast/tests/diagnostics-browser.mjs --gpu --clip
```

La opción adicional `--hold` en modo `--window-only` deja la ventana de ensayo abierta 80 segundos antes de medir. La barra sintética sale del centro de la imagen una vez por recorrido. Para una comparación externa medir el cuadro completo y descartar pruebas con recorte central de esa barra. La simulación RTMP se limita a un receptor en la dirección de bucle local, sin iniciar un LIVE.

### S03 · Serie automática de grabaciones locales

Con Node 24, Playwright y Edge, ejecutar desde la raíz una sola serie a la vez.

```powershell
node apps/broadcast/tests/ps5-window.mjs 10 --dual-series --synthetic
```

Usa perfil temporal, cámara simulada con movimiento a 30 Hz y lienzo real de 1080 × 1920. En Edge sin interfaz se sustituye únicamente el ajuste Win32 de la ventana por un tamaño controlado. La primera doble detiene H y después V para detectar preparaciones innecesarias. Las dos siguientes paran juntas. Se comprueban los codificadores iniciales y su reutilización en el ensayo sintético. El lector informa FPS, p95, p99, máximo, cortes y repeticiones. Los MKV temporales se analizan en serie después de cerrar Edge. Las imágenes parecidas también pueden indicar quietud.

Para validar físicamente, sustituir el comando por `node apps/broadcast/tests/ps5-window.mjs 90 --dual-series --usb2-video` con USB2 Video libre y movimiento continuo. Usa la PS5 centrada, sin micrófono ni proyecto habitual. Hay 90 s desde la apertura para seleccionar la ventana en la vista previa local de Studio si se quiere comprobar esa condición. Mantenerla fija durante las tres dobles. No emitir. El ensayo solo acepta grabación local AVC/PCM a 1080, con cero destinos. No utiliza la sonda WGC ni mide la recepción interna de Studio. La carpeta temporal impresa contiene las grabaciones, que deben tratarse como privadas.
