# MasterRec Broadcast

App local de transmisión para Windows. Chromium compone dos lienzos independientes y un proceso FFmpeg por salida convierte la captura a H.264 y AAC para grabación MKV o emisión RTMP/RTMPS. Puede grabar y emitir la misma composición con una sola codificación de salida.

## Abrir y producir

1. Ejecuta **Start Broadcast.cmd**. El panel abre en Edge o Chrome. Al cerrar la última ventana abierta por el lanzador, Broadcast finaliza lo que esté grabando y cierra la consola. También puedes abrir `http://127.0.0.1:4790` manualmente.
2. Crea o duplica una escena y usa **+ Añadir fuente**. Para la PS5, elige **Dispositivo de captura de video** y selecciona `USB2 Video` y `Digital Audio Interface (USB2 Digital Audio)` si esos son los nombres de tu capturadora. Si faltan los nombres, usa **Dar permiso para listar**. Puedes añadir el sonido de la capturadora por separado con **Entrada de audio**. Activa una sola de las dos rutas de audio para evitar duplicarlo.
3. Para B-roll, abre **Open output** en B-roll Studio. Para el avatar, abre **Avatar Capture** en Avatar Studio. Regresa a **Fuentes** en Broadcast y selecciona la ventana o pestaña correspondiente. También puedes añadir una pantalla, archivos de imagen, video o audio, y texto. Usa el ojo de cada fila para ocultar la capa en el formato seleccionado. Arrastra las filas para ordenar las capas y usa los tiradores de la vista previa para mover o redimensionar. Pulsa **Recortar** para ajustar sus bordes. Ambos formatos usan la misma mezcla de audio.
4. En **Configurar escena**, elige horizontal, vertical o ambos. Cada formato guarda su modo, calidad y destino RTMP o RTMPS dentro de esa escena. **Grabar** sirve para ensayar sin conexión. Para emitir, pega la URL completa, incluida la clave. En Windows, Broadcast cifra ese destino con la cuenta del usuario al guardar. Si usas dos destinos a la vez, configura una URL independiente por salida y comprueba que cada destino acepte ese formato.
5. Pulsa **Iniciar salidas**. Cuando termines, usa **Detener** en cada formato y espera el mensaje de confirmación antes de cerrar la app. Las grabaciones se guardan en `recordings\` y se pueden abrir en Potaje Clipper.

Al cambiar de escena con salidas activas, Broadcast actualiza los formatos que existan en la escena seleccionada. Una salida cuyo formato no existe en esa escena conserva su programa anterior. La calidad y el destino de una salida activa se mantienen hasta detenerla, y los ajustes guardados se aplican al siguiente arranque. El micrófono principal y el soundboard se oyen en ambas salidas. Las demás entradas siguen la escena que está en programa para cada formato.

### Editar fuera del cuadro

El contorno claro delimita lo que sale al directo. La zona rayada permite ver, seleccionar y dimensionar las partes de una fuente que sobresalen. Arrastra el cuerpo para moverla y los tiradores para cambiar el tamaño. Mantén **Alt** al arrastrar un tirador para recortar ese borde. Si arrastras desde el cuerpo con **Alt**, se recorta el borde más cercano al punto inicial. Usa **Ctrl + rueda** para ampliar o alejar la vista, el botón central para desplazarla y **Centrar vista** para recuperar el encuadre de edición.

Al reabrir la app, Broadcast restaura las escenas, los archivos locales y las entradas físicas que Windows siga detectando y que ya tengan permiso en el navegador. **Avatar Capture** se conecta directamente cuando Avatar Studio está abierto con una versión compatible. Para una captura de pantalla, una ventana normal o la salida de B-roll, pulsa **Conectar fuente** y confirma el permiso de Chromium. La fila te avisa cuando una señal está pendiente. Para tu primera prueba, graba ambos formatos a 720p y revisa video y audio antes de emitir.

## Mezclador y soundboard

- El **Mezclador** separa micrófono, capturadora, entradas físicas y archivos. Ajusta a cada uno su volumen o mute. La capturadora, entradas físicas y archivos también se oyen por defecto en tus audífonos. El botón **Audífonos** cambia la escucha local sin cambiar qué sale al directo. El micrófono principal y las capturas de pantalla o ventana empiezan con su escucha local desactivada.
- Si dos capas usan la misma entrada física, Broadcast la mezcla una sola vez por formato y una sola vez en audífonos. El selector de pantalla solicita audio de la ventana o pestaña elegida para evitar recapturar la mezcla completa del equipo.
- En **Soundboard**, añade un audio y ajusta volumen y bucle. **Reproducir** incorpora el sonido a la mezcla y a tus audífonos. **Escuchar en privado** solo lo envía a la salida de audio local. El botón **Audífonos** del soundboard controla la escucha de los efectos que se disparan al aire.
- Usa **Asignar atajo** y luego **Activar atajos globales** para disparar sonidos desde otra ventana. Un atajo en bucle alterna entre iniciar y detener. Si otra app ya usa la combinación, Broadcast avisa. **Detener sonidos** detiene los efectos y bucles del soundboard.
- Escenas, archivos importados y ajustes se guardan en el perfil local de Broadcast. Vuelve a conectar las fuentes físicas o ventanas desde la lista si el navegador necesita permiso al abrir otra sesión.

## Dependencias

Node.js 20 o posterior y FFmpeg con `libx264`. Broadcast reutiliza el FFmpeg instalado con Potaje Clipper si está disponible. En otro equipo, pon `ffmpeg` en `PATH` o define `MASTERREC_FFMPEG` con la ruta del ejecutable. Puedes cambiar el puerto con `MASTERREC_BROADCAST_PORT` y la carpeta de grabaciones con `MASTERREC_RECORDINGS`.

## Código abierto consultado

- [OBS Studio y libobs](https://github.com/obsproject/obs-studio) es una base abierta para una aplicación con captura nativa y complementos de OBS.
- [Node OBS de Streamlabs](https://github.com/streamlabs/obs-studio-node) muestra cómo otro proyecto integra libobs con Node y una interfaz distinta.
- [FFmpeg](https://ffmpeg.org/ffmpeg-formats.html) proporciona la codificación y las salidas de esta app. El compositor de Broadcast usa las APIs de captura de Chromium y ejecuta FFmpeg como un programa separado.
