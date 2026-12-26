# Avatar Studio

Estudio local para controlar un avatar con tu cámara y usarlo como fuente de captura de ventana en OBS.

Con la conexión directa de Broadcast, cada segmento puede seleccionar un personaje disponible en **Character**. Se utiliza el mismo estudio y un solo personaje a la vez. La **Animación base** elegida en Broadcast se recuerda en este perfil y reaparece al terminar una reacción temporal o detener un bucle. Elige **Ninguna** para quitarla. La prueba local `node apps/broadcast/tests/avatar-browser.mjs` desde la raíz utiliza Edge con un perfil temporal y sin cámara física.

## Abrir en Windows

Haz doble clic en **Avatar Studio** en el escritorio. La ventana principal arranca minimizada. Al restaurarla desde la barra de tareas, recupera el tamaño y la posición que tenía antes de cerrarla. El acceso directo usa Edge en modo aplicación, con Chrome como alternativa. **Full screen** entra en pantalla completa y **Esc** sale de ese modo.

Si necesitas reinstalar el icono, ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\Install-Shortcut.ps1` desde la carpeta del proyecto.

Para iniciar el servidor manualmente, ejecuta `node server.mjs` y abre [Avatar Studio](http://127.0.0.1:4173/). El acceso directo puede usar el puerto 4174 si el 4173 está ocupado por otro servidor.

Si tras actualizar el estudio aparece sin animación ni controles funcionales, vuelve a abrirlo desde el lanzador. El lanzador comprueba que el servidor entrega los módulos importados por el estudio. Un servidor anterior puede responder a `/healthz` y devolver 404 para un módulo nuevo. Si el lanzador abre el puerto alternativo, el navegador puede mostrar otros ajustes porque el almacenamiento depende del puerto. Para recuperar el origen habitual, fuera de una producción reinicia solo el servidor de Avatar Studio de ese puerto y recarga la ventana. No borres el perfil.

## Vista previa y tamaño

El panel **Avatar** reúne el selector **Character**, el tamaño y los controles de cámara y micrófono junto a la vista previa. Arrastra al personaje para moverlo o tira de una esquina o un borde para cambiar su tamaño sin deformarlo. **Avatar size** permite ajustar del 25 % al 200 %. Al ampliar puedes dejar partes del personaje fuera del encuadre. **Reset size** vuelve al 100 % y conserva la posición. **Undo** deshace el ajuste. Cada personaje recuerda su tamaño.

En **Scene widgets**, pulsa **+** en **Cheems** para añadir una ilustración del perro detrás del personaje. Puedes moverla, redimensionarla y cambiar su capa. Si el personaje la tapa, elígela en **Selected layer**.

**Studio full screen** amplía el editor. Para ver solo la escena, abre **Open avatar window** y haz doble clic sobre el avatar o en una zona libre. Si la pantalla tiene otra proporción, **Avatar Capture** prolonga los bordes con un fondo difuminado en pantalla completa. La escena conserva su proporción y la señal enviada a Broadcast conserva el formato seleccionado.

Desde la raíz, ejecuta `node apps/avatar-screen/preview.test.mjs` con Edge y Playwright disponibles (o define `PLAYWRIGHT_PATH` con la ruta del módulo). La prueba usa un perfil temporal sin cámara ni micrófono y comprueba tamaño, deshacer, persistencia y pantalla completa en 16:9, 4:3 y 9:16. No mide el rendimiento de OBS ni el de una pantalla física.

## Accesorios y presets

Pulsa **Accessories** al lado de **Avatar**. El panel muestra el personaje que estás editando. Selecciona una pieza en **Accessory** y marca **Visible**. La marca ✓ en la lista identifica todas las piezas activas. Hay alas, aureola, gafas, gorro y barba de Santa, cuernos, moretones, angelitos en órbita y dos acompañantes.

- **Position X / Y** desplaza la pieza desde su anclaje, **Scale** cambia su tamaño y **Rotation** gira en grados. El ajuste sigue al personaje al cambiar de formato o tamaño.
- **Animated** controla el movimiento propio. Si lo desmarcas, la pieza sigue unida al avatar. **Layer** elige delante o detrás del personaje. Una pieza pequeña detrás del rostro puede quedar oculta. **Reset accessory** devuelve solo esa pieza a sus valores iniciales.
- Escribe un nombre y pulsa **Save preset** para guardar el conjunto completo. Selecciona un nombre y pulsa **Apply** para recuperarlo. Para actualizarlo, guarda con el mismo nombre y confirma. **Delete** borra el preset tras confirmar y conserva el aspecto actual.

Cada personaje recuerda sus últimos ajustes y sus presets en este perfil del navegador, incluso con **Keep scene when changing character** activo. El fondo, los widgets y el simulador de likes se gestionan aparte. En Celestial, los controles rápidos de alas y aureola de Avatar Studio y Broadcast cambian la misma visibilidad que el editor.

## Cámara y fondo

**Tracking → Live mode · lower CPU** viene activado y se guarda en este navegador. Sin la ventana Avatar Capture, el estudio dibuja hasta 30 fps, igual que el enlace directo a Broadcast. La cámara conserva su resolución. El estudio analiza hasta unas 20 muestras de cara y 10 de manos por segundo y suaviza la cara entre muestras. Los gestos muy rápidos pueden perder detalle. Desmarca la casilla para recuperar el ritmo anterior sin reiniciar la cámara.

Con **Avatar Capture** abierta se respeta su calidad, incluso a 60 fps. Para escenas pesadas con enlace directo basta con Avatar Studio. Si necesitas la ventana de captura, prueba 720p a 30 fps. El modo de directo mantiene el ahorro de seguimiento en ambos casos.

Desde la raíz, `node apps/avatar-screen/preview.test.mjs` compara los dos modos con un reloj de 60 Hz y un detector simulado. `node apps/broadcast/tests/avatar-browser.mjs` comprueba el enlace local. Estas pruebas no miden consumo con la cámara física, modelos reales ni emisión a plataformas.

En **Avatar → Character**, elige **Kilómetro 12**, un personaje original para streams de GTA VI inspirado en el peatón Orange 12 de GTA: San Andreas. La selección se guarda en el perfil local del navegador y se refleja en **Avatar Capture**.

El formato inicial es **Landscape (16:9)**. Cambia a **Portrait (9:16)** en la parte superior del estudio para TikTok. El selector actualiza la vista previa y **Avatar Capture** en el momento y funciona con cualquier personaje. Los tres buñuelos usan el seguimiento facial y la sincronización por micrófono. El seguimiento de manos se pausa mientras uno de estos personajes está seleccionado.

En **Character → Buñuelo Celestial**, el personaje levita sin sofá y la aureola dorada se mueve con la cabeza. Prueba **Demo motion** y **Open live controls → Saludar → ◷**. En **Scene background**, cambia de imagen o elige **Scene default**. La escena propia de Celestial usa el degradado del estudio. Las de **Terapia con Potaje** y **Buñuelo Gangster** conservan la sala con chimenea. Si tienes fijada una de esas escenas, desmarca **Keep scene when changing character** para ver el fondo de Celestial.

Con **Buñuelo Celestial**, activa o desactiva **Angel wings** y **Halo** por separado debajo de **Character**. Ambos empiezan activos y se recuerdan en el navegador aunque cambies de escena. Para ver el movimiento suave durante el juego, desactiva **Demo motion** y elige **Open live controls → Play PS5 → ∞**. Puedes cambiar los accesorios sin interrumpir la reacción.

Marca **Keep scene when changing character** antes de cambiar de personaje para conservar el fondo, el video en curso, el carrusel, el tamaño y los widgets. **Editing scene** indica en qué escena se guardan los cambios. La selección se conserva al reiniciar y se comparte con **Mantener escena de Avatar Studio** en Broadcast. Al desmarcarla recuperas la escena del personaje seleccionado. La prueba de vista previa verifica la persistencia y la apertura limpia. La barra de tareas física y la respuesta del navegador a F11 requieren comprobar el acceso directo en Windows.

La cámara arranca al abrir el estudio. Autoriza el acceso si el navegador lo solicita. Mira al frente en tu postura habitual y pulsa **Center face** para centrar el avatar. Levanta las manos hasta la altura de los hombros o de la cara para que aparezcan los guantes. **Demo motion** permite probar la cabeza sin cámara.

El estudio descarga cada modelo de MediaPipe al activar su seguimiento por primera vez. Las imágenes de la cámara se procesan en la ventana del estudio.

Desmarca **Track hands** en el panel **Avatar** para ocultar los guantes y pausar la detección de manos. La cámara sigue controlando la cara.

**Mic lip sync** también arranca al abrir el estudio. Permite el acceso al micrófono para que tu voz mueva la boca incluso cuando la cara esté fuera de cuadro. Si el navegador pide un clic para iniciar el audio, haz clic dentro del estudio. Añade el audio de tu voz por separado en OBS.

Selecciona el personaje y añade fotos o clips locales con **Add images or B-roll**. Puedes mezclar imágenes y videos compatibles con tu navegador, como MP4 y WebM. Los videos se reproducen en bucle y en silencio para dejar libre el audio de la sesión. Ajusta **Zoom** y arrastra la vista previa con **Alt** presionado para encuadrar cada fondo.

Cada avatar recupera su lista y su fondo seleccionado cuando vuelves a él. Selecciona un fondo y usa **Move earlier** o **Move later** para cambiar su lugar en la lista. **Play slideshow** recorre la lista en orden con un fundido. **Seconds per background** indica cuándo pasar al siguiente fondo, también para los videos. Seleccionar, reordenar o encuadrar un fondo pausa el carrusel. **Remove background** quita el fondo de la lista de ese avatar.

En **Scene widgets**, cada tarjeta tiene un **+** para añadir el widget, una papelera para quitarlo de la escena y un lápiz para abrir sus ajustes. En la vista previa del estudio, arrastra el centro para mover un widget y sus bordes para ajustar el ancho o el alto. Puedes deshacer cambios de posición, tamaño y configuración con **Undo** o **Ctrl+Z**. **Ctrl+C** también deshace cuando el foco está fuera de un campo de texto y no hay texto seleccionado. Cada avatar guarda sus widgets, posiciones y tamaños.

Haz clic en el avatar o en un widget para seleccionarlo, o búscalo en **Selected layer** si está cubierto. Usa **Move forward** o **Move backward** para cambiar un nivel, y **Bring to front** o **Send to back** para moverlo a un extremo. El avatar se puede arrastrar desde la vista previa. El orden se guarda por personaje y también se puede deshacer.

Arrastra desde un espacio vacío de la vista previa para dibujar un marco de selección. También puedes mantener **Shift** al arrastrar para empezar encima de un widget. Mueve cualquiera de los widgets seleccionados para desplazar el grupo, o mantenlo presionado y arrástralo en **Avatar Capture**. **Undo** revierte todo el movimiento y **Esc** deselecciona.

**Carpet** añade una alfombra debajo del avatar por defecto. **Christmas lights** añade una guirnalda de luces fijas y multicolor. Pulsa **+** en su tarjeta para ponerla en la escena. Puedes arrastrarla, redimensionarla y cambiarla de capa.

### Mostrar B-roll en el televisor

1. Abre la ventana de salida de Potaje Clippers con **Open output** y pon los clips al aire con **Take live**.
2. En **Scene widgets → Television**, añade el televisor con **+** y abre sus ajustes con el lápiz.
3. En **TV source**, elige **Live window or screen**. Pulsa **Choose window or screen**, selecciona la ventana de salida en el selector del navegador y confirma. También puedes elegir un monitor completo.

El video se encuadra dentro del televisor sin recortarse y se ve en la vista previa y en **Avatar Capture**. El televisor muestra solo la imagen. Mantén abierta la ventana compartida y usa **Stop sharing** para desconectarla o **TV static** para volver a la estática. El modo se guarda por avatar. Al volver a abrir el estudio, el navegador te pedirá seleccionar la fuente de nuevo.

### Otros widgets

- **Retro TV** añade un televisor de tubo visto desde atrás. La pantalla mira hacia el avatar y el resplandor azul sale por ese lado. Agrégalo desde **Scene widgets** y arrástralo al lado que prefieras.
- **Countdown timer** permite definir la duración, iniciar, pausar, reanudar y reiniciar la cuenta regresiva.
- **Spin wheel** permite escribir hasta diez opciones, girar la ruleta y mostrar la opción que salió.
- **Counter** permite añadir una etiqueta, subir o bajar el conteo o volver a cero.

Añade **News ticker** desde su tarjeta y usa el lápiz para escribir un mensaje por línea. Puedes mover la barra dentro de la escena y arrastrar sus bordes para cambiar el ancho y el alto. En sus ajustes también puedes cambiar la velocidad, dirección, tamaño de texto y colores. Usa **Pause scrolling** para detener el texto en su posición actual. Al usar el ancho completo, la barra se mueve solo en vertical.

## Usar en MasterRec Broadcast

Con **Buñuelo Celestial**, abre **Goals & effects**. Las metas iniciales de Super Saiyajin, Super Saiyajin 2, Super Saiyajin Dios, Super Saiyajin 4 y Azul son 100, 500, 1000, 2500 y 5000 likes. Usa cinco enteros positivos en orden creciente. Activa o desactiva **Aura**, **Particles** y **Lightning** para cada forma y pulsa **Save settings**.

En **Automatic · likes**, prueba **+99**, **+1** y **+1**. La primera transformación aparece una vez. **+1k** suma 1000 y salta directamente a la última meta alcanzada. El contador muestra la siguiente meta o la última si ya se completaron todas. **Manual** fija una forma, incluida la base, mientras se siguen sumando likes. **Transform** es un acceso rápido a la primera forma. Volver a automático recalcula la forma con el total actual. **Reset likes** vuelve a cero y al modo automático. El simulador es local.

Para preparar accesorios independientes, elige una forma manual y abre **Accessories**. La primera vez se copia el conjunto base. Edita o aplica un preset a la forma activa. Los presets de Celestial están disponibles para todas sus formas. Recargar Avatar Studio reinicia el contador y el modo, pero conserva los accesorios, metas y efectos en el perfil local.

### Likes de TikFinity (opcional)

Con [TikFinity Desktop](https://tikfinity.zerody.one/tiktok/dev) abierto en el mismo equipo, selecciona **Buñuelo Celestial** y marca **TikFinity · local**. El interruptor empieza apagado. **Connected** indica que se abrió el WebSocket local en `ws://localhost:21213/`. La recepción de likes depende de la fuente configurada en TikFinity. Avatar Studio solo escucha y no inicia una emisión. Broadcast recibe el estado desde Avatar Studio.

