# MasterRec Broadcast

App local de transmisión para Windows. Chromium compone dos lienzos independientes y un proceso FFmpeg por salida convierte la captura a H.264 y AAC para grabación MKV o emisión RTMP/RTMPS. Puede grabar y emitir la misma composición con una sola codificación de salida.

## Abrir y producir

1. Ejecuta **Start Broadcast.cmd** y deja la consola abierta. El panel abre en Edge o Chrome. También puedes abrir `http://127.0.0.1:4790` manualmente.
2. Desde **Aplicaciones**, abre Avatar Studio, B-roll Studio o Potaje Clipper. Para capturar B-roll, abre **Open output** en B-roll Studio. Para el avatar, abre **Avatar Capture** en Avatar Studio. Regresa a **Fuentes** en Broadcast y selecciona la ventana o pestaña correspondiente. Conserva abiertas las ventanas capturadas. También puedes añadir una pantalla, un archivo de imagen o video y un texto editable.
3. Ajusta la posición, el tamaño, el recorte y la visibilidad de cada capa en cada formato. Arrastra una capa en la vista previa para moverla. Activa el micrófono en Broadcast y, si el selector ofreció audio para una fuente, actívalo desde esa capa. Ambos formatos usan la misma mezcla de audio.
4. Configura cada salida. **Grabar** sirve para ensayar sin conexión. Para emitir, pega la URL RTMP o RTMPS completa, incluida la clave, en el formato que corresponda. Si usas dos destinos a la vez, configura una URL independiente por salida y comprueba que cada destino acepte ese formato.
5. Pulsa **Iniciar salidas**. Cuando termines, usa **Detener** en cada formato y espera el mensaje de confirmación antes de cerrar la app. Las grabaciones se guardan en `recordings\` y se pueden abrir en Potaje Clipper.

El selector de Chromium requiere elegir las ventanas de nuevo al abrir otra sesión. La disponibilidad del audio de pantalla o ventana depende de Windows y del navegador. Las claves RTMP se usan durante la sesión y se excluyen de la configuración persistente. Para tu primera prueba, graba ambos formatos a 720p y revisa video y audio antes de emitir.

## Dependencias

Node.js 20 o posterior y FFmpeg con `libx264`. Broadcast reutiliza el FFmpeg instalado con Potaje Clipper si está disponible. En otro equipo, pon `ffmpeg` en `PATH` o define `MASTERREC_FFMPEG` con la ruta del ejecutable. Puedes cambiar el puerto con `MASTERREC_BROADCAST_PORT` y la carpeta de grabaciones con `MASTERREC_RECORDINGS`.

## Código abierto consultado

- [OBS Studio y libobs](https://github.com/obsproject/obs-studio) es una base abierta para una aplicación con captura nativa y complementos de OBS.
- [Node OBS de Streamlabs](https://github.com/streamlabs/obs-studio-node) muestra cómo otro proyecto integra libobs con Node y una interfaz distinta.
- [FFmpeg](https://ffmpeg.org/ffmpeg-formats.html) proporciona la codificación y las salidas de esta app. El compositor de Broadcast usa las APIs de captura de Chromium y ejecuta FFmpeg como un programa separado.
