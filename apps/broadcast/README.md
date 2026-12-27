# MasterRec Broadcast

## Eliminar o recuperar escenas

Abre **Eliminar escenas…** en la barra de escenas o en **Realización → Escenas**. Marca una o varias filas. La búsqueda admite nombres sin tilde. **Seleccionar resultados** añade las coincidencias y conserva lo marcado fuera del filtro. Sin filtro puedes seleccionar todas salvo la actual. Si eliges manualmente la actual, se indica cuál se activará. Debe quedar al menos una escena.

El cuadro muestra vínculos directos con segmentos y secuencias. Al mover escenas a la papelera estos enlaces quedan pendientes. **Papelera → Restaurar** recupera las configuraciones y sus identificadores en el mismo perfil. Algunas capturas requieren volver a conectarse. La eliminación definitiva de la papelera conserva los archivos de biblioteca y las grabaciones. Reasigna los enlaces pendientes antes de usarlos.

Las escenas retenidas y la actual con una salida o un episodio en curso están protegidas. Cambia primero a otra escena que cubra los formatos en uso. Las pruebas `node apps/broadcast/tests/scene-manager-browser.mjs` y `node apps/broadcast/tests/direction-browser.mjs` usan Edge con perfiles temporales y fuentes sintéticas. No validan dispositivos físicos ni plataformas en directo.

En [Episodios 1.7](EPISODIOS.md) puedes preparar contenido por segmento, ensayar en privado, insertar noticias en directo y recuperar copias de episodios anteriores. Los controles compartidos de escena siguen disponibles.

## Micrófono y diagnóstico de voz

En **Mezcla → Micrófono principal**, **Nivelar voz y reducir picos** atenúa los graves profundos y los picos antes del monitor y de ambas salidas. Refuerza gradualmente hasta 6 dB una señal baja sostenida por encima del umbral. También puede elevar ruido ambiental intenso. El medidor en dBFS indica el pico de entrada y el ajuste aplicado. Cada mezcla tiene su propio limitador. Si aparece «Micrófono al límite», baja la ganancia física o el nivel de entrada de Windows. Un recorte que ya llegó desde el dispositivo no se puede reparar aquí.

Durante el directo, bajo cada vista, **RTMP · Mic** muestra el estado local de la voz. Si una fuente de escena usa el mismo identificador de dispositivo que el micrófono principal, manda el control del principal aunque esté más bajo. Al silenciarlo, esa copia también queda en silencio durante la sesión. Las demás entradas independientes conservan su mezcla. Si el mismo micrófono aparece con dos identificadores diferentes, silencia la copia manualmente.

Si inicias el directo desde TikTok LIVE Studio capturando la ventana o cámara virtual, revisa qué entrada escucha esa aplicación. Si seleccionas el micrófono físico, llegará la voz del dispositivo sin los efectos de Broadcast. Para enviar la mezcla de Broadcast usa su salida vertical en **Transmitir** con un destino RTMP autorizado.

Pulsa **Probar 5 s** con las salidas detenidas y escucha con audífonos. La muestra incluye la protección y el efecto antes del deslizador del mezclador. Solo se conserva en memoria y se descarta al repetir, apagar el micrófono, iniciar una salida o cerrar la aplicación. Si las palabras se cortan, compara dos pruebas con y sin **Suprimir ruido de fondo**. El filtro depende del dispositivo y del navegador.

Elige **Helio**, **Gigante** o **Robot** para cambiar la voz en tiempo real. **Voz natural** quita el efecto. El perfil recuerda la protección y el filtro de ruido. La voz siempre comienza en Natural al volver a abrir Broadcast.

Los avisos junto al micrófono y el último aviso de Mezcla señalan picos, cortes de silencio digital entre fragmentos de voz y posibles bloques repetidos. Son indicios locales. Una voz distorsionada por la plataforma o la conexión puede sonar bien en la prueba privada. Escuchar el retorno del directo desde otro dispositivo con audífonos permite comprobar ese tramo.

## Al terminar una sesión

**Fuentes → Liberar capturas** detiene las pantallas, ventanas y pestañas compartidas sin borrar el contenido de los episodios. Está disponible con las salidas y la ventana vertical detenidas. Detener solo la grabación conserva las conexiones para otra toma. Cerrar Broadcast libera las capturas.

En Windows se utiliza por defecto la agrupación nativa de ventanas. El auxiliar de iconos personalizados queda desactivado para aislar un problema intermitente de la búsqueda y el reproductor. La causa sigue sin confirmarse. Solo se activa con `MASTERREC_WINDOW_ICONS=1`. Las aplicaciones no reinician el Explorador ni cambian los servicios de Windows.

## Producción

En [Episodios · 1.6 en desarrollo](EPISODIOS.md) puedes consultar cómo preparar una escaleta, configurar transiciones por escena y presentar con guion privado y avisos de tiempo.

**Puntero** permite señalar en el programa desde la vista horizontal o vertical. Actívalo en la cabecera de la vista y mueve el mouse sobre la imagen, el video o la captura. El círculo amarillo sale en la grabación y el directo sobre el mismo punto del contenido compartido en ambas orientaciones, si el recorte lo deja visible. Al salir de la vista desaparece. Pulsa Esc para volver a mover capas. Funciona desde Broadcast, incluso si el navegador omite el cursor de la pestaña original.