Si se corta la conexión, **Retry** indica el tiempo hasta el próximo intento. Desmarca la casilla para detener los reintentos. Cambiar de personaje conserva la conexión y la cuenta. Puedes seguir usando el simulador y el modo manual sin TikFinity.

El primer total acumulado incluye los likes anteriores a la conexión. El contador nunca retrocede y toma el mayor entre el avance simulado y el recibido. **Reset likes** cuenta desde el último total recibido y conserva la protección contra reenvíos. Para cambiar a otro directo, recarga el estudio y vuelve a marcar la casilla. Si la fuente solo entrega incrementos, se requiere un identificador de mensaje y los eventos perdidos durante un corte no se pueden recuperar sin otro total.

Con **Buñuelo Celestial** y el enlace directo, los controles **Angel wings** y **Halo** se sincronizan con **Alas de ángel** y **Aureola** en Avatar Control Center. Los segmentos de Episodios pueden elegir el personaje. Los accesorios conservan la última selección del estudio.

Con Avatar Capture por enlace directo, **Avatar Control Center → Fondo de Avatar Studio** permite elegir el fondo independiente del personaje. El canal de control comparte los nombres y los identificadores de la lista activa. Los archivos permanecen en Avatar Studio. Elegir un fondo desde Broadcast pausa el carrusel igual que hacerlo en el estudio.

