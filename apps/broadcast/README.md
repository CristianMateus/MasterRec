# MasterRec Broadcast

## Potaje Plaza

En el editor de zona, **Probar zona** muestra a Luna y Teo en una capa privada. Comprueba el recorrido en cada formato antes de guardar. **Seguir sofá y TV** utiliza las posiciones visibles comunicadas por Avatar Studio y conserva los puntos manuales para cuando desmarques la opción. **Saludar a gatos y Cheems** añade destinos si están visibles. Un elemento recortado o ausente deja de ser destino.

Los gestos y las burbujas son opcionales y arrancan apagados. Un Me gusta atribuible activa el pulgar y tres eventos distintos de compartir del mismo visitante activan una pancarta. Los totales de sala siguen separados. La última burbuja admitida por el filtro sustituye a la anterior durante cinco segundos. **Retirar burbuja** la oculta inmediatamente. El filtrado automático puede dejar pasar comentarios inapropiados. Mantén esta opción apagada si necesitas moderación previa.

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

En Windows, los lanzadores separan los grupos de la barra de tareas mediante los AppUserModelID `MasterRec.Windows.Broadcast` y `MasterRec.Windows.AvatarStudio`. Cada grupo incluye las ventanas auxiliares de su perfil dedicado. El navegador conserva los iconos que recibe de cada aplicación. La agrupación puede tardar unos segundos.

Para volver a la agrupación del navegador, cierra ambas aplicaciones y vuelve a abrirlas con `MASTERREC_WINDOW_GROUPS=0` y `MASTERREC_WINDOW_ICONS` sin definir. El antiguo auxiliar de iconos sigue reservado a `MASTERREC_WINDOW_ICONS=1` por el antecedente intermitente de la búsqueda y el reproductor, cuya causa sigue sin confirmarse. No se reinicia el Explorador ni se cambian servicios.

Prueba desde la raíz con `powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/windows/Test-WindowGroups.ps1`. En Edge con perfiles temporales se comprobaron ambos órdenes, cierre, reapertura, lectura de los identificadores de ventanas principales y auxiliares y reutilización maximizada del estudio minimizado. La prueba usa páginas sintéticas. Quedan pendientes la apariencia de los iconos y la comprobación interactiva de búsqueda y reproducción. El reproductor ya figuraba sin respuesta antes de la prueba.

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

Abre **TikTok** en la barra de Broadcast. Escribe tu @usuario o pega el enlace del LIVE y pulsa **Guardar usuario**. Puedes guardar varios y elegir el habitual en la lista. Broadcast recuerda el último elegido en ese navegador. **Olvidar** quita el seleccionado. Para probar otro canal una vez, escríbelo y pulsa **Conectar** sin guardarlo.

En **Origen del chat de TikTok** puedes elegir conexión directa, extensión o TikFinity. La directa se selecciona al iniciar y requiere pulsar **Conectar**. Recibe chat público, likes, nuevos seguidores y regalos sin abrir una pestaña de TikTok. Usa la firma de Euler Stream y está sujeta a sus límites. Para instalar el conector en otra copia, ejecuta `npm ci --ignore-scripts` desde `apps/broadcast` con Node 24. **Probar comentario en privado** funciona sin LIVE. Para leer al aire elige **Frases aprobadas** o **Todos los aptos**.

<details>
<summary>Conexión por extensión o TikFinity</summary>

En el perfil de Chrome que usas para TikTok, abre `chrome://extensions/`, activa **Modo de desarrollador** y selecciona **Cargar descomprimida → apps/broadcast/tab-extension**. Fija **MasterRec · Enfocar pestaña**. Si ya tienes la 1.8.0, recárgala y actualiza la pestaña. Para usar Edge, el procedimiento equivalente está en `edge://extensions/`.

Cuando ya exista un LIVE, mantén silenciada su pestaña `https://www.tiktok.com/@usuario/live`. En **Acciones rápidas → TikTok LIVE**, copia el código y usa **Vincular esta pestaña** en menos de 90 segundos. Comprueba **Vínculo guardado** en Broadcast. La vista previa de LIVE Studio por sí sola no proporciona el chat web.

**Conectar automáticamente** está en las secciones de TikTok LIVE, Kick y Ahora suena. Tras la primera vinculación, si falta la pestaña, pulsa solo el botón del servicio que quieras usar. Se abre el LIVE del usuario guardado, el chat emergente del canal de Kick o la portada de YouTube Music. Broadcast espera a que responda la extensión. Arrancar Broadcast no abre estas páginas. Si ya están abiertas, la reconexión sigue funcionando sin pulsar el botón.

Con **Start Broadcast.cmd** se utiliza el navegador predeterminado de Windows. Si la extensión está en otro perfil, usa **Copiar enlace** y pégalo allí. Al abrir Broadcast desde una pestaña web, el botón usa ese navegador. No se inicia sesión, reproducción ni emisión desde el botón.

**Una vez por perfil.** TikTok conserva los vínculos de la extensión 1.7.0. Si aún no lo habías guardado, vincula una vez y espera a que aparezca **vínculo guardado**. Puedes cerrar el panel de la extensión. La próxima vez abre Broadcast y la página del mismo LIVE en el mismo perfil de Chrome o Edge, en cualquier orden. Si el navegador restaura la pestaña, basta con que se cargue. Broadcast espera al canal y recupera el lector sin pegar otro código. La voz sigue arrancando en **Manual**.

**Desconectar y olvidar** elimina la autorización en Broadcast. Cerrar la pestaña o el navegador conserva la vinculación. Al cambiar la pestaña vinculada a otro LIVE se corta el enlace. Para cambiar de cuenta, navegador o perfil, borrar los datos locales o sustituir la extensión, vuelve a vincular con un código nuevo. El vínculo es local, para un canal de TikTok por perfil. El proyecto no contiene la clave privada, el código ni el historial del lector.

Mantén abiertas la página de Broadcast y la pestaña del LIVE al final del chat. Pueden permanecer detrás de otra ventana o minimizadas mientras el navegador siga ejecutando ambas páginas. El servidor local marca el ritmo de lectura del chat y de **Ahora suena** cuando YouTube Music está vinculado con la extensión. Si el navegador suspende una página o TikTok deja de actualizar las filas, vuelve a mostrar la pestaña y comprueba **Último evento**. La recuperación continúa desde las filas disponibles en ese momento.

En **Acciones rápidas → Texto a voz → Ajustes de voz y mensajes**, activa por separado **Anunciar nuevos seguidores** y **Dar la bienvenida al entrar**. Elige voz automática en **Voz del chat** para oír los avisos. En **Frases aprobadas** son genéricos. En **Todos los aptos** puedes activar **Incluir nombres filtrados**. Un nombre largo, numérico o incompatible con el filtro produce un aviso genérico. La voz comprueba también palabras fragmentadas con espacios, signos, letras mudas y algunos nombres de letras. Los mensajes bloqueados aparecen como **Filtrado** y tampoco se pueden leer con el botón del chat. El filtro puede equivocarse. Para limitar la voz automática a textos conocidos, usa **Frases aprobadas**. Cada sesión empieza en **Manual**, aunque recuerda tus preferencias de avisos. **Cortar voz y vaciar** detiene la lectura automática.

Los saludos se limitan a uno cada 20 s y los seguidores a uno cada 5 s. Se evita repetir el mismo aviso para un nombre durante dos minutos. Si se acumulan lecturas, los comentarios tienen prioridad sobre los avisos. Las entradas no cuentan como mensajes, votos ni nuevos seguidores. Solo se reconocen avisos compatibles que TikTok muestra en el chat.

Puedes cerrar el panel de Texto a voz y cambiar a la pestaña de música. Mantén abierta la página de Broadcast, que aloja el mezclador y la cola. Antes de cambiar de pestaña, pulsa **Probar voz en privado** en Broadcast para activar el audio de esa página. Si la voz se interrumpe, comprueba primero **Último evento**. Cuando siguen llegando comentarios, revisa el modo de voz, el estado de TTS y **Escuchar a la par** para el monitor local.

