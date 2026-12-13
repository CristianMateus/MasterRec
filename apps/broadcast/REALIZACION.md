# Realización · MasterRec Broadcast 1.5

El objetivo es dirigir un programa mientras juegas. Una transición cambia de escena. Una animación mueve una fuente. Una secuencia combina acciones locales y puede esperar una señal tuya.

## Preparar Gameplay y Solo cara

1. Abre **Realización → Escenas**. En Gameplay encuadra la cámara para cada formato que utilices.
2. Pulsa **Duplicar escena** y ponle **Solo cara**. Conserva la misma fuente de cámara. Oculta el juego, ajusta su audio si hace falta y amplía la cámara en cada formato. El ojo controla solo la imagen.
3. Pulsa **Inteligente** para ver una simulación privada. Prueba 600 ms. Pulsa el nombre de la escena de destino para cambiar al aire. La cámara se moverá entre los dos encuadres si comparte identificador en ambas escenas.
4. Para cambiar sin salir del juego, selecciona la escena y pulsa **Asignar atajo a esta escena**. Presiona la combinación. Retroceso la quita y Escape cancela. El soundboard comparte el interruptor y el límite de 64 atajos.

El estilo se guarda para todos los cambios. Los proyectos anteriores empiezan con corte directo. Deslizar y barrer se adaptan al eje del lienzo. Una salida con otra escena retenida conserva sus capas y audio. El modo Desactivada permite preparar un formato habilitado sin emitir.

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
objetivo,descripción,minutero,URL
Sin saltar,Juega sin usar el salto,02:30,
Solo caminar,Avanza sin correr,5,https://example.org/guia
El chat elige,"Espera la votación, luego empieza",,
```

Las tres primeras columnas son obligatorias. **URL** es opcional. Puedes mantener tu CSV de tres columnas o dejar la dirección vacía en ciertas filas. Se admite cualquier orden de columnas y se necesitan al menos dos objetivos. Se aceptan comas o punto y coma, UTF-8 o Windows-1252 y encabezados con o sin tilde. El minutero acepta minutos o MM:SS. Cero o vacío deja la opción sin reloj. La descripción puede quedar vacía. Los textos largos se acortan en el rótulo y se muestran completos en el panel. La importación es local.

### Consultar guías y controlar el directo

Usa direcciones web completas con HTTPS o HTTP, sin credenciales. Si gana un reto con URL, **Abrir guía** muestra el dominio en el panel y abre la página en otra ventana o pestaña al pulsarlo. La guía funciona incluso con el rótulo desactivado. No se abre automáticamente ni se dibuja en el programa. Si compartes el escritorio entero, las ventanas que abras en ese escritorio podrían verse en la captura.

Pulsa **Ver controles junto a las vistas** para ir a la barra de realización situada sobre las composiciones. Desde allí puedes presentar, girar, ocultar la rueda, ejecutar secuencias y controlar el desafío. **Ruleta ⚙** vuelve a los ajustes. En ventanas bajas o muy estrechas la barra no se fija para dejar espacio a las vistas.

### Desafíos con reloj opcional

En **Ruleta**, deja activado **Fijar el desafío ganador en pantalla**. Abre **Tiempo por opción** y asigna los minutos y segundos a cada fila. Cero en ambos campos significa que el desafío no tiene límite de tiempo. También puedes pegar la lista directamente.

```text
Jugar sin saltar | 02:30
El chat elige la siguiente partida
Solo caminar | 03:00
```

El sufijo de tiempo se guarda en la línea para que viaje con ella al reordenar las opciones. El público ve el nombre del desafío y, si corresponde, la cuenta regresiva. El reloj empieza cuando se detiene la rueda. La ruleta se puede ocultar sin retirar el desafío.

El rótulo aparece centrado en la parte inferior del formato vertical y en la parte superior del horizontal. Puedes pausar, reanudar, reiniciar el reloj o quitar el desafío. Al llegar a cero, se muestra **Tiempo cumplido** durante cuatro segundos. Sin reloj, el objetivo permanece hasta que lo quites o salga otro ganador. Los ajustes se guardan por escena y el desafío activo solo dura durante la sesión. Desactiva la casilla para sorteos sin rótulo.

### Descripciones largas en pantalla

En **Realización → Ruleta**, elige **Tiempo por página antes de contraer la alerta**. Las descripciones largas se amplían al anunciar el ganador. Cada página permanece 10 segundos por defecto. También puedes elegir 5, 15 o 30 segundos, o **Solo manual**. La preferencia se guarda por escena.

En horizontal se muestran hasta cuatro líneas de descripción por página. En vertical se muestran hasta seis. Si participan ambos formatos, comparten páginas de hasta cuatro líneas. Después de la última página queda el objetivo con una línea de descripción y el reloj, si lo tiene.

Usa **Expandir alerta**, **Contraer alerta** o **Siguiente** junto al desafío o en la barra de las vistas previas. Al expandir se vuelve a la primera página. Estos controles no cambian el minutero ni la duración de la ruleta. Si el desafío termina antes de completar las páginas, la alerta se retira como de costumbre.

## Crear secuencias y automatizaciones

Abre **Realización → Secuencias → Editar secuencias y atajos**. Elige una plantilla o Vacía y pulsa **Crear secuencia**. Cambia el nombre, añade acciones, ordénalas con las flechas y asígnales sus recursos. La configuración se guarda en el perfil local. Los cambios durante la reproducción se aplican en la siguiente ejecución.

- **Cortinilla** usa una duración en milisegundos. **Título hasta continuar** mantiene el texto hasta pulsar Continuar. **Esperar botón** introduce una pausa sin título.
- **Oscurecer y bajar audio** atenúa las fuentes de medios y capturadoras del programa. Conserva micrófono, entradas de audio independientes, música de fondo, voz, soundboard y monitor local.
- **Sonido en paralelo** inicia un sonido del soundboard y continúa con la acción siguiente. **Reproducir y esperar sonido** espera su final. Ambos reproducen una vez. La restauración corta los sonidos de la secuencia. Añade una espera si necesitas que una pista en paralelo siga sonando.
- **Cambiar escena** usa la transición elegida y espera su final. Cambiar manualmente cancela la secuencia. Cancelar limpia los efectos temporales y conserva la escena seleccionada.
- Puedes asociar una secuencia a cada evento de inicio de salidas, cierre de encuesta, final de giro normal o seguidor recibido. Una asignación nueva reemplaza la anterior para ese evento. Los eventos de widgets requieren una fuente visible. Los cambios de escena siguen la configuración propia de la escena de destino.
- Solo se ejecuta una secuencia a la vez. Los eventos durante otra secuencia se descartan. Ninguna secuencia comienza a emitir o detiene una grabación por sí sola.

## Verificación

Desde la raíz del repositorio ejecuta `node --test apps/broadcast/tests/direction.test.mjs apps/broadcast/tests/wheel.test.mjs`. Para la prueba opcional de integración usa `node apps/broadcast/tests/direction-browser.mjs` con Edge, Node compatible con Playwright y el paquete playwright disponible. Puedes definir PLAYWRIGHT_PATH con su directorio absoluto y FFPROBE con la ruta del ejecutable. Se usa el FFmpeg local de Broadcast.

La prueba reserva el puerto local 24879, usa un perfil temporal sin permisos de dispositivo y guarda dos MKV sintéticos en la carpeta temporal que imprime al terminar. Comprueba formatos, pausa, resultado, cancelación, persistencia y una salida vertical retenida mientras cambia la horizontal. Durante la grabación reinicia una capturadora simulada con pistas activas y después de una desconexión. Verifica ambas imágenes, el medidor de sonido, el volumen y la escucha local. Antes de un directo prueba también la capturadora, atajos, cámara virtual, consumo de GPU y sincronía de audio con tu configuración real.