Inicia Avatar Studio desde **Abrir Avatar Studio** en Broadcast. El lanzador usa `-Broadcast` para enviar el video directamente a la fuente **Avatar Capture** sin abrir ventanas auxiliares. La cámara y el micrófono siguen en Avatar Studio. Las reacciones están en **Avatar Control Center**, debajo de **Fuentes** en Broadcast. Puedes abrir el panel flotante con **Open live controls** y la captura con **Open avatar window**. Si inicias Avatar Studio por separado, se mantienen las ventanas habituales para OBS.

### Saludar, asentir y negar

En **Open live controls → Reactions** o en **Avatar Control Center** de Broadcast, elige **Saludar** y pulsa **◷**. El personaje sonríe, levanta la mano y la mueve de lado a lado seis veces en 3,6 segundos. Con **∞** mantiene la mano levantada y sigue saludando. **Asentir** y **Negar** duran dos segundos y también admiten bucle. Los gestos funcionan sin cámara y puedes hablar por el micrófono mientras se reproducen.

Con **Avatar Capture** por enlace directo, Cheems mueve suavemente la cabeza cuando Broadcast detecta reproducción en **Ahora suena** (lectura automática de YouTube Music) o reproduce música de fondo con volumen. Al pausar ambas fuentes o cerrar el enlace, vuelve al reposo. El movimiento tiene un pulso fijo y solo recibe un indicador de actividad. Escribir un título manualmente no lo activa. Puedes usarlo junto con **Laptop** o cualquier otra reacción.

