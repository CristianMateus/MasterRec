# Realización · MasterRec Broadcast 1.5

El objetivo es dirigir un programa mientras juegas. Una transición cambia de escena. Una animación mueve una fuente. Una secuencia combina acciones locales y puede esperar una señal tuya.

## Preparar Gameplay y Solo cara

1. En Gameplay, encuadra la cámara en cada formato que uses. Pulsa **Realización → Crear botón de esta escena**.
2. Duplica Gameplay como **Solo cara**. Conserva la misma fuente de cámara. Oculta el juego, ajusta su audio si hace falta y amplía la cámara en cada formato. El ojo controla solo la imagen.
3. Crea también un botón para Solo cara. Elige **Movimiento inteligente** y empieza por 600 ms. Prueba ambos botones. Al compartir el identificador de fuente se interpolan el encuadre y el recorte. Una cámara añadida de nuevo tendrá un identificador distinto.
4. En **Editar secuencias y atajos**, selecciona un botón y pulsa **Asignar atajo**. Retroceso quita la asignación y Escape la cancela. Se comparte el límite de 64 atajos con el soundboard y su interruptor global.

Los proyectos sin ajustes de Realización empiezan con corte directo. La transición es global. Deslizar y barrer se adaptan al eje de cada lienzo. Los efectos solo alcanzan formatos habilitados en la escena de destino. Una salida que conserva otra escena sigue con sus propias capas y audio. El modo de salida Desactivada permite seguir preparando la vista previa de un formato habilitado sin iniciar una emisión.

## Animar una fuente

En **Realización → Animar fuente**, selecciona la fuente y el formato. Cambiar una propiedad con **Formatos disponibles** aplica esa propiedad a los formatos habilitados que incluyen la fuente. Si sus ajustes difieren, el panel muestra el primero. Selecciona cada uno para revisarlo por separado.

- Entrada y salida se disparan al mostrar y ocultar con el ojo. El énfasis se dispara con el botón al aire o con una acción de la secuencia.
- **Probar en privado** usa la composición actual como muestra en un lienzo pequeño. Simula el movimiento o el cambio de escena. Los botones de ejecución sí afectan a las salidas activas.
- Para un stinger importa un WebM de duración finita de hasta 10 segundos. Se reproduce silenciado y centrado, cubriendo el lienzo. Coloca el cambio donde la cortinilla tape la imagen. Si el archivo no está listo, se usa fundido. Conviene mantener el logo en la zona central común a ambos formatos.

## Presentar la Rueda de la Fortuna

1. Añade **Ruleta** a los formatos deseados, déjala visible y ajusta la caja en cada lienzo. Escribe de dos a diez opciones en Stream Tools, una por línea.
2. Pulsa **Presentar ruleta** para la presentación estándar. También puedes lanzar la plantilla editable desde Realización. Aparecen la cortinilla y la ruleta sobre un fondo atenuado.
3. Al terminar la entrada, pulsa **Girar ruleta**. Si usaste el botón de una secuencia, puedes repetir su atajo. El mismo giro determina el ganador para ambos formatos. La plantilla muestra el resultado cuatro segundos, retira la rueda y restaura el estado anterior, incluido un resultado previo si existía.
4. **Cancelar efectos** interrumpe la presentación. Girar directamente desde Stream Tools sin presentar mantiene el flujo clásico.

La presentación utiliza la primera ruleta visible en el orden de capas de cada formato. El título y la atenuación se limitan a los formatos con ruleta. Mantén la presentación dentro de una única escena.

## Crear secuencias y automatizaciones

Elige una plantilla o Vacía y pulsa **Nueva**. Cambia el nombre, añade acciones, ordénalas con las flechas y asígnales sus recursos. La configuración se guarda en el perfil local. Los cambios durante la reproducción se aplican en la siguiente ejecución.

- **Cortinilla** usa una duración en milisegundos. **Título hasta continuar** mantiene el texto hasta pulsar Continuar. **Esperar botón** introduce una pausa sin título.
- **Oscurecer y bajar audio** atenúa las fuentes de medios y capturadoras del programa. Conserva micrófono, entradas de audio independientes, música de fondo, voz, soundboard y monitor local.
- **Sonido en paralelo** inicia un sonido del soundboard y continúa con la acción siguiente. **Reproducir y esperar sonido** espera su final. Ambos reproducen una vez. La restauración corta los sonidos de la secuencia. Añade una espera si necesitas que una pista en paralelo siga sonando.
- **Cambiar escena** usa la transición elegida y espera su final. Cambiar manualmente cancela la secuencia. Cancelar limpia los efectos temporales y conserva la escena seleccionada.
- Puedes asociar una secuencia a cada evento de inicio de salidas, cierre de encuesta, final de giro normal o seguidor recibido. Una asignación nueva reemplaza la anterior para ese evento. Los eventos de widgets requieren una fuente visible. Los cambios de escena siguen la configuración propia de la escena de destino.
- Solo se ejecuta una secuencia a la vez. Los eventos durante otra secuencia se descartan. Ninguna secuencia comienza a emitir o detiene una grabación por sí sola.

## Verificación

Desde la raíz del repositorio ejecuta `node --test apps/broadcast/tests/direction.test.mjs`. Para la prueba opcional de integración usa `node apps/broadcast/tests/direction-browser.mjs` con Edge, Node compatible con Playwright y el paquete playwright disponible. Puedes definir PLAYWRIGHT_PATH con su directorio absoluto y FFPROBE con la ruta del ejecutable. Se usa el FFmpeg local de Broadcast.

La prueba reserva el puerto local 24879, usa un perfil temporal sin permisos de dispositivo y guarda dos MKV sintéticos en la carpeta temporal que imprime al terminar. Comprueba formatos, pausa, resultado, cancelación, persistencia y una salida vertical retenida mientras cambia la horizontal. Durante la grabación reinicia una capturadora simulada con pistas activas y después de una desconexión. Verifica ambas imágenes, el medidor de sonido, el volumen y la escucha local. Antes de un directo prueba también la capturadora, atajos, cámara virtual, consumo de GPU y sincronía de audio con tu configuración real.