El lector compara filas visibles en la página vinculada. Los comentarios alimentan el chat y las encuestas y los avisos compatibles de seguimiento activan las alertas. Añade esas fuentes si quieres mostrarlas. Desactiva TikTok en Social Stream Ninja para evitar duplicados. **Probar panel** solo muestra un ejemplo privado. No se solicitan credenciales, cookies ni control de LIVE Studio. Los eventos recientes se mantienen en memoria. La extensión no confirma la identidad del votante, usa el nombre visible. Una pestaña conectada no garantiza que la página muestre eventos compatibles. Pueden perderse filas rápidas, aparecer duplicados al reconstruir la página o cambiar los selectores. No hay conteo fiable de regalos, likes o audiencia.

El panel distingue vínculo guardado, pestaña conectada, comentarios, seguidores y hora del último evento. Si la pestaña responde y los contadores de eventos siguen en cero mientras el chat se mueve, comprueba el acceso de la extensión al sitio, recarga la pestaña y deja el chat al final. Usa **Probar voz en privado** para verificar el audio de esta ventana. Para activar lectura automática, elige **Frases aprobadas** o **Todos los aptos** en **Voz del chat**.

Si indica **Likes · sin dato**, pulsa **Elegir likes** en la extensión y señala la cifra visible. Los formatos abreviados como 9.2K, 10K y 1,2 mil se muestran como estimaciones. Solo los totales exactos alimentan las metas y el avatar. Si TikTok sustituye el contador al recargar, puede ser necesario seleccionarlo otra vez.

#### Comentarios con TikFinity Desktop

En **TikTok → Origen del chat de TikTok**, elige **TikFinity Desktop**. La aplicación de escritorio debe estar abierta en este equipo y recibir comentarios del LIVE que quieres leer. Broadcast se conecta al WebSocket local `ws://localhost:21213/` y muestra el estado y los comentarios recibidos. Puedes minimizar o cerrar la pestaña web de TikTok mientras TikFinity siga entregando eventos. Mantén abierta la página de Broadcast para mezclar la voz.