### Cartel y portátil

En **Live controls** o **Avatar Control Center**, elige **DAMN.** para levantar el cartel con letras rojas durante 3,4 segundos o **Laptop** para apoyar las manos quietas sobre el teclado durante 6,5 segundos. Con **∞**, el avatar mantiene la pose hasta que detengas el efecto o cambies de reacción. La repisa aparece con el portátil y se mueve junto con el avatar. No necesitas añadir un widget.

Para verificar los controles desde la raíz, ejecuta `node apps/broadcast/tests/avatar-browser.mjs` con Edge y Playwright. La prueba usa perfiles temporales y simula la ausencia de cámara y micrófono. Para comprobar la composición y la grabación local en ambos formatos, ejecuta `node apps/broadcast/tests/direction-browser.mjs`. Estas pruebas no miden el seguimiento con dispositivos físicos ni la carga de un directo real.

## Usar en OBS

**Avatar Capture** usa **1080p · 30 fps** por defecto para equilibrar nitidez y carga. En el selector de calidad, elige **720p · 30 fps** para reducir carga o **1080p · 60 fps** para movimientos más fluidos. El ajuste se guarda en el navegador y se aplica a la ventana de captura en ambos formatos. Al usar pantalla completa, el tamaño interno del video se mantiene según el ajuste elegido.