Durante el directo Broadcast reduce el refresco del editor y muestra un aviso para dar prioridad a la salida. Consulta [Diagnóstico de grabación](REALIZACION.md#diagnóstico-de-grabación). Al grabar solicita 20 Mb/s para 1080p y 10 Mb/s para 720p al codificador del navegador. El tamaño real depende del contenido y del codificador. El bitrate de subida se configura por separado.

En [Realización](REALIZACION.md) encontrarás cómo preparar Gameplay y Solo cara, presentar la ruleta, animar fuentes, usar stingers y asignar secuencias a eventos o atajos globales.

App local de transmisión para Windows. Chromium compone dos lienzos independientes y un proceso FFmpeg por salida convierte la captura a H.264 y AAC para grabación MKV o emisión RTMP/RTMPS. Puede grabar y emitir la misma composición con una sola codificación de salida.

## Recuperar la capturadora durante el directo

Si se congela el juego o dejas de oírlo, asegura el cable USB y pulsa **Fuentes → Captura PS5 → Reiniciar conexión**. El botón aparece en la fila de cada capturadora o entrada de audio, incluso si está desconectada. Si agregaste el audio de la Play como otra fuente, usa también su botón si sigue en silencio.

Broadcast libera las pistas de esa fuente y vuelve a solicitar los dispositivos configurados, aunque el navegador aún marque la señal como activa. Reintenta hasta cuatro veces mientras Windows los detecta. Si cambió el identificador USB, busca una coincidencia única por nombre. Si falta el audio, puede recuperar solo el video y avisarte. Si el equipo sigue ausente, vuelve a conectar el USB y pulsa el botón otra vez. Usa **Conectar fuente** o **Configurar dispositivo** para elegir otra entrada.

La grabación y la transmisión siguen en marcha. Durante la reconexión faltarán la imagen y el sonido de esa fuente en los formatos que la comparten. Se conservan el encuadre, el volumen, el silencio y la escucha local. El botón reinicia la conexión de Broadcast y no modifica el controlador USB de Windows.

## Abrir y producir

1. Ejecuta **Start Broadcast.cmd**. El panel abre en Edge o Chrome. Al cerrar la última ventana abierta por el lanzador, Broadcast finaliza lo que esté grabando y cierra la consola. También puedes abrir `http://127.0.0.1:4790` manualmente.
2. Crea o duplica una escena y usa **+ Añadir fuente**. En **Añadir a**, elige ambos formatos, solo horizontal o solo vertical antes de elegir la fuente. Puedes cambiarlo después desde **Usar fuente en**, conservando el encuadre de cada formato. Para la PS5, elige **Dispositivo de captura de video** y selecciona `USB2 Video` y `Digital Audio Interface (USB2 Digital Audio)` si esos son los nombres de tu capturadora. Si faltan los nombres, usa **Dar permiso para listar**. Puedes añadir el sonido de la capturadora por separado con **Entrada de audio**.
3. Para B-roll, abre **Open output** en B-roll Studio. Para el avatar, abre **Avatar Capture** en Avatar Studio. Regresa a **Fuentes** en Broadcast y selecciona la ventana o pestaña correspondiente. También puedes añadir una pantalla, archivos de imagen, video o audio, y texto. Usa el ojo de cada fila para ocultar la capa en el formato seleccionado. Arrastra las filas para ordenar las capas y usa los tiradores de la vista previa para mover o redimensionar. Pulsa **Recortar** para ajustar sus bordes. Ambos formatos usan la misma mezcla de audio.
4. En **Destinos de transmisión**, guarda un nombre, plataforma, URL del servidor RTMP/RTMPS y clave por canal. En Windows, Broadcast cifra la URL y la clave con la cuenta del usuario. En **Configurar escena**, elige horizontal, vertical o ambos. Cada formato guarda su modo, calidad y los interruptores de sus destinos. Elige **Transmitir** o **Grabar y transmitir** para verlos. Si vas a enviar ambos formatos a una misma plataforma, guarda dos destinos con claves distintas. **Grabar** sirve para ensayar en local.
5. En la barra superior, inicia la salida horizontal, la vertical o ambas. Cada botón cambia a **Detener** para su salida cuando empieza el arranque. Si un formato ya está en marcha, **Iniciar ambas salidas** inicia el que falta cuando está configurado. Espera la confirmación antes de cerrar la app. Las grabaciones se guardan por defecto en `recordings\` y se pueden abrir en Potaje Clipper. Para elegir carpeta y nombre por episodio, consulta [Grabación y guion](EPISODIOS.md#grabación-y-guion).

Al cambiar de escena con salidas activas, Broadcast actualiza los formatos que existan en la escena seleccionada. Una salida cuyo formato no existe en esa escena conserva su programa anterior. La calidad y el destino de una salida activa se mantienen hasta detenerla, y los ajustes guardados se aplican al siguiente arranque. El micrófono principal y el soundboard se oyen en ambas salidas. Las demás entradas siguen la escena que está en programa para cada formato.

### Control de grabación

Para guardar un momento del directo, haz clic en **● REC** sobre la vista horizontal o vertical. Empieza a grabar desde ese momento, sin cuenta atrás. Usa **■ Detener clip** en la misma vista para guardar el MKV y seguir en directo. El botón **Detener** de la salida principal sigue controlando esa salida.

Cada formato tiene su propio clip. **REC** se oculta mientras ese formato ya esté grabando. Puedes usarlo con **Transmitir**, con la ventana vertical de TikTok LIVE Studio o sin activar una salida. El clip usa **Calidad**, la mezcla de audio de Broadcast y la carpeta del episodio o `recordings`. Las entradas y efectos añadidos únicamente en TikTok LIVE Studio quedan fuera del archivo. Los controles están fuera de la imagen del programa.

En **Grabar** y **Grabar y transmitir**, haz un clic directo para iniciar, cancelar la cuenta atrás o detener la grabación. Esto también se aplica al botón de ambas salidas cuando la acción afecta a una grabación y a **Detener** bajo cada vista. Enter, Espacio, los clics generados por scripts y el segundo clic de un doble clic se ignoran.

Si una toma acaba antes de tiempo, consulta **Ver registro**. Busca la entrada de parada del formato para distinguir el botón usado, un fallo de captura o envío local y el cierre de Broadcast. El cierre de la aplicación y los fallos técnicos siguen pudiendo finalizar una grabación. Si el proceso se interrumpe bruscamente, puede faltar el motivo.

### Estudio y accesos rápidos

Al preparar un episodio en escritorio se sitúan las vistas horizontal y vertical junto al guion. La barra derecha permite ir a **Guion**, **Fuentes**, **Avatar**, **Acciones** y **Mezcla**. Desplázate dentro de la columna para consultar controles largos sin perder de vista el programa. Por debajo de 871 píxeles de ancho, las herramientas pasan debajo de las vistas.

**Aplicaciones** permanece desplegada encima de **Escena**. Debajo de la escena, la barra conserva los cuatro accesos a **Episodios**, **Realización**, **Stream Tools** y **Sonidos y música**. Puedes abrir varios paneles a la vez. Para cerrar uno, vuelve a pulsar su botón resaltado o pulsa **Cerrar** en el encabezado del panel.

Abre **Sonidos y música** para configurar el soundboard, sus atajos, el texto a voz y las pistas de fondo. Cerrar la sección conserva los atajos activos.

En **Mostrar completo**, los tiradores se ajustan a la imagen visible y conservan su proporción. Al arrastrar una esquina permanece fija la opuesta. Al arrastrar un lado se conserva el centro del otro eje. Usa **Shift** para estirar libremente o **Alt** para recortar. **Llenar recuadro** mantiene el ajuste independiente del marco.

Verificación desde la raíz con Node 24 y Edge en perfiles temporales. Ejecuta `node --test apps/broadcast/tests/*.test.mjs`, `node apps/broadcast/tests/workspace-browser.mjs`, `node apps/broadcast/tests/episodes-browser.mjs`, `node apps/broadcast/tests/avatar-browser.mjs` y `node apps/broadcast/tests/direction-browser.mjs`. La prueba del estudio guarda capturas sintéticas en una carpeta temporal y comprueba tres tamaños de escritorio. No mide el rendimiento con dispositivos físicos ni una emisión pública.

### Potaje News y personajes por segmento

En **Episodios → Intro predeterminada** escribe hasta 48 caracteres o deja el campo vacío para ocultar el subtítulo. Se guarda con el proyecto. Puedes probarlo en horizontal y vertical sin salir al aire. En **Configurar escena** activa la intro al grabar y, si quieres, define otro subtítulo. En **Estilo del episodio** puedes heredar el ajuste, forzar la intro o desactivarla. El subtítulo del episodio preparado tiene prioridad sobre el de la escena y el del proyecto.

En Episodios, elige la escena, el personaje y, si quieres, **Mostrar Potaje News al dar paso**. Por ejemplo, usa Terapia con Potaje en el estudio y Kilómetro 12 para el móvil en la calle. Añade Avatar Capture a las escenas donde quieras verlo. Preparar o editar el guion no cambia el programa. Al dar paso al segmento, Broadcast pide el cambio al mismo Avatar Studio por su conexión directa. El selector también funciona sin cambiar de escena. Si el enlace aún está arrancando espera hasta 12 segundos por el personaje sin detener el programa. La captura manual de ventana solo lleva video. Todas las fuentes que comparten ese estudio ven un único personaje, incluso en una salida que conserva otra escena.

En **Configurar escena** puedes elegir una pista local, volumen, cuenta atrás y silencio del micrófono principal. La duración normal es de cuatro segundos. La cuenta en pantalla la sustituye y comienza cuando arranca la salida, después de la espera privada de grabación. La música se repite y se desvanece al terminar, al dar paso o al cambiar de escena. Elige **Iniciar intro** para mostrarla en la ventana vertical y **Finalizar intro** para interrumpirla. La vista privada de la escena solo muestra la imagen.

**Solo transmisión** tiene una casilla independiente. En **Grabar y transmitir** se usa el ajuste de grabación. Al usar REC durante un directo independiente, la imagen y la pista de intro van al clip. El silencio del micrófono afecta a la mezcla del formato correspondiente, incluso si ya sale en directo. No desconecta el dispositivo ni cambia el ajuste guardado. Las entradas adicionales y el micrófono de TikTok LIVE Studio tienen sus propios controles. La ventana sin bordes solo lleva imagen. La música se puede escuchar por el dispositivo de reproducción del equipo. Evita capturar dos veces el mismo audio.

Para exportar ambas vistas con Edge y FFmpeg ejecuta desde la raíz `node apps/broadcast/tests/render-news.mjs CARPETA_EXISTENTE RUTA_FFMPEG` en una carpeta de pruebas vacía.

### Diagnóstico de TikTok sin bordes

En **Diagnóstico → Medir 30 s** abre **Cadencia por tramo** para separar cortes de entrega y repeticiones de imagen. Consulta [Diagnóstico de congelaciones](REALIZACION.md#diagnóstico-de-congelaciones) para interpretar el informe y contrastarlo con las grabaciones.

**Ver registro** muestra la cadencia de entrada de las cámaras visibles, la composición y los repintados estimados de la ventana. Normalmente se registra una muestra cada diez segundos. Los intervalos de 67 ms o más, los descartes de cámara y las bajadas de cadencia adelantan la muestra. El repintado mide llamadas del navegador. Para conocer el rendimiento de captura o codificación de LIVE Studio se necesitan métricas de esa aplicación.

La salida vertical conserva la resolución seleccionada. Broadcast limita la frecuencia de las copias del editor, omite las vistas fuera de pantalla y recorta los píxeles de la fuente antes de escalar. Para abrir una escena vertical concreta desde la carpeta de Broadcast se puede ejecutar `node server.mjs --open --vertical-scene=PS5`. Si Edge bloquea la ventana secundaria, pulsa **TikTok sin bordes**.

Para verificar los cambios ejecuta desde la raíz `node --test apps/broadcast/tests/*.test.mjs` y `node apps/broadcast/tests/recording-browser.mjs`. La segunda prueba comprueba los tonos de micrófono e intro en ambos archivos con FFmpeg. Usa perfiles temporales. La prueba de Windows Graphics Capture necesita su propia ventana de prueba y no debe compartir el título con una ventana real ya abierta. Consulta [Realización](REALIZACION.md).

### Premios de la ruleta

En **Realización → Ruleta → Tiempo y premio por opción** puedes escribir un premio por objetivo. La plantilla CSV incluye la columna opcional **premio**. Conserva las columnas objetivo, descripción y minutero. Puedes omitir URL y premio o dejarlos vacíos. Si el premio contiene el separador, enciérralo entre comillas. Por ejemplo, con separador de coma, escribe «"10 mil dólares, un carro y un yate"» en una sola celda. El premio se muestra en la alerta fijada del ganador, incluso al contraerla, y en Acciones rápidas. Objetivo manual también permite asignar o quitar un premio.

### Modo sorpresa

Abre **Acciones rápidas → Modo sorpresa**. Escribe un reto por línea y pulsa **Lanzar ahora** o activa el temporizador. El público ve el distintivo y el reto. Solo tú ves cuándo se lanzará. El intervalo inicial es aleatorio entre 3 y 7 minutos y cada reto dura 90 segundos. Se evita repetir el último si hay alternativas. Durante un giro o una presentación la ruleta tiene prioridad. Si vence la espera se sortea un nuevo intervalo al terminar. **Reto extra** conserva la misión y su reloj. **Reemplazar** descarta la misión anterior. **Terminar reto** quita la sorpresa actual. Desactivar el automático evita futuros sorteos. La configuración se guarda por escena y el automático se activa por sesión.

### TikTok LIVE experimental

Fuera del directo, reinicia Broadcast, recarga la extensión local MasterRec 1.8.0 de `apps/broadcast/tab-extension` en Chrome o Edge y actualiza la pestaña silenciada de tu directo en `https://www.tiktok.com/@usuario/live`. En **Acciones rápidas → TikTok LIVE**, copia el código y pégalo en la extensión en esa pestaña antes de 90 segundos.

**Conectar automáticamente** está en las secciones de TikTok LIVE, Kick y Ahora suena. Tras la primera vinculación, si falta la pestaña, pulsa solo el botón del servicio que quieras usar. Se abre el LIVE del usuario guardado, el chat emergente del canal de Kick o la portada de YouTube Music. Broadcast espera a que responda la extensión. Arrancar Broadcast no abre estas páginas. Si ya están abiertas, la reconexión sigue funcionando sin pulsar el botón.

Con **Start Broadcast.cmd** se utiliza el navegador predeterminado de Windows. Si la extensión está en otro perfil, usa **Copiar enlace** y pégalo allí. Al abrir Broadcast desde una pestaña web, el botón usa ese navegador. No se inicia sesión, reproducción ni emisión desde el botón.

**Una vez por perfil.** TikTok conserva los vínculos de la extensión 1.7.0. Si aún no lo habías guardado, vincula una vez y espera a que aparezca **vínculo guardado**. Puedes cerrar el panel de la extensión. La próxima vez abre Broadcast y la página del mismo LIVE en el mismo perfil de Chrome o Edge, en cualquier orden. Si el navegador restaura la pestaña, basta con que se cargue. Broadcast espera al canal y recupera el lector sin pegar otro código. La voz sigue arrancando en **Manual**.

**Desconectar y olvidar** elimina la autorización en Broadcast. Cerrar la pestaña o el navegador conserva la vinculación. Al cambiar la pestaña vinculada a otro LIVE se corta el enlace. Para cambiar de cuenta, navegador o perfil, borrar los datos locales o sustituir la extensión, vuelve a vincular con un código nuevo. El vínculo es local, para un canal de TikTok por perfil. El proyecto no contiene la clave privada, el código ni el historial del lector.

Mantén abierta la página del LIVE al final del chat mientras lees mensajes. Si el monitor indica **Reconectando TikTok**, espera unos segundos. Si el navegador suspende la página o TikTok deja de actualizar las filas, vuelve a mostrar la pestaña o déjala en una ventana aparte. No se recuperan comentarios publicados mientras el lector estaba cerrado.

En **Sonidos y música → Texto a voz**, activa por separado **Anunciar nuevos seguidores** y **Dar la bienvenida al entrar**. Elige voz automática en **Voz del chat** para oír los avisos. En **Frases aprobadas** son genéricos. En **Todos los aptos** puedes activar **Incluir nombres filtrados**. Un nombre largo, numérico o incompatible con el filtro produce un aviso genérico. La voz comprueba también palabras fragmentadas con espacios, signos, letras mudas y algunos nombres de letras. Los mensajes bloqueados aparecen como **Filtrado** y tampoco se pueden leer con el botón del chat. El filtro puede equivocarse. Para limitar la voz automática a textos conocidos, usa **Frases aprobadas**. Cada sesión empieza en **Manual**, aunque recuerda tus preferencias de avisos. **Cortar voz y vaciar** detiene la lectura automática.

Los saludos se limitan a uno cada 20 s y los seguidores a uno cada 5 s. Se evita repetir el mismo aviso para un nombre durante dos minutos. Si se acumulan lecturas, los comentarios tienen prioridad sobre los avisos. Las entradas no cuentan como mensajes, votos ni nuevos seguidores. Solo se reconocen avisos compatibles que TikTok muestra en el chat.

El lector compara filas visibles en la página vinculada. Los comentarios alimentan el chat y las encuestas y los avisos compatibles de seguimiento activan las alertas. Añade esas fuentes si quieres mostrarlas. Desactiva TikTok en Social Stream Ninja para evitar duplicados. **Probar panel** solo muestra un ejemplo privado. No se solicitan credenciales, cookies ni control de LIVE Studio. Los eventos recientes se mantienen en memoria. La extensión no confirma la identidad del votante, usa el nombre visible. Una pestaña conectada no garantiza que la página muestre eventos compatibles. Pueden perderse filas rápidas, aparecer duplicados al reconstruir la página o cambiar los selectores. No hay conteo fiable de regalos, likes o audiencia.

### Avatar Control Center

Con **Buñuelo Celestial**, el simulador local comparte el contador con Avatar Studio. **Automático · likes** utiliza la forma más alta alcanzada. **Manual** permite fijar la base o cualquiera de las cinco transformaciones sin detener el contador. Pulsa **+1k** para simular 1000 likes. **Reiniciar** vuelve a cero y al modo automático. Edita las metas y efectos en **Goals & effects** y los accesorios de la forma activa en **Accessories** de Avatar Studio. El resultado se aplica a todas las salidas que comparten ese avatar.

Elige **Buñuelo Celestial** en **Personaje** o en **Episodios → Personaje de Avatar Studio**. Al dar paso al segmento, el personaje cambia en el estudio compartido. Con Celestial activo y el enlace directo actualizado, **Alas de ángel** y **Aureola** se sincronizan con Avatar Studio. El cambio se guarda allí y se aplica a todas las salidas que usan ese avatar. Una captura manual de ventana solo lleva imagen.

En **Fondo de Avatar Studio**, elige un fondo importado en la escena activa o vuelve al predeterminado. El selector actúa por el enlace directo, conserva el personaje y pausa el carrusel. Para mantener los mismos fondos entre personajes, activa **Mantener escena de Avatar Studio**. Las imágenes y videos se administran en Avatar Studio.

Activa **Mantener escena de Avatar Studio** y elige un **Personaje**. También funciona con los personajes de Episodios. El estudio mantiene su fondo, reproducción de video, rotación, widgets y encuadre, y guarda la selección en su perfil. Al desactivar la opción vuelve a la escena propia del personaje actual. El estado se comparte por el mismo canal de Avatar Capture y no crea otra captura.

Selecciona **Animación base** en Broadcast. Avatar Studio guarda la elección en su perfil. Al terminar una reacción breve o detener un bucle se recupera la base. Para volver al movimiento normal elige **Ninguna**. En **Sonidos y música**, cada efecto permite elegir una reacción al reproducir con botón o atajo. La escucha privada y detener un bucle no disparan la reacción. Si se pierde el enlace, el sonido sigue funcionando.

Para verificar desde la raíz con Node 24, Edge y Playwright, ejecuta `node --test apps/broadcast/tests/*.test.mjs` y luego `node apps/broadcast/tests/avatar-browser.mjs`, `node apps/broadcast/tests/episodes-browser.mjs`, `node apps/broadcast/tests/direction-browser.mjs` y `node apps/broadcast/tests/tab-focus-browser.mjs`. Usan perfiles temporales y datos sintéticos. No validan una emisión real, la carga de GPU durante el juego ni los atajos físicos de Windows.

Pulsa **Abrir Avatar Studio** en la barra de aplicaciones. Desde Broadcast, Avatar Studio arranca minimizado sin abrir las ventanas auxiliares de captura y controles. Si necesitas autorizar la cámara o el micrófono, restaura el estudio desde la barra de tareas. Déjalo abierto mientras usas el avatar.

Si tu escena todavía no tiene el avatar, elige **Fuentes → Añadir fuente → Avatar Capture**. Con una fuente guardada, Broadcast intenta reconectar automáticamente. Pulsa **Avatar** en los accesos rápidos para abrir **Avatar Control Center**. Pulsa el nombre de una reacción para reproducirla una vez o **∞** para repetirla. **Detener efecto** la cancela y **Centrar rostro** está disponible cuando se detecta tu cara.

El panel controla el avatar compartido y afecta a todas las salidas que lo muestran. Si elegiste una ventana manualmente, usa los controles de Avatar Studio o vuelve a añadir la fuente por enlace directo. Reinicia las dos aplicaciones tras actualizar si el video funciona pero el panel sigue esperando controles.

### Editar fuera del cuadro

El contorno claro delimita lo que sale al directo. La zona rayada permite ver, seleccionar y dimensionar las partes de una fuente que sobresalen. Arrastra el cuerpo para moverla y los tiradores para cambiar el tamaño. Mantén **Alt** al arrastrar un tirador para recortar ese borde. Si arrastras desde el cuerpo con **Alt**, se recorta el borde más cercano al punto inicial. Usa **Ctrl + rueda** para ampliar o alejar la vista, el botón central para desplazarla y **Centrar vista** para recuperar el encuadre de edición.

En **Fuentes**, selecciona la capa que quieres mover y arrástrala dentro de su contorno en la vista previa del mismo formato. Puedes moverla aunque otra la tape. Para seleccionar la capa superior, haz clic sin arrastrar. En **Acciones rápidas** encontrarás **Objetivo manual** justo debajo de los controles de la ruleta.

Al mover una fuente, verás las distancias desde el contenido visible a los bordes y su desplazamiento del centro. Las medidas usan píxeles de la salida activa de ese lienzo. La guía se ilumina al ajustar un borde o el centro. Sigue arrastrando para soltar el ajuste.

Al reabrir la app, Broadcast restaura las escenas, los archivos locales y las entradas físicas que Windows siga detectando y que ya tengan permiso en el navegador. **Avatar Capture** se conecta directamente cuando Avatar Studio está abierto con una versión compatible. Para una captura de pantalla, una ventana normal o la salida de B-roll, pulsa **Conectar fuente** y confirma el permiso de Chromium. La fila te avisa cuando una señal está pendiente. Para tu primera prueba, graba ambos formatos a 720p y revisa video y audio antes de emitir.

## Mezclador y soundboard

Encima de cada volumen, la onda muestra los últimos cinco segundos de señal. La barra más reciente aparece a la derecha. El verde indica señal, el ámbar indica picos a partir del 80 % y el rojo avisa al llegar al 98 %. En **Yo** y **Público** la forma refleja cada ajuste de volumen y silencio. La onda representa esa fuente antes de la mezcla final, no el nivel recibido por una aplicación externa. Solo se dibuja en el editor.

### Escuchar la PS5 en privado

En la barra derecha, entra en **Acciones → Audio · Yo y público**. Busca la capturadora o su entrada USB. Deja **Yo** activo y pulsa **Activo** en **Público** hasta que indique **Mudo**. Cada fila tiene su propio volumen y conserva el porcentaje aunque la silencies. También puedes cambiar estos ajustes en **Mezcla**. Se guardan por escena. Comprueba que la misma entrada no esté activa en otra fuente o como micrófono.

**Público** controla el audio de las grabaciones y transmisiones de Broadcast. Si TikTok LIVE Studio captura la ventana o la cámara, configura también allí sus entradas. Si captura los mismos altavoces donde oyes la PS5, el juego puede llegar al público por esa ruta. Usa audífonos y evita compartir esa salida del sistema.

### Compartir sonido del PC

En **Acciones → Audio · Yo y público → Escritorio**, pulsa **Conectar audio**. Marca compartir audio en el selector del navegador. Para aislar una aplicación web, elige solo su pestaña. Selecciona la pantalla completa con audio del sistema si quieres incluir el resto del PC, incluidas notificaciones y posiblemente tu monitor. Broadcast descarta la pista de video y no agrega ninguna imagen del escritorio.

La conexión empieza silenciada. Ajusta el volumen y pulsa **Mudo** para activar el envío a ambos formatos. **Desconectar** libera la captura. El volumen se recuerda entre sesiones. Debes volver a elegir la captura al abrir Broadcast. La escucha normal del PC se ajusta en Windows. Evita activar simultáneamente el mismo audio en una fuente de pantalla.

### Ahora suena

En **Fuentes → Añadir fuente → Ahora suena · YouTube Music**, elige el formato. En **Acciones → Ahora suena** introduce el título y el artista y pulsa **Mostrar**. Arrastra o redimensiona la tarjeta como cualquier fuente. **Quitar canción** limpia el rótulo. Solo se guarda su posición y visibilidad. No captura ni reproduce música.

**YouTube Music en tu navegador habitual.** Broadcast usa su propio perfil. Puedes vincular la pestaña en otro perfil de Chrome o Edge con la misma [extensión de Multimedia](tab-extension/).

1. En el navegador de YouTube Music abre `chrome://extensions` o `edge://extensions`. Recarga **MasterRec · Enfocar pestaña** y comprueba que sea la versión 1.8.0 o posterior. Si todavía no la tienes, activa el modo de desarrollador y carga la carpeta `apps/broadcast/tab-extension` sin empaquetar. Después del directo, recarga la pestaña de YouTube Music y Broadcast para activar los cambios.
2. En **Acciones → Ahora suena**, marca **Leer la pestaña de YouTube Music** y pulsa **Copiar código de Ahora suena**. Si se bloquea el portapapeles, copia el texto seleccionado. El código empieza por **MR-MUSIC-** y vence en 90 segundos.
3. En la pestaña de YouTube Music abre **MasterRec · Multimedia y música**, pega el código y pulsa **Vincular esta pestaña**. Cada dos segundos se consultan títulos y artistas de la canción actual y hasta diez siguientes. No cambia el foco, no comparte audio y no necesita una captura de pantalla. La tarjeta se oculta en pausa. Espera el aviso **vínculo guardado**. Al reiniciar Broadcast se reactiva la lectura. Abre YouTube Music en el mismo perfil. Se reconoce el sitio, sin comprobar la cuenta ni la lista de reproducción. Si tienes varias pestañas, la primera que se reconecte aporta los metadatos. Desmarca la lectura para olvidar el vínculo.

Puedes vincular en pausa. El lector se inicia al abrir la página y la extensión espera hasta diez segundos antes de indicar que no responde. Si ocurre, comprueba el acceso de la extensión a `music.youtube.com` y recarga esa pestaña. Si falla la conexión local, comprueba el acceso a `127.0.0.1`. Un código vencido o utilizado requiere copiar uno nuevo.

Busca en la misma pestaña. Si falta temporalmente el lector o el título, **Reconectando** conserva la última tarjeta durante unos seis segundos y después la oculta. Broadcast espera hasta un minuto antes de pedir otro código. Una pausa explícita oculta la tarjeta en la siguiente lectura. La extensión reintenta fallos locales breves mientras siga vigente el enlace del servidor. El cierre de la pestaña o del servidor requiere volver a vincular.

`node apps/broadcast/tests/tab-focus-browser.mjs` simula una búsqueda sin título durante más de ocho segundos, un segundo vídeo y un fallo de comunicación local. Usa perfiles temporales de Edge y no reproduce canciones reales.

Si ya usas [music-extension](music-extension/) en el mismo perfil que Broadcast, se conserva la lectura directa en el puerto 4790. No hace falta instalar ambas extensiones. Si cambia el reproductor o no se puede leer, usa el modo manual.

Verificación desde la raíz con `node apps/broadcast/tests/quick-audio-browser.mjs`, `node apps/broadcast/tests/voice-browser.mjs` y `node apps/broadcast/tests/tab-focus-browser.mjs`. Se usan perfiles temporales, dispositivos y metadatos simulados. Estas pruebas no verifican la capturadora física, la separación de audio del sistema en cada versión del navegador ni la página real de YouTube Music.

- El **Mezclador** separa micrófono, capturadora, entradas físicas y archivos. El micrófono principal se activa al abrir Broadcast si el navegador tiene permiso, y puedes desactivarlo desde la barra superior. Los archivos de audio y video nuevos, la capturadora y las entradas físicas se oyen por defecto en el computador cuando están en la mezcla. El icono de altavoz controla la escucha local. El retorno del micrófono principal y de las capturas de pantalla o ventana empieza desactivado.
- Si dos capas usan la misma entrada física, Broadcast la mezcla una sola vez por formato y una sola vez en la salida de audio local. El selector de pantalla solicita audio de la ventana o pestaña elegida para evitar recapturar la mezcla completa del equipo.
- En **Soundboard**, añade un audio y ajusta volumen y bucle. **Reproducir** incorpora el sonido a la mezcla y al computador. **Escuchar en privado** solo lo envía a la salida de audio local. El icono de altavoz del soundboard controla la escucha de los efectos que se disparan al aire.
- En **+ Añadir sonido** o **Cambiar sonido**, elige uno de los últimos 32 efectos asignados, otro audio de la biblioteca o un archivo local. Cambiar conserva el atajo, el volumen, el bucle, el nombre personalizado y las referencias de las secuencias. El efecto anterior se detiene al confirmar el cambio y el nuevo espera a que lo dispares. Quitar un botón conserva el archivo.
- Pulsa **Buscar en mi PC** para abrir el selector de Windows. Puedes explorar tus carpetas o pegar una ruta como `D:\Sonidos\Aplausos.wav` en **Nombre** y pulsar **Abrir**. Broadcast guarda una copia local del archivo elegido. Para reutilizarla, escribe parte del nombre en **Buscar en mi biblioteca** y pulsa el resultado. La búsqueda ignora mayúsculas y tildes.
- Usa **Asignar atajo** para disparar sonidos desde otra ventana. Broadcast activa los atajos al asignarlos, los recupera al volver a abrir y permite pausarlos. Un atajo en bucle alterna entre iniciar y detener. Si Windows rechaza una combinación, el panel identifica el atajo afectado. **Detener sonidos** detiene los efectos y bucles del soundboard.
- Si Windows tarda en iniciar el registro de atajos, Broadcast espera hasta 12 segundos y reintenta hasta tres veces ante fallos temporales. Si el aviso persiste, pulsa **Activar atajos globales**. Si aparece una combinación ocupada, cambia solo esa combinación. Para comprobar la escucha local sin enviar el efecto al programa, usa **Escuchar en privado**. Un atajo sí envía el sonido al programa aunque el altavoz esté desactivado.
- Escenas, archivos importados y ajustes se guardan en el perfil local de Broadcast. Vuelve a conectar las fuentes físicas o ventanas desde la lista si el navegador necesita permiso al abrir otra sesión.

En **Acciones → Ahora suena → Movimiento de las barras** elige la captura con audio de la pestaña musical para que las cinco barras respondan a distintas frecuencias. El medidor lee la señal antes del volumen, incluso con la fuente en silencio para el público. Elegirlo no activa el envío de audio. Con **Escritorio** se incluyen todos los sonidos capturados. Sin captura, la animación varía según el título y el artista, sin sincronización con el ritmo. La selección es temporal y se comparte entre formatos.

Prueba desde la raíz con `node --test apps/broadcast/tests/song-bars.test.mjs`. Usa niveles simulados y no comprueba dispositivos físicos ni YouTube Music real.

## Peticiones musicales

Para evitar teclear la cola, recarga **MasterRec · Enfocar pestaña 1.8.0** y la pestaña de YouTube Music. Vincula **Ahora suena**, abre la cola del reproductor y comprueba el rótulo **Sigue**. Si utilizas la extensión del mismo perfil, recarga **Ahora suena 1.1.0**. Se leen títulos y artistas de hasta diez filas posteriores a la canción seleccionada. La selección debe coincidir con el título actual. En pausa o sin una selección identificable se ocultan las próximas canciones.

Añade **Peticiones musicales** y activa **Mostrar la cola de YouTube Music en pantalla**. La primera canción queda fija y las otras dos filas avanzan cada seis segundos. Al desmarcar se recuperan tus peticiones manuales. La cola vinculada no se guarda ni controla la reproducción.

En **Fuentes → Añadir fuente → Peticiones musicales** selecciona el formato o ambos. En **Acciones → Peticiones musicales** escribe la canción y, si quieres, el artista y el nombre público del seguidor. Pulsa Enter o **Añadir a la cola**. El editor muestra hasta tres filas con desplazamiento. En pantalla queda fija la primera canción y las demás suben cada seis segundos si hay más de tres. Se oculta al vaciarse.

Usa las flechas para ordenar. **Suena** fija un pedido arriba y **Terminada** lo retira. **Quitar** elimina un pendiente. Puedes deshacer el último cambio. Las marcas son manuales e independientes de YouTube Music y de **Ahora suena**. Las peticiones no inician audio.

**Peticiones desde TikTok y Kick.** Con el chat conectado, escribe `-musica:cancion:"Nombre de la canción"`. Broadcast añade el título y el nombre público al final de la cola. Admite tildes y comillas tipográficas. Rechaza títulos vacíos, de más de 120 caracteres o sin comillas. No lee el comando automáticamente por voz. Para pausar la recepción, desmarca **Aceptar peticiones de TikTok y Kick** en **Acciones → Peticiones musicales**. La opción está activa por defecto y se guarda con el proyecto. Puedes gestionar la cola sin añadir la fuente a la escena. Si muestras la lista de YouTube Music, las peticiones se guardan aparte y puedes verlas al desmarcar esa vista. Los títulos y nombres pueden aparecer en pantalla en cuanto llegan si muestras la fuente de peticiones.

La cola se guarda localmente con el proyecto y se comparte entre escenas que incluyan la fuente, incluso si un formato conserva una escena al aire. Cada salida mantiene su posición y visibilidad. Al reabrir, la primera canción sigue en la lista sin marcarse como activa.

Verifica desde la raíz con `node --test apps/broadcast/tests/song-requests.test.mjs` y `node apps/broadcast/tests/workspace-browser.mjs`. Las pruebas usan datos ficticios y no comprueban el aspecto en una transmisión real.

## Deshacer y rehacer

En el editor, usa **Ctrl+Z** para deshacer y **Ctrl+Y** o **Ctrl+Shift+Z** para rehacer. También hay botones junto a los controles de escena. Se guardan hasta 40 ajustes por escena durante la sesión, como mover, redimensionar, recortar, reordenar, cambiar la visibilidad o aplicar un efecto. Los campos de texto conservan sus atajos habituales mientras escribes.

## Efectos de media

Selecciona una fuente de imagen o video, incluida **Avatar Capture**, y elige primero **Horizontal** o **Vertical** en **Composición de fuentes**. En **Efectos del formato**, activa **Máscara circular** y ajusta **Difuminado del borde**. Con 0 %, el borde es nítido. La máscara toma el centro de la parte visible de la fuente.

Usa **Importar PNG** para añadir un marco encima de la fuente o elígelo de la biblioteca. El marco acompaña a la fuente al moverla y redimensionarla. Con la máscara circular, el marco se ajusta al cuadrado que contiene el círculo. Elige **Sin marco** para retirarlo. Los efectos se guardan por fuente, escena y formato.

## Texto en pantalla

Añade **Texto** y escribe hasta 280 caracteres. Enter separa líneas. El tamaño se ajusta al cuadro sin comprimir las letras. Para agrandar un título largo, dale más altura o acorta el mensaje. El texto se comparte entre formatos. Selecciona cada formato para elegir alineación y estilo por separado. **Solo contorno y texto** deja ver el juego detrás de las letras.

## Cinta de noticias

En **Fuentes → Añadir fuente**, busca un tipo, archivo o fuente de otra escena por nombre. Para **Cinta de noticias**, elige uno o ambos formatos. Escribe hasta 2.000 caracteres, con un mensaje por línea. El texto se publica tras 400 ms sin escribir o al pulsar **Publicar ahora**. Si dejas el campo vacío, la cinta queda en blanco. También puedes ocultarla con el ojo sin borrar los mensajes. En [Episodios](EPISODIOS.md) puedes preparar mensajes y estilos por segmento.

La cinta separa los mensajes con puntos y los repite de forma continua. Cambia entre horizontal y vertical en **Composición de fuentes** para elegir dirección, velocidad y estilo, o para pausar y reanudar cada formato. Arrastra la cinta para moverla y ajusta su altura para cambiar el tamaño de letra. El texto publicado se comparte entre los dos formatos de la escena. Los borradores se descartan al cerrar.

## Sonido de PS5 y chat de Kick

En **Audio · Yo y público**, la fila **Yo** controla los audífonos. **Público** envía la entrada a las mezclas donde participa la fuente. Si está en Mudo o al 0 %, **Conectar sonido al público** conserva la escucha local y reactiva el envío. Si el nivel público estaba al 0 %, toma el nivel local o el 70 % si ambos estaban a cero. Comprueba el medidor y que la capturadora esté incluida en el formato que emites. Si también falta audio en tus audífonos, usa **Recuperar audio** en la fuente para volver a abrir su entrada configurada.

### Vincular Kick directamente

1. En Chrome o Edge abre la página de extensiones. Recarga la extensión local de la carpeta `apps/broadcast/tab-extension` o usa **Cargar descomprimida** si es la primera vez. Usa la versión 1.8.0 y recarga la pestaña del chat.
2. Abre el chat emergente de tu canal en `https://kick.com/popout/canal/chat` y espera a que cargue. En **Stream Tools → Encuesta por chat → Vincular Kick** o **Sonidos y música → Texto a voz → Kick** pulsa **Copiar nuevo código**. Pégalo en la extensión en la pestaña de Kick antes de 90 s. Cuando veas **vínculo guardado**, puedes cerrar el navegador o Broadcast y volver a abrirlos en cualquier orden. Carga el chat emergente del mismo canal en ese perfil. Cambiar de canal en la pestaña vinculada o pulsar **Desconectar y olvidar** requiere otro código.
3. Mantén la pestaña abierta al final del chat. Comprueba que un comentario nuevo aparezca en **Kick · Chat y encuestas** y en **Texto a voz**. Activa la lectura automática solo si quieres que los mensajes aptos suenen al aire. Evita duplicar Kick en Social Stream Ninja.
4. Abre una encuesta con dos a seis opciones. Cada usuario puede votar una vez por plataforma escribiendo el número o `!voto 2`. Los votos se reciben con la voz desactivada y sin mostrar el widget de chat. Añade el widget de encuesta para mostrar los resultados en pantalla.

La extensión lee nombres y texto visibles y los entrega a Broadcast local. El identificador del votante directo es el nombre visible. No verifica cuentas ni publica en Kick. Cambios de página, desplazamiento por el historial y ráfagas pueden causar omisiones o repeticiones. El enlace de TikTok funciona aparte. Para usar Social Stream Ninja como alternativa, deja la aplicación abierta, activa **Send chat messages to API server** y vincula el ID del Dock. La conexión al servidor por sí sola no confirma que llegue Kick.

## Texto a voz

El widget **Chat combinado** solo hace falta si quieres mostrar mensajes en pantalla. Puedes usar la voz sin añadirlo. En **Sonidos y música → Texto a voz → Voz**, elige **Clásica** o **Clara** (voces robóticas de eSpeak NG en español latino) o **Ald** (español de México). Prueba **Escuchar en privado** con «Sí», «Hi» y «Host prueba». La selección queda en el perfil. La voz Clásica se selecciona inicialmente si está disponible. Las palabras cortas aisladas se articulan más despacio. Un diccionario adapta términos del chat como «hi», «host», «stream» y «raid» al habla en español sin cambiar el texto en pantalla. Otros anglicismos pueden requerir escribir su pronunciación.

Para TikTok usa **Acciones → TikTok LIVE** y vincula la pestaña del directo con el código de la extensión. No hace falta Social Stream Ninja para esa ruta. **Sonidos y música → Texto a voz → TikTok LIVE · extensión MasterRec** lleva al mismo panel. **Probar panel** es una demostración visual y no genera voz.

El panel de voz conserva los últimos 30 mensajes del chat aunque esté cerrado. Indica cuáles requieren revisión manual y cuáles están filtrados. Puedes tener YouTube Music y TikTok vinculados a la vez. Recarga ambas pestañas tras actualizar la extensión y vuelve a vincularlas.

**Leer al aire solo frases aprobadas** comienza desactivado y solo procesa mensajes nuevos. La lista exacta se muestra bajo la casilla. Si llega una coincidencia se pronuncia la frase predefinida sin nombre. Se admite una cada ocho segundos como máximo y se omiten las que llegan con la voz ocupada. El filtro de lectura manual bloquea algunos insultos, enlaces y datos de contacto, pero puede equivocarse. Revisa siempre el texto antes de pulsar **Leer al aire**. El filtro de voz no oculta texto en el widget. **Detener y vaciar** también desactiva la lectura automática. Si usas la ventana sin bordes, LIVE Studio necesita su propia entrada de audio. Evita capturar una misma señal dos veces.

Abre **Sonidos y música → Texto a voz**. Puedes escribir una frase o pulsar **Leer al aire** junto a un mensaje del chat combinado. Cada mensaje conserva la voz y velocidad elegidas al añadirlo a la cola. La pausa se cuenta desde que termina una lectura. La velocidad, la pausa, el volumen y la escucha local se guardan en el perfil. **Escuchar en privado** reproduce el texto solo en el computador y **Detener y vaciar** corta la voz y limpia la cola.

La voz Ald (español de México) se sintetiza en tu PC con [Piper](https://github.com/OHF-Voice/piper1-gpl) y se mezcla en las salidas horizontal y vertical. Para instalarla en otra copia de MasterRec, usa PowerShell con Python 3.10 de 64 bits y ejecuta `powershell -ExecutionPolicy Bypass -File "apps/broadcast/Install TTS.ps1"` desde la raíz del repositorio. La descarga inicial queda en `apps/broadcast/.tts`. Se puede consultar la atribución y la procedencia de la voz en la [ficha del modelo Ald](https://huggingface.co/rhasspy/piper-voices/blob/4a409e3/es/es_MX/ald/medium/MODEL_CARD).

## Alertas de seguidores

Añade **Alertas de seguidores** como fuente. Elige **Ambos formatos** si quieres usarla en las dos salidas y cambia la posición desde **Composición de fuentes** en cada formato. En las propiedades de la fuente, elige Kick o TikTok y pulsa **Probar alerta** con las salidas detenidas.

Las alertas reales usan la conexión de **Chat combinado** de Social Stream Ninja. Para Kick, activa su captura WebSocket autenticada. Para TikTok, activa una fuente de LIVE que capture los seguimientos. La tarjeta muestra el nombre y el logo de la plataforma, y usa las iniciales si el evento no trae una foto que se pueda cargar. [Eventos de Social Stream Ninja](https://socialstream.ninja/docs/event-reference.html)

## Stream Tools

En **Acciones → Ruleta tras el giro** elige un tiempo de ocultado automático o **No ocultar**. La elección se guarda por escena y se sincroniza con **Realización → Ruleta**. La ruleta se queda a la vista después del giro hasta que pulses **Ocultar** o, en una presentación, continúes la secuencia. Durante el giro se oculta el objetivo anterior solo en los formatos en los que gira la ruleta. Al detenerse aparece el ganador si está activado **Fijar el desafío ganador en pantalla**.

En la vista previa, pasa el cursor sobre el objetivo manual o la alerta del ganador. Arrastra una esquina marcada para cambiar el tamaño o el centro para moverla. Para agrandarla sin expandir la descripción, hazlo cuando esté minimizada. Cada escena guarda el tamaño y la posición por estado y formato. También puedes ajustarlos en **Realización → Ruleta → Posición y tamaño de la alerta ganadora**.

En **Fuentes**, arrastra el nombre de una fuente y suéltala donde indique la línea de color. Las primeras filas quedan delante. Solo cambia el orden del formato que estás editando. Puedes deshacer con **Ctrl+Z**.

En **Acciones rápidas**, puedes expandir o contraer un objetivo manual aunque solo tenga título. La tarjeta muestra el formato y el texto. Los controles H/V cambian la visibilidad de cada widget de la escena actual y el ojo actúa en ambos formatos incluidos. Una encuesta configurada se puede abrir, cerrar y retirar junto a las vistas.

Para cambiar un reto con el chat, pulsa **Objetivo manual** junto a las vistas o en **Realización → Ruleta**. Puedes mostrarlo aun sin una fuente de ruleta. Elige un título, una descripción opcional, el tiempo y los formatos. Pulsa **Mostrar objetivo** o **Reemplazar objetivo**. La alerta comparte la posición y los controles del ganador de la ruleta. [Cómo usar los objetivos manuales](REALIZACION.md#objetivos-manuales).

Abre **Stream Tools** junto a los controles de escena. Añade **Encuesta por chat** o **Ruleta** como fuente y elige horizontal, vertical o ambos formatos. Puedes mover y redimensionar cada fuente por separado. Ambos formatos de una escena muestran el mismo resultado. Solo la encuesta de la escena seleccionada recibe votos. Al volver a una escena durante la misma sesión, recuperas su votación y el resultado de su ruleta. Stream Tools funciona con Avatar Studio cerrado.

En **Fuentes**, **H** cambia la visibilidad horizontal, **V** la vertical y el ojo cambia ambas a la vez. La visibilidad se guarda por escena y el control solo afecta los formatos donde la fuente está incluida.

- **Encuesta por chat** acepta de dos a seis opciones. Conecta el chat combinado, abre la votación y pide que escriban el número de la opción o `!voto 1`. Cuenta el primer voto de cada cuenta por plataforma. Cierra la votación para mostrar el resultado o usa **Quitar de pantalla** para limpiar la fuente.
- En **Realización → Ruleta**, pega dos o más opciones, una por línea, sin un máximo fijo. Elige **Girar ahora** o **Presentar primero**. Los formatos que muestran la ruleta comparten el ganador. Se oculta cinco segundos después del resultado salvo que cambies el tiempo o elijas **Mantener visible**.

Broadcast guarda la pregunta, las opciones y la posición de las fuentes por escena. Al reabrir, puedes iniciar una votación nueva o volver a girar con la lista guardada. **Duplicar** copia los ajustes y permite editarlos por separado.

## Transmitir a varios destinos

### Grabar y emitir con una subida irregular

Mantén **Grabar y transmitir** si necesitas conservar el archivo. El aviso **Recuperando el ritmo del directo** indica que se ha acumulado video local para el codificador. Broadcast sigue escribiendo la grabación mientras entrega esos datos en orden. Si aparece **Fallaron** con el nombre del canal, revisa **Ver registro**. El registro distingue una cola local bloqueada de una congestión del destino. Espera la confirmación **Guardado** antes de cerrar Broadcast.

En el formato que vayas a emitir, elige **Grabar y transmitir** y selecciona **Calidad → 1080p** para el archivo. Para emitir con menos ancho de banda pulsa **Subida limitada · 720p30 a 3 Mb/s** antes de arrancar. Este botón cambia solo la resolución y el bitrate del directo de ese formato. Conserva los 30 fps y la calidad de la grabación. Para volver, selecciona **Usar la calidad seleccionada** y **Automático**. Si prefieres emitir a 1080p puedes ajustar solo el bitrate.

Debajo de las vistas verás la subida estimada al iniciar todos los destinos seleccionados. Incluye audio y las salidas que ya están en marcha. El margen sugerido del 25 % deja espacio para fluctuaciones y sobrecarga de red. Es una referencia, no una medición de tu conexión. Un destino a 3.000 kb/s de video y 128 kb/s de audio requiere reservar unos 4,2 Mb/s con ese margen. Si usas TikTok LIVE Studio en paralelo, suma su consumo aparte.

En **Grabar y transmitir**, **Archivo** y **Codificador del directo** miden procesos distintos. El valor del directo descuenta duplicados de FFmpeg antes de la entrega a la plataforma. El receptor puede perder cuadros aunque el codificador indique 30 fps. Si la conexión se corta, revisa los avisos de congestión y reconexión. Broadcast intenta recuperar el envío y mantiene la grabación independiente. El bitrate se elige antes de iniciar y no cambia por sí solo durante el directo. Una interrupción prolongada puede agotar los reintentos.

### Codificación y destinos

Activa Kick y YouTube en el mismo formato cuando quieras publicar la misma composición. Broadcast usa una sola codificación de salida para todos los destinos de ese formato. Para dos o más destinos, intenta capturar H.264 y AAC en el navegador. Si el navegador no admite ese formato, usa WebM.

En **Transmitir** y **Grabar y transmitir**, el directo usa la resolución de **Calidad** por defecto. **Bitrate del directo** permite ajustar la subida sin cambiar esa resolución. Kick a 1080p30 usa 5.000 kb/s de video por destino en automático. Si también grabas, Broadcast escribe el archivo en un proceso separado. Si el proceso de transmisión deja de aceptar video, Broadcast lo detiene y sigue guardando el archivo.

Cada destino tiene su propia cola. Si una conexión se atrasa y llena su cola, esa salida descarta paquetes hasta el siguiente fotograma clave para que las otras puedan seguir. El estado muestra los fps sin duplicar y la subida estimada para todos los destinos de ese formato. En automático, dos destinos a 1080p30 con Kick usan unos 10,3 Mb/s antes de sumar la sobrecarga de red.

## Logo y usuario de redes sociales

En **Fuentes** elige el formato y añade **Redes sociales**. Selecciona Kick u otra red, escribe tu usuario sin enlace y pulsa **Mostrar en la escena**. El logo aparece encima de `@tuusuario`. El borrador se ve solo en el editor. El usuario y la red son comunes a los dos formatos. Puedes ajustar posición, tamaño y visibilidad en cada uno.

## Ventana vertical para TikTok LIVE Studio

1. En Windows, con Edge o Chrome, cierra la ventana vertical anterior. Elige **Calidad → 1080p** y pulsa **TikTok sin bordes**. Espera a que aparezca **Captura MasterRec - TikTok 9x16** debajo de la vista vertical.
2. En LIVE Studio añade una captura de ventana y selecciona **MasterRec - TikTok 9x16**. Usa un lienzo vertical de 1080 × 1920. Si reutilizas una fuente recortada, restablece sus recortes y ajústala al lienzo una vez. Si se ofrece el selector de método, prueba Windows Graphics Capture. Comprueba los cuatro bordes y el movimiento antes del directo.
3. Puedes poner otra ventana delante. Evita minimizar la salida. En pantallas horizontales la parte inferior puede quedar fuera del monitor. La ventana conserva sus píxeles completos para la captura. Haz doble clic en el video para cambiar de lado. Pulsa **Esc** con la ventana activa o **Cerrar ventana** en Broadcast para salir. Si cambias la calidad vuelve a abrirla.

**Ventana vertical** conserva la opción redimensionable del navegador. En ese modo el doble clic alterna la pantalla completa. En una pantalla horizontal de 1920 × 1080 solo caben unos 608 × 1080 píxeles verticales y pueden aparecer barras.

Cada dos segundos verás la composición, los repintados estimados del navegador y el intervalo máximo entre composiciones. Estos valores pueden incluir una entrada congelada. La captura de LIVE Studio y lo que recibe el público requieren una comprobación aparte.

Broadcast compone primero la vertical cuando usas la ventana o la cámara. Si coinciden varias salidas verticales, dibuja la composición de mayor resolución una vez y la reutiliza para las demás. Si se retrasa un cuadro, el reloj puede continuar sin esperar otro periodo completo ni acumular cuadros pendientes.

## Cámara virtual vertical para TikTok LIVE Studio

Usa **Comprobar OBS** bajo la vista vertical para saber si Windows ofrece **OBS Virtual Camera** mediante DirectShow. La comprobación no abre la cámara ni cambia la salida. Si Windows la detecta pero LIVE Studio no la ofrece, antes de iniciar el directo activa la cámara en Broadcast, espera a que aparezca activa y abre de nuevo el selector de cámaras en LIVE Studio. Si ya estás en directo, conserva **Ventana vertical**. Broadcast no puede confirmar desde Windows qué dispositivos acepta TikTok.

Como alternativa, pulsa **Ventana vertical** debajo del preview. En TikTok LIVE Studio añade una captura de ventana y elige **MasterRec · Ventana vertical**. La ventana muestra la composición limpia en 9:16 y se puede redimensionar. Mantén Broadcast abierto y utiliza una fuente de audio en TikTok LIVE Studio.

1. Asegúrate de que Windows tenga instalada **OBS Virtual Camera** con OBS Studio. Si OBS tiene la cámara activada, detenla allí primero.
2. En MasterRec, pulsa el icono de cámara bajo **Salida** y **Calidad** en la vista **Vertical**. Espera a que aparezca **OBS Virtual Camera activa**. La cámara entrega 720 × 1280 a 30 fps. Pulsa el mismo icono para apagarla.
3. En TikTok LIVE Studio, elige **Add source → Camera → OBS Virtual Camera**. Si la fuente ya estaba abierta cuando iniciaste la cámara, vuelve a seleccionarla para que detecte la resolución vertical.
4. Añade el micrófono y las demás entradas de audio que necesites en LIVE Studio. La cámara virtual transporta video. Inicia la emisión a TikTok desde LIVE Studio.

La cámara usa H.264 si el navegador lo admite y WebM como alternativa. **Ver registro** incluye la mayor pausa del compositor de cada salida al detenerla.

La cámara usa una cola corta para espaciar los cuadros cuando llegan en ráfagas. El indicador **fps sin repetir** y el registro distinguen los cuadros publicados de las repeticiones que hace el puente.

Durante el uso de la cámara, Broadcast da prioridad a la composición vertical y actualiza con menor frecuencia las vistas de edición. La salida de cámara usa SDR Rec. 709 con rango de video limitado.

La cámara puede funcionar junto a las salidas de grabación o transmisión de ambos formatos. Los botones de inicio y detención de esas salidas controlan sus grabaciones y transmisiones.

Al grabar sin transmitir, Broadcast guarda el H.264 y AAC del navegador directamente en MKV cuando ese formato está disponible. Esto evita recodificar las grabaciones mientras la cámara está activa. Una salida que deja de producir video se cierra por separado.

## Música de fondo

En **Música de fondo**, cada escena guarda su lista, volumen, repetición y orden aleatorio. Puedes añadir varias pistas y marcar cuáles quieres incluir. El modo aleatorio recorre las pistas activas antes de repetir y **Repetir lista** permite continuar cuando termina el recorrido. Si la música está sonando al cambiar de escena, Broadcast inicia la lista de la nueva escena si tiene pistas activas. Una escena sin pistas activas queda sin música. Cuando un formato mantiene una escena anterior al aire, conserva el audio de esa escena. La escucha local sigue la escena seleccionada. TikTok LIVE Studio necesita su propia entrada de audio si ahí también quieres oírla.

## Chat combinado

**Chat compacto** limita cada formato a tres mensajes. Los paneles de chat, voz y cola musical tienen desplazamiento interno. Se descartan repeticiones por identificador y, cuando falta el identificador, por plataforma, nombre y texto durante doce segundos. Dos comentarios idénticos de la misma persona en ese intervalo pueden aparecer como uno. Usa una sola conexión de TikTok si también tienes Social Stream Ninja.

1. Abre tus chats en Social Stream Ninja. En **Global settings and tools → Mechanics - Connections & Integrations**, activa **Enable Dock to use and publish via API server** y **Send chat messages to API server**. Usa el servidor alojado y copia el enlace del Dock.
2. En Broadcast, elige **+ Añadir fuente → Chat combinado**, selecciona uno o ambos formatos y pega el enlace del Dock o su ID de sesión. **Guardar y conectar** guarda el ID cifrado en Windows. Puedes reutilizar el chat en otras escenas.
3. Puedes moverlo, redimensionarlo y cambiar su orden o visibilidad como las demás capas. Cada fila muestra el logo de la plataforma al final. **Vista de prueba** muestra ejemplos en el editor. Los mensajes recibidos aparecen en el video y caducan tras 45 segundos.

Si Twitch recibe una salida, el chat de ese formato muestra mensajes de Twitch. Los destinos y la grabación que compartan esa salida ven la misma composición. Puedes mostrar el chat combinado en otro formato que no se envíe a Twitch.

## Kick y registro de salidas

Pega la URL del servidor y la clave de Kick en campos separados. Broadcast añade `/app` si el servidor de Kick viene sin ruta y usa el puerto 443 para RTMPS cuando el enlace no trae puerto. Kick recibe H.264 CBR con fotogramas clave cada dos segundos. Broadcast prefiere capturar en H.264/AAC. Si la GPU supera la comprobación local, FFmpeg entrega los fotogramas de NVDEC a NVENC. Al reducir la resolución del directo se comprueba también el escalado bicúbico por CUDA. Si la comprobación falla, la decodificación y el escalado se hacen por CPU.

Abre **Ver registro** para ver errores de validación o conexión, el codificador y los conteos de fotogramas por salida. Broadcast escribe en `logs/broadcast.log` y rota a `logs/broadcast.previous.log`. El registro guarda categorías de diagnóstico y omite claves, direcciones y mensajes sin filtrar de FFmpeg. Puedes cambiar la carpeta con `MASTERREC_LOGS`.

Con la capturadora **USB2 Video**, Broadcast intenta negociar primero una entrada nativa de 1920 × 1080 a 30 fps sin reescalado del navegador. La lista de **Fuentes** muestra qué resolución y frecuencia aceptó el dispositivo. Compara esos datos con la calidad de salida y los conteos de duplicados del registro cuando una grabación pierda fluidez.

Durante una grabación o emisión, **Entrada USB/cámara** indica cuántos cuadros por segundo entrega la pista visible al navegador. Aparece tras dos lecturas si el navegador ofrece estadísticas. Puede contar imágenes repetidas. Si baja de forma sostenida con movimiento continuo, revisa la entrada HDMI, el puerto USB y la capturadora. Si se mantiene en 30 y baja **Codificador del directo**, revisa las pausas de composición y la carga del equipo. Si ambos siguen en 30, comprueba también el estado de la conexión y la recepción en la plataforma.

Al **Transmitir** a 1080p sin grabación simultánea en esa salida, Broadcast reserva 650 ms para iniciar CUDA si la comprobación local de H.264 y NVDEC lo permite. Ambas salidas se preparan en paralelo. Puedes cancelar durante el inicio. En **Ver registro**, compara el conteo al superar tres segundos con los totales al detener cada salida. La diferencia indica cuántos duplicados y descartes se sumaron después de la primera muestra.

El indicador de fps del directo descuenta las repeticiones que informa FFmpeg y mide el tiempo transcurrido con un reloj independiente del audio. Se actualiza en intervalos de unos tres segundos. Una ráfaga de recuperación no puede elevar la lectura por encima de la cadencia de video sin repetir. El promedio final del registro describe el video codificado. Para localizar una pausa breve revisa también el contador de duplicados, los avisos de congestión y el intervalo máximo del compositor.

En la ruta acelerada de **Transmitir** a 1080p, FFmpeg espacia los cuadros según las marcas de tiempo del video antes de codificar. Esto puede aumentar la espera hasta ver el primer cuadro. **Grabar y transmitir** conserva una cola independiente que permite recuperar el retraso sin frenar la escritura del archivo.

## Dependencias

Node.js 20 o posterior y FFmpeg con `libx264`. Broadcast reutiliza el FFmpeg instalado con Potaje Clipper si está disponible. En otro equipo, pon `ffmpeg` en `PATH` o define `MASTERREC_FFMPEG` con la ruta del ejecutable. Puedes cambiar el puerto con `MASTERREC_BROADCAST_PORT` y la carpeta de grabaciones con `MASTERREC_RECORDINGS`.

## Código abierto consultado

- [OBS Studio y libobs](https://github.com/obsproject/obs-studio) es una base abierta para una aplicación con captura nativa y complementos de OBS.
- [Node OBS de Streamlabs](https://github.com/streamlabs/obs-studio-node) muestra cómo otro proyecto integra libobs con Node y una interfaz distinta.
- [FFmpeg](https://ffmpeg.org/ffmpeg-formats.html) proporciona la codificación y las salidas de esta app. El compositor de Broadcast usa las APIs de captura de Chromium y ejecuta FFmpeg como un programa separado.