Elige **Frases aprobadas** o **Todos los aptos** en **Voz del chat** tras cambiar de fuente. El cambio vuelve a Manual y vacía las lecturas automáticas pendientes. TikFinity aporta los comentarios y MasterRec conserva su filtro, voz, mezcla, encuestas y peticiones musicales. Si tienes activada la voz de TikFinity, páusala allí para escuchar solo la de MasterRec. [API de TikTok LIVE de TikFinity](https://tikfinity.zerody.one/es/tiktok/dapi)

Mientras esa opción está activa, Broadcast usa TikFinity como única fuente de comentarios de TikTok. La extensión puede seguir aportando likes y avisos de la pestaña. Si TikFinity se cierra, Broadcast reintenta la conexión. Elige **Extensión MasterRec** para volver al lector inicial.

</details>

### Avatar Control Center

Conecta TikTok en Broadcast. Avatar Studio escucha por defecto con cualquier personaje y el primer total exacto incluye los likes acumulados de la sala. Solo se activa un proveedor externo a la vez. **Ninguna** muestra el avatar base sin frenar los contadores habilitados. **Automático · likes** aplica las metas alcanzadas y **Manual** fija una forma. Pulsa **+1k** para simular 1000 likes. **Reiniciar** pone a cero la secuencia seleccionada. El resultado se aplica a todas las salidas que comparten ese avatar.

Elige **Buñuelo Celestial** en **Personaje** o en **Episodios → Personaje de Avatar Studio**. Al dar paso al segmento, el personaje cambia en el estudio compartido. Con Celestial activo y el enlace directo actualizado, **Alas de ángel** y **Aureola** se sincronizan con Avatar Studio. El cambio se guarda allí y se aplica a todas las salidas que usan ese avatar. Una captura manual de ventana solo lleva imagen.

En **Fondo de Avatar Studio**, elige un fondo importado en la escena activa o vuelve al predeterminado. El selector actúa por el enlace directo, conserva el personaje y pausa el carrusel. Para mantener los mismos fondos entre personajes, activa **Mantener escena de Avatar Studio**. Las imágenes y videos se administran en Avatar Studio.

Activa **Mantener escena de Avatar Studio** y elige un **Personaje**. También funciona con los personajes de Episodios. El estudio mantiene su fondo, reproducción de video, rotación, widgets y encuadre, y guarda la selección en su perfil. Al desactivar la opción vuelve a la escena propia del personaje actual. El estado se comparte por el mismo canal de Avatar Capture y no crea otra captura.

Selecciona **Animación base** en Broadcast. Avatar Studio guarda la elección en su perfil. Al terminar una reacción breve o detener un bucle se recupera la base. Para volver al movimiento normal elige **Ninguna**. En **Sonidos y música**, cada efecto permite elegir una reacción al reproducir con botón o atajo. La escucha privada y detener un bucle no disparan la reacción. Si se pierde el enlace, el sonido sigue funcionando.

Para verificar desde la raíz con Node 24, Edge y Playwright, ejecuta `node --test apps/broadcast/tests/*.test.mjs` y luego `node apps/broadcast/tests/avatar-browser.mjs`, `node apps/broadcast/tests/episodes-browser.mjs`, `node apps/broadcast/tests/direction-browser.mjs` y `node apps/broadcast/tests/tab-focus-browser.mjs`. Usan perfiles temporales y datos sintéticos. No validan una emisión real, la carga de GPU durante el juego ni los atajos físicos de Windows.

Pulsa **Abrir Avatar Studio** en la barra de aplicaciones para abrir o reutilizar el estudio maximizado, sin abrir las ventanas auxiliares de captura y controles. El inicio automático en segundo plano sigue minimizado. Déjalo abierto mientras usas el avatar.

Si tu escena todavía no tiene el avatar, elige **Fuentes → Añadir fuente → Avatar Capture**. Con una fuente guardada, Broadcast intenta reconectar automáticamente. Pulsa **Avatar** en los accesos rápidos para abrir **Avatar Control Center**. Pulsa el nombre de una reacción para reproducirla una vez o **∞** para repetirla. **Detener efecto** la cancela y **Centrar rostro** está disponible cuando se detecta tu cara.

El panel controla el avatar compartido y afecta a todas las salidas que lo muestran. Si elegiste una ventana manualmente, usa los controles de Avatar Studio o vuelve a añadir la fuente por enlace directo. Reinicia las dos aplicaciones tras actualizar si el video funciona pero el panel sigue esperando controles.

### Editar fuera del cuadro

El contorno claro delimita lo que sale al directo. La zona rayada permite ver, seleccionar y dimensionar las partes de una fuente que sobresalen. Arrastra el cuerpo para moverla y los tiradores para cambiar el tamaño. Mantén **Alt** al arrastrar un tirador para recortar ese borde. Si arrastras desde el cuerpo con **Alt**, se recorta el borde más cercano al punto inicial. Usa **Ctrl + rueda** para ampliar o alejar la vista, el botón central para desplazarla y **Centrar vista** para recuperar el encuadre de edición.

En **Fuentes**, selecciona la capa que quieres mover y arrástrala dentro de su contorno en la vista previa del mismo formato. Puedes moverla aunque otra la tape. Para seleccionar la capa superior, haz clic sin arrastrar. En **Acciones rápidas** encontrarás **Objetivo manual** justo debajo de los controles de la ruleta.

Al mover una fuente, verás las distancias desde el contenido visible a los bordes y su desplazamiento del centro. Las medidas usan píxeles de la salida activa de ese lienzo. La guía se ilumina al ajustar un borde o el centro. Sigue arrastrando para soltar el ajuste.

Al reabrir la app, Broadcast restaura las escenas, los archivos locales y las entradas físicas que Windows siga detectando y que ya tengan permiso en el navegador. **Avatar Capture** se conecta directamente cuando Avatar Studio está abierto con una versión compatible. Para una captura de pantalla, una ventana normal o la salida de B-roll, pulsa **Conectar fuente** y confirma el permiso de Chromium. La fila te avisa cuando una señal está pendiente. Para tu primera prueba, graba ambos formatos a 720p y revisa video y audio antes de emitir.

### Sonido de nuevos seguidores

Selecciona la fuente de alertas de seguidores. En **Sonido de seguidores** elige **Campanilla** o importa MIDI o audio de hasta 10 MB y ajusta el volumen. **Probar alerta** muestra la tarjeta en la vista previa y reproduce el sonido localmente. **Escuchar en privado** prueba solo el audio. El ajuste empieza en **Sin sonido**, se comparte entre escenas y es independiente de regalos y de la voz. Al aparecer la tarjeta suenan los primeros 3,3 segundos o el tramo elegido en las salidas donde está visible, incluido el programa retenido.

## Mezclador y soundboard

Encima de cada volumen, la onda muestra los últimos cinco segundos de señal. La barra más reciente aparece a la derecha. El verde indica señal, el ámbar indica picos a partir del 80 % y el rojo avisa al llegar al 98 %. En **Yo** y **Público** la forma refleja cada ajuste de volumen y silencio. La onda representa esa fuente antes de la mezcla final, no el nivel recibido por una aplicación externa. Solo se dibuja en el editor.

### Alertas de volumen · sesión 16

En **Mezcla → Avisar desde** elige el umbral del proyecto, de −60 a −0,1 dBFS. El valor inicial es −3 dBFS. La lectura numérica se muestra en verde por debajo del umbral, amarillo al alcanzarlo y rojo desde 0 dBFS. **−∞** indica silencio. El aviso conserva el máximo durante 1,5 s y el amarillo se apaga al bajar 1 dB del umbral. Los colores de las ondas históricas siguen su propia escala.

Se mide el máximo absoluto de las muestras de ambos canales. Las entradas de micrófono (tras el procesamiento de voz), capturadora, archivos y escritorio se leen antes del volumen y del silencio. Una entrada puede avisar aunque esté fuera de programa. Música de fondo, TTS, intro y efectos se leen tras su volumen. Cada mezcla suma los envíos reales de su formato, incluido el programa retenido, antes de la protección existente. El rojo indica que la señal alcanzó la escala completa en ese punto. No demuestra distorsión en el archivo final. Los indicadores solo aparecen en el editor y no ajustan el sonido.

YouTube Music requiere capturar el audio de la pestaña o del escritorio. El enlace de metadatos por sí solo no entrega muestras. La captura del PC incluye todos los sonidos compartidos. Quedan fuera las escuchas privadas independientes, el volumen físico, las entradas externas de LIVE Studio y el audio tras codificar. Si una intro usa un bus exclusivo de grabación, se mide por separado. Sin AudioWorklet aparece **Sin medición**.

Verificación local desde apps/broadcast con Node 24 y Playwright en PLAYWRIGHT_PATH. Ejecutar `node --test tests/audio-peaks.test.mjs tests/voice.test.mjs tests/direction.test.mjs tests/music-widget.test.mjs` (14 correctas), `node tests/audio-peaks-browser.mjs` y `node tests/quick-audio-browser.mjs`. Edge con perfil temporal comprobó persistencia, silencio, suma horizontal de dos señales de −4,4 dBFS (+1,6 dBFS), vertical independiente, ambas y programa retenido. En esta máquina el cálculo estéreo a 48 kHz consumió 0,45 ms por segundo por medidor en Node y la actualización estable de cinco filas en Edge unos 0,005 ms por ciclo a 10 Hz. Son micropruebas, sin transporte de mensajes ni repintado. Quedan pendientes las entradas físicas y la carga durante un directo real.

### Escuchar la PS5 en privado

En la barra derecha, entra en **Acciones → Audio · Yo y público**. Busca la capturadora o su entrada USB. Deja **Yo** activo y pulsa **Activo** en **Público** hasta que indique **Mudo**. Cada fila tiene su propio volumen y conserva el porcentaje aunque la silencies. También puedes cambiar estos ajustes en **Mezcla**. Se guardan por escena. Comprueba que la misma entrada no esté activa en otra fuente o como micrófono.

**Público** controla el audio de las grabaciones y transmisiones de Broadcast. Si TikTok LIVE Studio captura la ventana o la cámara, configura también allí sus entradas. Si captura los mismos altavoces donde oyes la PS5, el juego puede llegar al público por esa ruta. Usa audífonos y evita compartir esa salida del sistema.

### Compartir sonido del PC

En **Acciones → Audio · Yo y público → Escritorio**, pulsa **Conectar audio**. Marca compartir audio en el selector del navegador. Para aislar una aplicación web, elige solo su pestaña. Selecciona la pantalla completa con audio del sistema si quieres incluir el resto del PC, incluidas notificaciones y posiblemente tu monitor. Broadcast descarta la pista de video y no agrega ninguna imagen del escritorio.

La conexión empieza silenciada. Ajusta el volumen y pulsa **Mudo** para activar el envío a ambos formatos. **Desconectar** libera la captura. El volumen se recuerda entre sesiones. Debes volver a elegir la captura al abrir Broadcast. La escucha normal del PC se ajusta en Windows. Evita activar simultáneamente el mismo audio en una fuente de pantalla.

### Ahora suena

En **Acciones → Música y peticiones**, los botones **Pausar / Reanudar** y **Saltar canción** controlan la pestaña de YouTube Music vinculada, incluso sin un widget en escena. Requieren **MasterRec · Enfocar pestaña 1.8.8**. Tras actualizar, recarga la pestaña cuando puedas interrumpir la reproducción y reinicia Broadcast. El salto utiliza el botón Siguiente del reproductor. Si no está disponible, se desactiva. Los controles esperan la confirmación de la pestaña y no reintentan automáticamente. Al pausar se oculta la ficha en pantalla y se conservan las peticiones.

La tarjeta dedica dos líneas al título y al artista junto a las barras animadas. Si falta el artista, centra el título en vertical. Los textos largos terminan en puntos suspensivos. Para ganar legibilidad en el teléfono, aumenta la altura del recuadro además del ancho.

En **Fuentes → Añadir fuente → Ahora suena · YouTube Music**, elige el formato. En **Acciones → Ahora suena** introduce el título y el artista y pulsa **Mostrar**. Arrastra o redimensiona la tarjeta como cualquier fuente. **Quitar canción** limpia el rótulo. Solo se guarda su posición y visibilidad. No captura ni reproduce música.

**YouTube Music en tu navegador habitual.** Broadcast usa su propio perfil. Puedes vincular la pestaña en otro perfil de Chrome o Edge con la misma [extensión de Multimedia](tab-extension/).

1. En el navegador de YouTube Music abre `chrome://extensions` o `edge://extensions`. Recarga **MasterRec · Enfocar pestaña** y comprueba que sea la versión 1.8.1 o posterior para controlar el volumen. Si todavía no la tienes, activa el modo de desarrollador y carga la carpeta `apps/broadcast/tab-extension` sin empaquetar. Después del directo, reinicia Broadcast y recarga la pestaña de YouTube Music para activar los cambios.
2. En **Acciones → Ahora suena**, marca **Leer la pestaña de YouTube Music** y pulsa **Copiar código de Ahora suena**. Si se bloquea el portapapeles, copia el texto seleccionado. El código empieza por **MR-MUSIC-** y vence en 90 segundos.
3. En la pestaña de YouTube Music abre **MasterRec · Multimedia y música**, pega el código y pulsa **Vincular esta pestaña**. Cada dos segundos se consultan títulos y artistas de la canción actual y hasta diez siguientes. No cambia el foco, no comparte audio y no necesita una captura de pantalla. La tarjeta se oculta en pausa. Espera el aviso **vínculo guardado**. Al reiniciar Broadcast se reactiva la lectura. Abre YouTube Music en el mismo perfil. Se reconoce el sitio, sin comprobar la cuenta ni la lista de reproducción. Si tienes varias pestañas, la primera que se reconecte aporta los metadatos. Desmarca la lectura para olvidar el vínculo.

Puedes vincular en pausa. El lector se inicia al abrir la página y la extensión espera hasta diez segundos antes de indicar que no responde. Si ocurre, comprueba el acceso de la extensión a `music.youtube.com` y recarga esa pestaña. Si falla la conexión local, comprueba el acceso a `127.0.0.1`. Un código vencido o utilizado requiere copiar uno nuevo.

**Volumen de YouTube Music.** En **Ahora suena**, ajusta de 0 a 100 y suelta el control para aplicar el cambio. **Silenciar** conserva el nivel y **Activar sonido** recupera el sonido al nivel indicado. Los cambios hechos en el reproductor aparecen en la siguiente lectura, también en pausa. El ajuste afecta a la escucha de esa pestaña y a cualquier captura que ya la incluya. Por eso está separado de las ganancias por salida del mezclador. No añade capturas, permisos ni ajustes al proyecto y deja intacto el volumen de Windows.

Busca en la misma pestaña. Si falta temporalmente el lector o el título, **Reconectando** conserva la última tarjeta durante unos seis segundos y después la oculta. Una pausa explícita oculta la tarjeta en la siguiente lectura. Los controles se deshabilitan al perder el vínculo, si no se identifica un único reproductor o si la extensión solo envía metadatos. Al recuperar un vínculo guardado se lee el nivel de la pestaña reconectada. Si se vinculó otra pestaña, pulsa **Vincular otra pestaña** para elegir la deseada.

**Verificación de M16 desde la raíz** con Node 24 y Playwright local. Pasaron las 140 pruebas de `node --test apps/broadcast/tests/*.test.mjs`, `node apps/broadcast/tests/tab-focus-browser.mjs` y su variante `--background`. En perfiles temporales de Edge se comprobaron 0, 100, silencio y restauración, cambios desde ambos lados, otra pestaña y otro vídeo, cola de peticiones, cambio de tema, fallo local, recarga, cierre, reconexión y desvinculación. El ensayo en segundo plano respeta la pausa antispam entre mensajes del mismo autor. Queda comprobar en YouTube Music real que su interfaz refleja los cambios del elemento multimedia. Las pruebas usan un reproductor simulado sin canciones reales.

Si ya usas [music-extension](music-extension/) en el mismo perfil que Broadcast, se conserva la lectura directa en el puerto 4790. No hace falta instalar ambas extensiones. Si cambia el reproductor o no se puede leer, usa el modo manual.

Verificación desde la raíz con `node apps/broadcast/tests/quick-audio-browser.mjs`, `node apps/broadcast/tests/voice-browser.mjs` y `node apps/broadcast/tests/tab-focus-browser.mjs`. Se usan perfiles temporales, dispositivos y metadatos simulados. Estas pruebas no verifican la capturadora física, la separación de audio del sistema en cada versión del navegador ni la página real de YouTube Music.

- El **Mezclador** separa micrófono, capturadora, entradas físicas y archivos. El micrófono principal se activa al abrir Broadcast si el navegador tiene permiso, y puedes desactivarlo desde la barra superior. Los archivos de audio y video nuevos, la capturadora y las entradas físicas se oyen por defecto en el computador cuando están en la mezcla. El icono de altavoz controla la escucha local. El retorno del micrófono principal y de las capturas de pantalla o ventana empieza desactivado.
- Si dos capas usan la misma entrada física, Broadcast la mezcla una sola vez por formato y una sola vez en la salida de audio local. El selector de pantalla solicita audio de la ventana o pestaña elegida para evitar recapturar la mezcla completa del equipo.
- En **Soundboard**, añade un audio y ajusta volumen y bucle. **Reproducir** incorpora el sonido a la mezcla y al computador. **Escuchar en privado** solo lo envía a la salida de audio local. El icono de altavoz del soundboard controla la escucha de los efectos que se disparan al aire.
- Cada sonido admite una reacción y un **Accesorio** opcionales. Conecta Avatar Capture por enlace directo y abre [Accesorios con efectos de sonido](../avatar-screen/README.md#accesorios-con-efectos-de-sonido) para consultar la duración, las pruebas y la cancelación.
- En **+ Añadir sonido** o **Cambiar sonido**, elige uno de los últimos 32 efectos asignados, otro audio de la biblioteca o un archivo local. Cambiar conserva el atajo, el volumen, el bucle, el nombre personalizado y las referencias de las secuencias. El efecto anterior se detiene al confirmar el cambio y el nuevo espera a que lo dispares. Quitar un botón conserva el archivo.
- Pulsa **Buscar en mi PC** para abrir el selector de Windows. Puedes explorar tus carpetas o pegar una ruta como `D:\Sonidos\Aplausos.wav` en **Nombre** y pulsar **Abrir**. Broadcast guarda una copia local del archivo elegido. Para reutilizarla, escribe parte del nombre en **Buscar en mi biblioteca** y pulsa el resultado. La búsqueda ignora mayúsculas y tildes.
- Usa **Asignar atajo** para disparar sonidos desde otra ventana. Broadcast activa los atajos al asignarlos, los recupera al volver a abrir y permite pausarlos. Un atajo en bucle alterna entre iniciar y detener. Si Windows rechaza una combinación, el panel identifica el atajo afectado. **Detener sonidos** detiene los efectos y bucles del soundboard.
- Si Windows tarda en iniciar el registro de atajos, Broadcast espera hasta 12 segundos y reintenta hasta tres veces ante fallos temporales. Si el aviso persiste, pulsa **Activar atajos globales**. Si aparece una combinación ocupada, cambia solo esa combinación. Para comprobar la escucha local sin enviar el efecto al programa, usa **Escuchar en privado**. Un atajo sí envía el sonido al programa aunque el altavoz esté desactivado.
- Escenas, archivos importados y ajustes se guardan en el perfil local de Broadcast. Vuelve a conectar las fuentes físicas o ventanas desde la lista si el navegador necesita permiso al abrir otra sesión.

En **Acciones → Ahora suena → Movimiento de las barras** elige la captura con audio de la pestaña musical para que las cinco barras respondan a distintas frecuencias. El medidor lee la señal antes del volumen, incluso con la fuente en silencio para el público. Elegirlo no activa el envío de audio. Con **Escritorio** se incluyen todos los sonidos capturados. Sin captura, la animación varía según el título y el artista, sin sincronización con el ritmo. La selección es temporal y se comparte entre formatos.

Prueba desde la raíz con `node --test apps/broadcast/tests/song-bars.test.mjs`. Usa niveles simulados y no comprueba dispositivos físicos ni YouTube Music real.

## Peticiones musicales

### Aprobar solicitudes del chat

1. Recarga **MasterRec · Enfocar pestaña 1.8.8** desde la gestión de extensiones de Edge o Chrome y actualiza la pestaña de YouTube Music. Reinicia Broadcast y vincula esa pestaña en **Música y peticiones → YouTube Music**. Abre la cola del reproductor. No hace falta añadir fuentes a la escena.
2. Para probar sin chat, escribe el título y, si quieres, el artista en **Peticiones → Nueva petición** y pulsa **Crear petición pendiente**. La prueba se guarda y usa la misma aprobación que un pedido del chat. Aprobarla puede modificar la cola real vinculada.
3. En **Música y peticiones → Peticiones**, las nuevas solicitudes del chat se guardan como **Pendiente**. El widget musical no muestra esas filas. **Rechazar** las retira y admite deshacer. Las filas manuales y las guardadas por versiones anteriores mantienen su comportamiento.
4. **Al aprobar** permite elegir entre añadir al final de la cola (por defecto) o reproducir a continuación. Esta segunda opción da prioridad a la última canción aceptada. No equivale a crear una playlist guardada. La extensión solo intenta la acción elegida. **Aprobar** envía el título al buscador de la pestaña vinculada. Si encuentra una única pista la intenta añadir directamente. Si hay varias, elige una de las coincidencias mostradas. Puedes ajustar la búsqueda antes de elegir. **Cancelar** conserva el pedido. La elección caduca a los dos minutos o si cambias la búsqueda en la pestaña.
5. Con el reproductor vacío o al terminar la última pista, la extensión intenta iniciar directamente la versión aprobada. Si hay varias coincidencias, espera tu elección. Al confirmar la reproducción, muestra quién la pidió y retira la solicitud. Si la pestaña bloquea el inicio, la petición sigue pendiente y Broadcast muestra un aviso.
6. Si ya hay música o una pausa manual, la extensión usa el menú para añadir la pista a la cola sin cambiar la reproducción. En el menú en inglés, **Play next** coloca la pista justo después de la actual y **Add to queue** la añade a la cola. Para confirmar **Reproducir a continuación**, Broadcast verifica que la pista aparezca inmediatamente después de la marcada como actual. Si figura en otra posición, avisa y mantiene la solicitud pendiente sin volver a enviarla. **Ahora suena** puede mostrar quién la pidió si coinciden título y artista. Tras confirmar la inserción, Broadcast vuelve a consultar el orden del reproductor.

Si la búsqueda automática falla, busca el mismo texto en la pestaña vinculada, deja los resultados abiertos y pulsa **Buscar** en Broadcast. La extensión puede leer esa página sin volver a enviar la consulta. El buscador y el menú dependen de la interfaz web de YouTube Music. Se reconocen acciones de añadir a la cola en español e inglés. La extensión busca los textos de las acciones visibles incluso si el menú no recibe el foco. Si no reconoce la acción o hay varias coincidencias, no pulsa ninguna. Si el clic no se confirma, el panel indica si la opción seguía visible. La extensión comprueba duplicados en las filas cargadas. Si la pestaña cambia, la cola no está disponible o falta confirmación, el pedido queda pendiente. Comprueba la cola antes de reintentar si hubo un fallo tras el envío. Quitar o terminar una fila confirmada en Broadcast solo cambia el widget. La cola del reproductor se administra en YouTube Music.

### Mostrar próximas canciones

Para ver las siguientes pistas, recarga **MasterRec · Enfocar pestaña 1.8.8** y la pestaña de YouTube Music. Vincula **Ahora suena**, abre la cola del reproductor y comprueba el rótulo **Sigue**. Si utilizas la extensión del mismo perfil, recarga **Ahora suena 1.1.0**. Se leen títulos y artistas de hasta diez filas posteriores a la canción seleccionada. La selección debe coincidir con el título actual. En pausa o sin una selección identificable se ocultan las próximas canciones.

En **Acciones → Música y peticiones → En pantalla**, la presentación predeterminada es **Todo en Ahora suena**. El botón **Añadir Ahora suena a esta escena** completa los formatos activos. Si la escena ya tiene la lista independiente, se conserva su posición y se evita dibujarla dos veces cuando el reproductor está visible en esa salida.

- **Siguiente real + peticiones aprobadas** muestra en **Sigue** la primera fila después de la pista activa, sea de una playlist, una recomendación o un pedido. Sin datos fiables, esa línea se oculta. **Peticiones extra** añade entre cero y tres solicitudes aprobadas (una por defecto), sin repetir la que ya figura en **Sigue**. El nombre personalizable corresponde a las peticiones.
- **Solo cola de YouTube Music** sigue el orden de las filas del reproductor. **Solo peticiones aprobadas** filtra los pedidos. **Solo la canción actual** oculta ambas líneas.
- **Dos widgets separados** permite colocar la lista en otra posición con **Añadir lista de peticiones a esta escena** o reutilizar la fuente existente. Puedes mantener la siguiente pista debajo de la actual u ocultarla.

Cuando YouTube Music comunica que ha empezado una pista con el mismo título y artista que una solicitud confirmada, Broadcast retira el pedido del proyecto y conserva el nombre del solicitante mientras suena. La comprobación funciona con el panel cerrado y sin fuentes. Si faltan datos o se ha reproducido otra versión, revisa el pedido manualmente. Ni las solicitudes pendientes de aprobación ni las entradas manuales se retiran por coincidencia. La cola de YouTube Music es temporal y no se guarda en el proyecto.

En **Peticiones → Nueva petición** puedes añadir una fila a la lista independiente manualmente, sin enviarla al reproductor. Usa las flechas para ordenar. **Suena** fija un pedido arriba y **Terminada** lo retira. **Quitar** elimina un pendiente. Puedes deshacer el último cambio. Las marcas son manuales e independientes de YouTube Music y de **Ahora suena**. Las peticiones no inician audio.

**Peticiones desde TikTok y Kick.** Usa /musica:Mud, /music:Phill collins o /cancion:Till the bell tows, con comillas opcionales. Para el formato anterior, escribe `musica-cancion:"Nombre de la canción"`. El comando `-musica:cancion:"Nombre de la canción"` también funciona. Broadcast guarda el título y el nombre público entre las peticiones pendientes. Admite tildes y comillas tipográficas. Rechaza títulos vacíos, de más de 120 caracteres o sin comillas en el formato anterior. No lee el comando automáticamente por voz. Para pausar la recepción, desmarca **Aceptar peticiones de TikTok y Kick** en **Acciones → Música y peticiones → Peticiones**. La opción está activa por defecto y se guarda con el proyecto. Puedes gestionar la cola sin añadir la fuente a la escena. El TTS puede estar apagado. Broadcast procesa también los comentarios del titular del canal que entrega el origen. Las peticiones del chat quedan privadas hasta que se aprueban y se confirma su inserción.

En **Peticiones** se muestra el número de pedido recibido en esta sesión, su origen y el último resultado. Una petición rechazada indica el motivo, como duplicado, recepción en pausa o título vacío. Si el número no cambia, revisa que aumenten los comentarios del origen elegido y que el mensaje empiece por el comando. El diagnóstico es temporal y no guarda nombres ni mensajes. Cambiar el origen interrumpe la conexión directa y detiene la lectura automática.

La cola se guarda localmente con el proyecto y se comparte entre escenas que incluyan la fuente, incluso si un formato conserva una escena al aire. Cada salida mantiene su posición y visibilidad. Al reabrir, la primera canción sigue en la lista sin marcarse como activa.

Verifica desde la raíz con Node 24 y Playwright en Edge. Ejecuta `node --test apps/broadcast/tests/*.test.mjs`, `node apps/broadcast/tests/music-routing-browser.mjs`, `node apps/broadcast/tests/music-menu-browser.mjs`, `node apps/broadcast/tests/tiktok-resume-browser.mjs`, `node apps/broadcast/tests/tts-antispam-browser.mjs` y `node apps/broadcast/tests/mobile-cards-browser.mjs`. Se usan perfiles temporales, eventos sintéticos y una página simulada de YouTube Music con la extensión real. No se comprueban la interfaz en producción, la entrega de comentarios por las plataformas reales ni las salidas físicas.

## Deshacer y rehacer

En el editor, usa **Ctrl+Z** para deshacer y **Ctrl+Y** o **Ctrl+Shift+Z** para rehacer. También hay botones junto a los controles de escena. Se guardan hasta 40 ajustes por escena durante la sesión, como mover, redimensionar, recortar, reordenar, cambiar la visibilidad o aplicar un efecto. Los campos de texto conservan sus atajos habituales mientras escribes.

## Efectos de media

Selecciona una fuente de imagen o video, incluida **Avatar Capture**, y elige primero **Horizontal** o **Vertical** en **Composición de fuentes**. En **Efectos del formato**, activa **Máscara circular** y ajusta **Difuminado del borde**. Con 0 %, el borde es nítido. La máscara toma el centro de la parte visible de la fuente.

Usa **Importar PNG** para añadir un marco encima de la fuente o elígelo de la biblioteca. El marco acompaña a la fuente al moverla y redimensionarla. Con la máscara circular, el marco se ajusta al cuadrado que contiene el círculo. Elige **Sin marco** para retirarlo. Los efectos se guardan por fuente, escena y formato.

## Texto en pantalla

Añade **Texto** y escribe hasta 280 caracteres. Enter separa líneas. El tamaño se ajusta al cuadro sin comprimir las letras. Para agrandar un título largo, dale más altura o acorta el mensaje. El texto se comparte entre formatos. Selecciona cada formato para elegir alineación y estilo por separado. **Solo contorno y texto** deja ver el juego detrás de las letras.

## Neon Sign y control de capas

En **Fuentes → Añadir fuente → Neon Sign** agrega tantos rótulos como necesites. Selecciona horizontal o vertical en **Composición de fuentes** para editar el texto, el aspecto y el encuadre de esa salida. En Avatar Studio hay dos rótulos en **Scene widgets** y se guardan con la escena del personaje. Si llegan por **Avatar Capture**, ya forman parte del vídeo. Broadcast solo crea otra fuente si la añades expresamente.

Escribe hasta 100 caracteres en una línea. El texto se reduce para que quepa. Para conservar las proporciones originales, usa un cuadro de 10 × 3 en píxeles. Elige rosa neón, azul eléctrico, morado, rojo, blanco cálido o RGB animado. Cambiar el color activa el modo personalizado. Ajusta tipografía, grosor, brillo, marco, parpadeo y pulso suave. Apagar el rótulo conserva sus ajustes. Los servidores sirven el mismo módulo local `apps/neon-sign.mjs`, que guarda en caché hasta diez imágenes de tubos y resplandor. Cada aplicación arranca por separado.

Con el enlace directo, **Avatar Control Center** permite mostrar cada gato y elegir la capa gráfica en **Voltear capa**. Horizontal y vertical son independientes. El estado se sincroniza con Avatar Studio y los controles se ocultan si el emisor no ofrece esa función.

[Avatar Studio con y sin marco](../avatar-screen/comparativas/neon-avatar.png) · [Dos fuentes en Broadcast](../avatar-screen/comparativas/neon-broadcast.png) · [Vertical retenida](../avatar-screen/comparativas/neon-held.png)

**Verificación de la sesión 11**. Desde la raíz con Node 24, Edge y PLAYWRIGHT_PATH apuntando a Playwright, se usaron perfiles temporales, datos sintéticos y WebRTC local. Pasaron 150 pruebas unitarias, la edición y recarga, los dos ejes de volteo, H, V, ambas salidas y la retención vertical. El borde exterior del lienzo de prueba de 800 × 240 tuvo alfa cero con 100 caracteres y grosor máximo. En intervalos de 20 s el receptor decodificó 29,99/30,04 fps en H/V sin rótulos y 30,03/29,98 con dos, uno con RGB y pulso. Cero fotogramas descartados. Quedan fuera de la medición la cámara física, la carga con juego y las emisiones a plataformas reales.

```powershell
node --test --test-reporter=dot apps/broadcast/tests/*.test.mjs apps/avatar-screen/accessories.test.mjs apps/avatar-screen/likes.test.mjs
node apps/avatar-screen/preview.test.mjs
node apps/avatar-screen/cats.test.mjs
node apps/broadcast/tests/workspace-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
node apps/broadcast/tests/avatar-browser.mjs
$env:AVATAR_NEON='1'
node apps/broadcast/tests/avatar-browser.mjs
$env:PREVIEW_DIR='apps/avatar-screen/comparativas'
node apps/broadcast/tests/neon-browser.mjs
git diff --check
```

## Cinta de noticias

En **Fuentes → Añadir fuente**, busca un tipo, archivo o fuente de otra escena por nombre. Para **Cinta de noticias**, elige uno o ambos formatos. Escribe hasta 2.000 caracteres, con un mensaje por línea. El texto se publica tras 400 ms sin escribir o al pulsar **Publicar ahora**. Si dejas el campo vacío, la cinta queda en blanco. También puedes ocultarla con el ojo sin borrar los mensajes. En [Episodios](EPISODIOS.md) puedes preparar mensajes y estilos por segmento.

La cinta separa los mensajes con puntos y los repite de forma continua. Cambia entre horizontal y vertical en **Composición de fuentes** para elegir dirección, velocidad y estilo, o para pausar y reanudar cada formato. Arrastra la cinta para moverla y ajusta su altura para cambiar el tamaño de letra. El texto publicado se comparte entre los dos formatos de la escena. Los borradores se descartan al cerrar.

## Sonido de PS5 y chat de Kick

En **Audio · Yo y público**, la fila **Yo** controla los audífonos. **Público** envía la entrada a las mezclas donde participa la fuente. Si está en Mudo o al 0 %, **Conectar sonido al público** conserva la escucha local y reactiva el envío. Si el nivel público estaba al 0 %, toma el nivel local o el 70 % si ambos estaban a cero. Comprueba el medidor y que la capturadora esté incluida en el formato que emites. Si también falta audio en tus audífonos, usa **Recuperar audio** en la fuente para volver a abrir su entrada configurada.

### Vincular Kick directamente

1. En Chrome o Edge abre la página de extensiones. Recarga la extensión local de la carpeta `apps/broadcast/tab-extension` o usa **Cargar descomprimida** si es la primera vez. Usa la versión 1.8.0 y recarga la pestaña del chat.
2. Abre el chat emergente de tu canal en `https://kick.com/popout/canal/chat` y espera a que cargue. En **Stream Tools → Encuesta por chat → Vincular Kick** o **Acciones rápidas → Texto a voz → Ajustes de voz y mensajes → Kick** pulsa **Copiar nuevo código**. Pégalo en la extensión en la pestaña de Kick antes de 90 s. Cuando veas **vínculo guardado**, puedes cerrar el navegador o Broadcast y volver a abrirlos en cualquier orden. Carga el chat emergente del mismo canal en ese perfil. Cambiar de canal en la pestaña vinculada o pulsar **Desconectar y olvidar** requiere otro código.
3. Mantén la pestaña abierta al final del chat. Comprueba que un comentario nuevo aparezca en **Kick · Chat y encuestas** y en **Texto a voz**. Activa la lectura automática solo si quieres que los mensajes aptos suenen al aire. Evita duplicar Kick en Social Stream Ninja.
4. Abre una encuesta con dos a seis opciones. Cada usuario puede votar una vez por plataforma escribiendo el número o `!voto 2`. Los votos se reciben con la voz desactivada y sin mostrar el widget de chat. Añade el widget de encuesta para mostrar los resultados en pantalla.

La extensión lee nombres y texto visibles y los entrega a Broadcast local. El identificador del votante directo es el nombre visible. No verifica cuentas ni publica en Kick. Cambios de página, desplazamiento por el historial y ráfagas pueden causar omisiones o repeticiones. El enlace de TikTok funciona aparte. Para usar Social Stream Ninja como alternativa, deja la aplicación abierta, activa **Send chat messages to API server** y vincula el ID del Dock. La conexión al servidor por sí sola no confirma que llegue Kick.

## Texto a voz

Broadcast empieza en **Manual**. Al conectar TikTok, elige **Activar TTS** para abrir los ajustes en **Todos los aptos** con **Escuchar a la par** marcado. Los mensajes que pasen el filtro se leerán para ti y para el público. **Seguir sin voz** o Escape conserva la conexión sin lecturas automáticas. Una reconexión automática mantiene la elección. Una conexión manual nueva vuelve a preguntar.

**Frases aprobadas** solo lee coincidencias como «Hola» o «Gracias», una cada 8 s como máximo. «Lectura manual» requiere pulsar **Leer al aire**. «Filtrado» bloquea la lectura. **Detener voz y vaciar cola** vuelve a Manual. **Probar en privado** permite comprobar la voz actual sin esperar un mensaje.

En **Acciones rápidas → Texto a voz** elige el modo de lectura y la pausa. Desde ahí puedes detener la voz y vaciar la cola. Despliega **Ajustes de voz y mensajes** para cambiar la voz, ajustar velocidad y volumen, escribir una frase o revisar el historial. El botón **Ajustes de voz** de TikTok abre este mismo bloque lateral. La pausa se mide desde el final de la lectura anterior y se puede ajustar entre 2 y 20 segundos. Los perfiles con pausas inferiores pasan a 2 segundos.

En **Añadir widget → Últimos mensajes leídos**, selecciona el widget y ajusta **Mensajes anteriores** por formato. **Ninguno** muestra solo el más reciente. Puedes añadir hasta cuatro anteriores. Por defecto aparece uno anterior. Las tarjetas mantienen el mismo ancho. Amplía la altura para dar espacio a más filas. Los mensajes cortos usan letra grande y los largos ocupan hasta dos líneas. Puedes ocultar **Chat combinado** sin interrumpir los comentarios ni la voz.

Para verificar estos controles desde la raíz con Node 24, Edge y Playwright en `PLAYWRIGHT_PATH`, ejecuta `node apps/broadcast/tests/mobile-cards-browser.mjs`, `node apps/broadcast/tests/direct-avatar-browser.mjs` y `node apps/broadcast/tests/avatar-browser.mjs --controls-only`. Usan datos sintéticos y no verifican un teléfono físico ni un directo real.

En **Ajustes de voz y mensajes → Límites de voz automática**, el perfil guarda cinco valores. Los predeterminados son 5 s entre admisiones del mismo autor, 10 lecturas en cualquier minuto, 3 comentarios en espera, 12 s de vigencia desde la recepción y 30 s para detectar repeticiones. **Frases aprobadas** también conserva su intervalo mínimo de 8 s y solo admite comentarios con la voz libre.

Cada autor puede tener un comentario en espera. Broadcast usa la cuenta por plataforma cuando el proveedor la entrega y el nombre visible como respaldo. En una ráfaga se conserva el orden de los comentarios admitidos que sigan vigentes. La voz compara variantes con cambios de mayúsculas, tildes, signos, emojis o letras alargadas. Durante la ventana de repetición acepta saludos breves de autores distintos y omite la tercera copia de un mismo mensaje de cuatro palabras o más. También omite cadenas de seis caracteres iguales, palabras o frases cortas repetidas en exceso y pedidos musicales. Antes de sintetizar comprueba si el comentario aún se podrá leer a tiempo. Puedes seguir seleccionando mensajes en el historial según las reglas de moderación de siempre. Las lecturas manuales tienen prioridad en la cola y los agradecimientos conservan sus propios controles.

Para verificar los filtros desde la raíz, ejecuta `node --test apps/broadcast/tests/tts-antispam.test.mjs` y `node apps/broadcast/tests/tts-antispam-browser.mjs` con Node 24, Playwright y Edge. El ensayo de navegador usa reloj y voz simulados, mensajes de TikTok y Kick, y revisa qué textos llegan a síntesis tras una ráfaga, una reconexión o una pausa. Las regresiones se comprueban con `chat-window-browser.mjs --voice`, `tab-focus-browser.mjs`, `tiktok-resume-browser.mjs`, `chat-requests-layout-browser.mjs`, `gifts-browser.mjs` y `direction-browser.mjs` en `apps/broadcast/tests`. Las pruebas usan perfiles temporales y datos sintéticos. Quedan fuera las plataformas en directo y los dispositivos de audio físicos.

El widget **Chat combinado** solo hace falta si quieres mostrar mensajes en pantalla. Puedes usar la voz sin añadirlo. En **Acciones rápidas → Texto a voz → Ajustes de voz y mensajes → Voz**, elige **Clásica** o **Clara** (voces robóticas de eSpeak NG en español latino) o **Ald** (español de México). Prueba **Escuchar en privado** con «Sí», «Hi» y «Host prueba». La selección queda en el perfil. La voz Clásica se selecciona inicialmente si está disponible. Las palabras cortas aisladas se articulan más despacio. Un diccionario adapta términos del chat como «hi», «host», «stream» y «raid» al habla en español sin cambiar el texto en pantalla. Otros anglicismos pueden requerir escribir su pronunciación.

En **TikTok → Chat y alertas** puedes recuperar el usuario guardado o probar un comentario en privado. La conexión directa no necesita Social Stream Ninja.

El panel de voz conserva los últimos 30 mensajes del chat aunque esté cerrado. Indica cuáles requieren revisión manual y cuáles están filtrados. Puedes tener YouTube Music y TikTok vinculados a la vez. Recarga ambas pestañas tras actualizar la extensión y vuelve a vincularlas.

**Leer al aire solo frases aprobadas** comienza desactivado y solo procesa mensajes nuevos. La lista exacta se muestra bajo la casilla. Si llega una coincidencia se pronuncia la frase predefinida sin nombre. Se admite una cada ocho segundos como máximo y se omiten las que llegan con la voz ocupada. El filtro de lectura manual bloquea algunos insultos, enlaces y datos de contacto, pero puede equivocarse. Revisa siempre el texto antes de pulsar **Leer al aire**. El filtro de voz no oculta texto en el widget. **Detener y vaciar** también desactiva la lectura automática. Si usas la ventana sin bordes, LIVE Studio necesita su propia entrada de audio. Evita capturar una misma señal dos veces.

Abre **Acciones rápidas → Texto a voz → Ajustes de voz y mensajes**. Puedes escribir una frase o pulsar **Leer al aire** junto a un mensaje del chat combinado. Cada mensaje conserva la voz y velocidad elegidas al añadirlo a la cola. La pausa se cuenta desde que termina una lectura. La velocidad, la pausa y el volumen se guardan en el perfil. La escucha local empieza marcada aunque la hubieras desactivado antes. **Escuchar en privado** reproduce el texto solo en el computador y **Detener y vaciar** corta la voz y limpia la cola.

La voz Ald (español de México) se sintetiza en tu PC con [Piper](https://github.com/OHF-Voice/piper1-gpl) y se mezcla en las salidas horizontal y vertical. Para instalarla en otra copia de MasterRec, usa PowerShell con Python 3.10 de 64 bits y ejecuta `powershell -ExecutionPolicy Bypass -File "apps/broadcast/Install TTS.ps1"` desde la raíz del repositorio. La descarga inicial queda en `apps/broadcast/.tts`. Se puede consultar la atribución y la procedencia de la voz en la [ficha del modelo Ald](https://huggingface.co/rhasspy/piper-voices/blob/4a409e3/es/es_MX/ald/medium/MODEL_CARD).

## Coin Jar

En **Fuentes → Coin Jar** ajusta la meta común y elige **Por directo** o **General**. Ambos saldos se actualizan al recibir regalos por la conexión directa de TikTok, incluso con el frasco oculto. Cambiar de sala pone a cero el saldo del directo. Reconectar a la misma sala, recargar, cambiar de escena o añadir otra salida conserva los importes. **Reiniciar saldo…** pide confirmación y afecta solo al contador seleccionado.

Elige horizontal o vertical para ajustar título, celebración, colores, tamaño y posición. La barra se llena hasta el 100 %. El total y el porcentaje entero pueden superar la meta. Hay un máximo de 24 monedas en caída. **Simular +100** y **Completar meta** muestran una prueba de cinco segundos en todas las salidas donde aparece el frasco, también al aire. La prueba termina si entra un regalo válido y nunca cambia el saldo.

**Conecta TikTok → Conexión directa**. El frasco avisa en pantalla si falta la conexión o el catálogo. El panel indica cuántos regalos tienen precio. La meta inicial es de 50 monedas y se respetan las metas guardadas. Cada racha suma al cerrarse. Si el catálogo falla, se reintenta automáticamente y se acreditan los regalos pendientes cuando se conoce su precio. Se necesita identificador estable y cantidad válida. El coste en monedas no mide tus ingresos. Los saldos, la meta, el modo y las últimas 4096 claves de evento se guardan en el perfil local de Broadcast. Una repetición anterior a esa ventana podría volver a sumar. Consulta [el contrato de regalos](TIKTOK-GIFTS.md).

Verificación M11 desde la raíz con Node 24, Edge y PLAYWRIGHT_PATH configurado. Pasaron las 138 pruebas de `node --test "apps/broadcast/tests/*.test.mjs"`, `node apps/broadcast/tests/coin-jar-browser.mjs` y `node apps/broadcast/tests/gifts-browser.mjs`. Se probaron H, V, ambas, programa vertical retenido, cambio de escena, recarga, reconexión, reinicio, ráfagas y recuperación del catálogo con datos sintéticos. La prueba del frasco guarda PNG en la carpeta temporal indicada al terminar. Queda pendiente contrastar precios en un LIVE real. Sin emisión pública ni hardware de captura.

## Alertas de regalos

En la fuente, abre **Sonido de regalos**. Elige silencio (predeterminado), campanilla o tu archivo de audio o MIDI de hasta 10 MB. Ajusta el volumen y usa **Escuchar en privado**. La configuración se comparte entre escenas y es independiente de la ruleta. Se reproducen los primeros 3,3 s o el tramo elegido al aparecer la tarjeta, una vez por regalo o racha, en los formatos que la muestran. La escucha local sigue el monitor de sonidos.

En **Fuentes → Alertas de regalos**, elige ambos formatos o uno solo. Coloca la tarjeta y elige foto o iniciales en cada formato. Con las salidas detenidas, usa **Probar en privado** para simular un corazón, una racha de doce rosas, una caja, monedas o una estrella. La prueba no requiere una cuenta ni suma monedas.

En las alertas de seguidores y regalos, **Bailarín en este formato** permite elegir pequeño, mediano (predeterminado), grande o desactivado. El personaje comparte los 5,5 segundos de la tarjeta. Ambos se ajustan al área de la fuente. Si el nombre queda pequeño, aumenta la altura del área o reduce el bailarín. Desactivarlo recupera las proporciones anteriores. Para ver el saludo de celebración usa **Probar alerta** en seguidores.

El catálogo de [bailarines](web/alert-dancers.mjs) elige el personaje según el seguimiento o el nombre del regalo. Los regalos desconocidos usan el baile genérico. El precio en monedas de una rosa no cambia su tema. Los abonos tardíos de Coin Jar no generan otra tarjeta.

![Seis ejemplos sintéticos de alertas](alert-dancers.png)

Verificación M12 desde la raíz con Node 24 y Edge. Pasaron `node --test apps/broadcast/tests/*.test.mjs` (139 pruebas) y `node apps/broadcast/tests/NOMBRE.mjs` para `gifts-browser`, `workspace-browser` y `direction-browser`. Se comprobaron seis tarjetas simultáneas, límites en H y V, desactivación, fin, persistencia, salida doble, V retenida y grabación local. En tres segundos de ráfaga sintética, el intervalo p95 entre repintados de Edge fue de 16,8 ms. Queda sin medir la carga con juego y LIVE Studio en hardware real.

Para recibir regalos elige **TikTok → Conexión directa**. En **Ajustes de voz**, marca **Agradecer regalos** para escuchar la prueba. Al aire también hace falta un modo de voz automática. La frase es fija, sin nombres. Las rachas se anuncian al cierre. Con mucha actividad se descartan avisos para dejar paso al chat. Las metas de regalos siguen siendo manuales.

## Alertas de seguidores

En conexión directa, el contador de seguidores registra nuevas altas desde la conexión, no el total de la cuenta. Los avisos entran en la misma fuente de seguidores y en las metas. Para anunciarlos activa **Acciones rápidas → Texto a voz → Ajustes de voz y mensajes → Anunciar nuevos seguidores** y un modo automático.

Añade **Alertas de seguidores** como fuente. Elige **Ambos formatos** si quieres usarla en las dos salidas y cambia la posición desde **Composición de fuentes** en cada formato. En las propiedades de la fuente, elige Kick o TikTok y pulsa **Probar alerta** con las salidas detenidas. La muestra es privada, dura 5,5 s y usa la posición de cada formato en su escena. Las tarjetas reales comparten una cola y repiten un nombre de la misma plataforma como máximo una vez por minuto. Las tarjetas que esperan más de 45 s se descartan.

La extensión vinculada a la pestaña web de TikTok LIVE puede activar la tarjeta si detecta un aviso de seguimiento compatible en el chat. **Texto a voz → Anunciar nuevos seguidores** controla la voz por separado. **Probar panel** no dispara una alerta real. También puedes usar **Chat combinado** de Social Stream Ninja. Evita conectar TikTok por las dos vías a la vez. Para Kick, activa su captura WebSocket autenticada. Para TikTok, activa una fuente de LIVE que capture los seguimientos. La tarjeta muestra el nombre y el logo de la plataforma, y usa las iniciales si el evento no trae una foto que se pueda cargar. [Eventos de Social Stream Ninja](https://socialstream.ninja/docs/event-reference.html)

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

## Recortar un archivo de audio

Pulsa **Recortar** junto al sonido. Arrastra los dos marcadores sobre la onda o escribe **Inicio** y **Fin** en segundos. Para conservar del segundo 12 al 18, escribe 12 y 18. Comprueba los seis segundos con **Escuchar en privado** y pulsa **Aplicar recorte**. La escucha va al dispositivo local y podría oírse en una captura de audio del escritorio. **Cancelar** o Escape descarta la edición.

Para volver a editar, pulsa **Recortado**. Para quitar el recorte, usa **Restablecer audio completo** y aplica el cambio. Cada uso guarda sus propios límites. El archivo de biblioteca permanece intacto.

- En **Sonidos y música** se ajusta cada botón del Soundboard y cada pista de la lista de escena. Al terminar el tramo, la lista avanza según sus ajustes. El bucle de un sonido repite la selección.
- En **Mezclador**, busca la fila de la fuente de archivo de audio. En **Configurar escena**, elige la música de la intro, ajusta el tramo y guarda la escena.
- En el editor de episodios puedes ajustar tanto la música del segmento como cada capa de tipo **Música**.
- En **Ruleta**, **Regalos** y **Seguidores**, el botón aparece al elegir un archivo. Se conservan los primeros 3,3 s por defecto. Puedes elegir otro intervalo o usar el audio completo. El sintetizador MIDI de estos efectos admite hasta 120 s y 512 notas.

Los tiempos de las pistas reproducidas por el navegador pueden variar ligeramente al buscar o repetir bajo carga. Los micrófonos, el audio del escritorio y los reproductores externos en directo carecen de un archivo local que recortar.

Desde `apps/broadcast`, con Node 24, Edge y Playwright en `PLAYWRIGHT_PATH`, ejecuta `node tests/audio-trim-browser.mjs` para verificar los nueve puntos de edición, persistencia, escucha, arrastre, cancelación, restauración, bucle y avance con un WAV sintético. Para regresión usa `node --test tests/*.test.mjs`, `node tests/quick-audio-browser.mjs`, `node tests/direction-browser.mjs` y `node tests/episodes-browser.mjs`. Las pruebas locales no validan hardware de audio ni canales reales.

## Música de fondo

En **Música de fondo**, cada escena guarda su lista, volumen, repetición y orden aleatorio. Puedes añadir varias pistas y marcar cuáles quieres incluir. El modo aleatorio recorre las pistas activas antes de repetir y **Repetir lista** permite continuar cuando termina el recorrido. Si la música está sonando al cambiar de escena, Broadcast inicia la lista de la nueva escena si tiene pistas activas. Una escena sin pistas activas queda sin música. Cuando un formato mantiene una escena anterior al aire, conserva el audio de esa escena. La escucha local sigue la escena seleccionada. TikTok LIVE Studio necesita su propia entrada de audio si ahí también quieres oírla.

## Chat combinado

El widget ajusta el texto al ancho de cada salida y conserva los saltos de línea. Si el último mensaje supera la altura disponible, aparece una elipsis. Amplía la fuente para mostrar más líneas. El panel de mensajes conserva el texto para su revisión.

**Verificación M02 y M03**. Desde la raíz con Node 24, Playwright y Edge, ejecuta `node --test apps/broadcast/tests/*.test.mjs`, `node apps/broadcast/tests/chat-requests-layout-browser.mjs` y `node apps/broadcast/tests/tiktok-resume-browser.mjs`. Con mensajes sintéticos, las filas cortas pasaron de 71 a 65 px en un widget de 640 × 400 y de 39 a 36 px en uno de 360 × 640. Los mensajes largos que antes se abreviaban y los de varias líneas se mostraron completos en esas muestras. Se verificaron pedidos repetidos, pausa y exclusión de voz automática sin emitir ni usar dispositivos físicos.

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