1. Abre el estudio desde el icono del escritorio. El lanzador maximiza **Avatar Capture** y pide pantalla completa con F11 una vez por ventana. Pulsa F11 en esa ventana para volver al modo normal o si el navegador ignoró la solicitud inicial. Usa **Open avatar window** para reabrirla. El doble clic en una zona libre sigue controlando la pantalla completa del documento. Cuando Broadcast inicia Avatar Studio, la conexión directa sigue sin abrir ventanas adicionales.
2. En OBS, añade **Captura de ventana** y selecciona **Avatar Capture**. Mantén ambas ventanas abiertas y evita minimizar la de captura.
3. Añade tu micrófono mediante **Captura de entrada de audio**.
4. Desde el acceso directo, el panel flotante queda cerrado para dejar la captura despejada. Restaura el editor y pulsa **Open live controls** si lo necesitas. Al abrir la URL directamente se conserva la apertura automática del panel. En OBS, sigue capturando la ventana **Avatar Capture**.

En **Avatar Capture**, un toque o clic rápido ejecuta la acción del widget. Toca la chimenea, la vela o el televisor para encenderlos o apagarlos. Toca la ruleta para girarla, el temporizador para iniciarlo o pausarlo, el contador para sumar uno y la barra de noticias para pausar o reanudar el texto. Para mover un widget, mantén el clic o el dedo presionado un instante y arrástralo. El estudio permite redimensionar, ordenar capas y mover al avatar.

Si abriste el estudio directamente en un navegador que bloquea ventanas emergentes, pulsa **Open live controls** para abrir el panel. En los navegadores con Picture-in-Picture, también puedes usar **Pin live controls** para fijar una ventana de controles que ya esté abierta.

Pasa el cursor sobre una reacción o pulsa su botón para ver los modos dentro del mismo espacio. **∞**, a la izquierda, mantiene la reacción activa hasta que pulses **Stop effect** o elijas otra. **◷**, a la derecha, la reproduce una vez. El nombre de la reacción queda en el centro. La cámara y el micrófono siguen moviendo la boca durante las reacciones. **Center face** está disponible cuando la cámara detecta tu cara. La reacción **Play PS5** anima a cualquiera de los personajes jugando con un control morado.
