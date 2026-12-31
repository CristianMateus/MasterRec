# Avatar Studio

Estudio local para controlar un avatar con tu cámara y usarlo como fuente de captura de ventana en OBS.

Con la conexión directa de Broadcast, cada segmento puede seleccionar un personaje disponible en **Character**. Se utiliza el mismo estudio y un solo personaje a la vez. La **Animación base** elegida en Broadcast se recuerda en este perfil y reaparece al terminar una reacción temporal o detener un bucle. Elige **Ninguna** para quitarla. La prueba local `node apps/broadcast/tests/avatar-browser.mjs` desde la raíz utiliza Edge con un perfil temporal y sin cámara física.


## Consola de producción 1.8

**Directo / Live** abre con la vista previa a la izquierda y la operación a la derecha. El indicador de calidad muestra el perfil de captura configurado. La vista local permite seguir trabajando sin receptor. El estado de la cámara y el del enlace con Broadcast son independientes.

Elige un personaje y revisa la forma, el modo, el progreso y la meta. Si hay varias secuencias, «En pantalla» identifica la que controla la apariencia. Los favoritos reproducen una vez con un clic. En **Todas las reacciones** pulsa una estrella para quitar o añadir un favorito (máximo seis), el nombre para reproducir una vez o ∞ para repetir. **Detener efecto** recupera la animación base si existe. **Centrar rostro** se habilita cuando hay una pose válida. El panel flotante y Avatar Capture siguen siendo ventanas independientes.

**Personalizar / Customize** agrupa personaje, accesorios, escena, widgets y transformaciones. La vista previa conserva el arrastre, la selección múltiple y deshacer. Abre Simulación en Transformaciones para probar incrementos y reinicios. **Configuración / Settings** reúne dispositivos, calidad, orientación, rendimiento y conexiones.

El selector superior y el de Configuración guardan el idioma en `avatar-studio-language`. La primera apertura usa español. Las claves ausentes recurren al inglés. Los favoritos se guardan en `avatar-studio-favorites`. Ambos ajustes pertenecen al perfil y origen local. Cambiar de idioma no edita el texto emitido, los nombres personalizados ni los títulos técnicos de Windows.

Para ampliar idiomas, usa las mismas claves de `en.mjs` en un diccionario nuevo, regístralo en `i18n.mjs`, añade la opción a los dos selectores y autoriza el módulo en el servidor. Las cadenas dinámicas heredadas también tienen reglas de formato en el módulo de idioma.

En **Widgets** busca por nombre o activa **En escena** para limitar el catálogo a las capas visibles. Los grupos de configuración y las secciones de capas y presets se pueden plegar. Usa las flechas, Inicio y Fin en la navegación principal y las categorías. La vista previa permanece disponible mientras cambias de herramienta.

Desde la raíz, `node apps/avatar-screen/live-browser.mjs` verifica Directo y los paneles de edición en Edge con Playwright, sin permisos de cámara ni conexiones externas. Define PREVIEW_DIR para guardar capturas en una carpeta temporal.

## Abrir en Windows

Haz doble clic en **Avatar Studio** en el escritorio. El acceso directo y **Abrir Avatar Studio** en Broadcast maximizan el estudio y reutilizan su ventana si ya está abierta. Al restaurarla recuperas el tamaño y la posición guardados. Si Broadcast inicia Avatar Studio en segundo plano, la ventana arranca minimizada. El acceso directo usa Edge en modo aplicación, con Chrome como alternativa. **Full screen** entra en pantalla completa y **Esc** sale de ese modo.

Si necesitas reinstalar el icono, ejecuta `powershell -NoProfile -ExecutionPolicy Bypass -File .\Install-Shortcut.ps1` desde la carpeta del proyecto.

Para iniciar el servidor manualmente, ejecuta `node server.mjs` y abre [Avatar Studio](http://127.0.0.1:4173/). El acceso directo puede usar el puerto 4174 si el 4173 está ocupado por otro servidor.

El servidor actualizado reconoce los módulos locales nuevos que `studio.mjs` importa directamente mediante `from "./nombre.mjs"`. Para comprobarlo en Windows, ejecuta `curl.exe -I -X GET http://127.0.0.1:4173/sequence-editor.mjs` y verifica que devuelve 200 y tipo JavaScript. La misma consulta a `/server.mjs` debe devolver 404. Estas comprobaciones no requieren cámara ni emisión.

Si tras actualizar el estudio aparece sin animación ni controles funcionales, vuelve a abrirlo desde el lanzador. El lanzador comprueba que el servidor entrega los módulos importados por el estudio. Un servidor anterior puede responder a `/healthz` y devolver 404 para un módulo nuevo. Si el lanzador abre el puerto alternativo, el navegador puede mostrar otros ajustes porque el almacenamiento depende del puerto. Para recuperar el origen habitual, fuera de una producción reinicia solo el servidor de Avatar Studio de ese puerto y recarga la ventana. No borres el perfil.

## Vista previa y tamaño

El panel **Avatar** reúne el selector **Character**, el tamaño y los controles de cámara y micrófono junto a la vista previa. Arrastra al personaje para moverlo o tira de una esquina o un borde para cambiar su tamaño sin deformarlo. **Avatar size** permite ajustar del 25 % al 200 %. Al ampliar puedes dejar partes del personaje fuera del encuadre. **Reset size** vuelve al 100 % y conserva la posición. **Undo** deshace el ajuste. Cada personaje recuerda su tamaño.

En **Scene widgets**, pulsa **+** en **Cheems** para añadir una ilustración del perro detrás del personaje. Puedes moverla, redimensionarla y cambiar su capa. Si el personaje la tapa, elígela en **Selected layer**.

### Gatos y orientación · sesión 7

En **Scene widgets** añade **Cat 1** y **Cat 2** con **+**. Cada gato gris y blanco de ojos verdes tiene su propio parpadeo y movimiento de cola. Ambos asienten con la señal musical del enlace. Usa el lápiz para ajustar el tamaño, arrastra el cuerpo para moverlo o los bordes para redimensionar y usa la papelera para retirarlo. **Open live controls** permite mostrar y ocultar cada uno conservando sus ajustes.

Selecciona una capa gráfica en **Selected layer** y pulsa **↔ Izq. / der.** para cambiar hacia dónde mira con las patas en el suelo. **↕ Vertical** invierte el eje vertical por separado. **Undo** restaura el cambio de capa. Los controles se aplican al avatar y decorados gráficos. Texto, noticias, contador, temporizador y ruleta mantienen la lectura original. En **Accessories** cada pieza tiene sus propios espejos. Los presets nuevos también guardan la orientación de las capas de la escena activa. Los antiguos conservan la orientación actual de esas capas.

[Vista del estudio](comparativas/cats-studio.png) · [Recepción horizontal](comparativas/cats-landscape.png) · [Recepción vertical](comparativas/cats-portrait.png)

Verificado en Edge con Node 24 y Playwright (PLAYWRIGHT_PATH si no está instalado en el proyecto) desde apps/avatar-screen. Pasaron `node --test accessories.test.mjs likes.test.mjs`, `node preview.test.mjs` y `node cats.test.mjs`. Con PREVIEW_DIR=comparativas la última guarda imágenes. Se usó un perfil temporal y un receptor WebRTC local, sin cámara, micrófono ni emisión real. Con el enlace directo también puedes mostrar los gatos y voltear las capas desde [Avatar Control Center](../broadcast/README.md#neon-sign-y-control-de-capas).

**Studio full screen** amplía el editor. Para ver solo la escena, abre **Open avatar window** y haz doble clic sobre el avatar o en una zona libre. Si la pantalla tiene otra proporción, **Avatar Capture** prolonga los bordes con un fondo difuminado en pantalla completa. La escena conserva su proporción y la señal enviada a Broadcast conserva el formato seleccionado.

Desde la raíz, ejecuta `node apps/avatar-screen/preview.test.mjs` con Edge y Playwright disponibles (o define `PLAYWRIGHT_PATH` con la ruta del módulo). La prueba usa un perfil temporal sin cámara ni micrófono y comprueba tamaño, deshacer, persistencia y pantalla completa en 16:9, 4:3 y 9:16. No mide el rendimiento de OBS ni el de una pantalla física.

## Accesorios y presets

Pulsa **Accessories** al lado de **Avatar**. El panel muestra el personaje que estás editando. Selecciona una pieza en **Accessory** y marca **Visible**. La marca ✓ en la lista identifica todas las piezas activas. Hay alas, aureola, gafas, gorro y barba de Santa, cuernos, moretones, angelitos en órbita y dos acompañantes.

- **Position X / Y** desplaza la pieza desde su anclaje, **Scale** cambia su tamaño y **Rotation** gira en grados. El ajuste sigue al personaje al cambiar de formato o tamaño.
- **Animated** controla el movimiento propio. Si lo desmarcas, la pieza sigue unida al avatar. **Layer** elige delante o detrás del personaje. Una pieza pequeña detrás del rostro puede quedar oculta. **Reset accessory** devuelve solo esa pieza a sus valores iniciales.
- Escribe un nombre y pulsa **Save preset** para guardar el conjunto completo. Selecciona un nombre y pulsa **Apply** para recuperarlo. Para actualizarlo, guarda con el mismo nombre y confirma. **Delete** borra el preset tras confirmar y conserva el aspecto actual.

Cada personaje recuerda sus últimos ajustes y sus presets en este perfil del navegador, incluso con **Keep scene when changing character** activo. El fondo, los widgets y el simulador de likes se gestionan aparte. En Celestial, los controles rápidos de alas y aureola de Avatar Studio y Broadcast cambian la misma visibilidad que el editor.

### Accesorios con efectos de sonido

En **Broadcast → Sonidos y música → Soundboard**, elige **Accesorio** y **Duración (s)** junto a la reacción. Por ejemplo, combina Celebrar con gafas durante tres segundos. Los sonidos anteriores empiezan sin accesorio. La asociación se guarda con el sonido. La posición, tamaño, giro y capa siguen los ajustes del personaje y la forma activa en **Accessories**.

Con Avatar Capture conectado directamente, **Probar en privado** reproduce el audio local y muestra la pieza en la vista previa de Avatar Studio. No activa la reacción ni añade la prueba a la ventana de captura o al enlace directo. Si compartes el escritorio entero, la vista previa será visible.

**Reproducir** o el atajo inicia el accesorio durante 0,1 a 60 segundos, aunque el audio termine antes. Repetir reinicia el plazo y en bucle la segunda pulsación lo detiene. Varios sonidos pueden compartir una pieza. **Detener sonidos** cancela los accesorios temporales. Cambiar de personaje o forma o aplicar un preset los elimina. Los cambios manuales de visibilidad prevalecen y los presets guardan solo los ajustes del editor.

**Verificación local de la sesión 9 y alertas**. Desde la raíz con Node 24, Playwright y Edge, ejecuta `node --test apps/broadcast/tests/*.test.mjs apps/avatar-screen/accessories.test.mjs apps/avatar-screen/likes.test.mjs`, `node apps/avatar-screen/preview.test.mjs`, `node apps/broadcast/tests/avatar-browser.mjs` y `node apps/broadcast/tests/direct-avatar-browser.mjs`. Se comprobaron 150 pruebas de lógica, persistencia, enlace de avatar en ambos formatos y eventos sintéticos. La selección de audio en programa retenido se verificó con capas simuladas. Quedan fuera la escucha en altavoces, el registro físico del atajo y las emisiones reales.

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

Selecciona el personaje y añade fotos o clips locales con **Add images or B-roll**. Puedes mezclar imágenes y videos compatibles con tu navegador, como MP4 y WebM. Los videos se reproducen en bucle y en silencio para dejar libre el audio de la sesión. Al reiniciar, el último fotograma se funde con el comienzo del clip. El fundido entre fondos dura 900 ms y espera a que el siguiente vídeo tenga imagen. En clips cortos, el fundido del bucle dura como máximo un cuarto del clip. Ajusta **Zoom** y arrastra la vista previa con **Alt** presionado para encuadrar cada fondo.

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

- **Neon Sign 1** y **Neon Sign 2** añaden rótulos luminosos independientes. Pulsa **+** para editar, mueve y escala cada uno en la vista previa. [Ejemplo y ajustes compartidos con Broadcast](../broadcast/README.md#neon-sign-y-control-de-capas).

- **Retro TV** añade un televisor de tubo visto desde atrás. La pantalla mira hacia el avatar y el resplandor azul sale por ese lado. Agrégalo desde **Scene widgets** y arrástralo al lado que prefieras.
- **Countdown timer** permite definir la duración, iniciar, pausar, reanudar y reiniciar la cuenta regresiva.
- **Spin wheel** permite escribir hasta diez opciones, girar la ruleta y mostrar la opción que salió.
- **Counter** permite añadir una etiqueta, subir o bajar el conteo o volver a cero.

Añade **News ticker** desde su tarjeta y usa el lápiz para escribir un mensaje por línea. Puedes mover la barra dentro de la escena y arrastrar sus bordes para cambiar el ancho y el alto. En sus ajustes también puedes cambiar la velocidad, dirección, tamaño de texto y colores. Usa **Pause scrolling** para detener el texto en su posición actual. Al usar el ancho completo, la barra se mueve solo en vertical.

## Usar en MasterRec Broadcast

### Transformaciones · sesiones 12 y 14

En **Avatar → Transformations**, elige una secuencia o usa **New** o **Duplicate**. Las nuevas y las copias empiezan activadas. Se recuerda la última secuencia seleccionada y se respetan las desactivaciones guardadas. En **Edit sequence** define nombre, plataforma, evento, unidad y prioridad entera. Añade fases con **+ Phase**, elige una forma y ajusta **Aura**, **Particles** y **Lightning**. Las flechas de fase mueven la apariencia y sus efectos entre metas. Las metas se mantienen en orden creciente y deben ser enteros positivos. Pulsa **Save settings** antes de cambiar de secuencia. Cambiar plataforma, evento o unidad empieza una cuenta nueva.

El enlace con Broadcast arranca automáticamente y muestra el total exacto de TikTok cuando está disponible. Elige **Transformation mode → Ninguna** para mantener el avatar base mientras las secuencias habilitadas siguen contando. Esta elección afecta a todas las secuencias y se recuerda al recargar. Vuelve a **Automatic** para aplicar las metas alcanzadas o elige una forma manual.

**Enabled** activa o desactiva la secuencia. Las flechas de la lista cambian el orden. **Delete** pide confirmación y conserva al menos una secuencia. Estas tres acciones se guardan inmediatamente. Las secuencias habilitadas avanzan a la vez. Una selección manual, incluida la base, tiene preferencia. Entre dos manuales o dos automáticas que han alcanzado alguna meta gana la prioridad más alta y, en empate, la primera de la lista. **On screen** indica la ganadora. La cifra y la próxima meta corresponden a la seleccionada. El reinicio solo afecta a esa secuencia, toma como referencia su último total recibido y devuelve el control a automático.

En **Avatar Control Center → Transformaciones** de Broadcast puedes seleccionar, activar, simular, fijar una fase o reiniciar con cualquier personaje enlazado. Edita las definiciones en Avatar Studio. Ejemplo para dos secuencias activas con tres fases cada una.

| Plataforma | Evento | Unidad | Metas | Prioridad |
| --- | --- | --- | --- | --- |
| TikTok | Likes | likes | 1.000, 5.000, 10.000 | 1 |
| TikTok | Gifts | coins | 100, 500, 1.000 | 2 |

La plantilla original conserva las cinco metas de 100, 500, 1.000, 2.500 y 5.000 likes o los valores guardados anteriormente.

Cambiar de personaje conserva el contador, la fase y el modo manual. Celestial mantiene su pelo, color y accesorios por forma. Los demás usan la iluminación, las partículas y los rayos de la fase alrededor de su silueta y conservan sus accesorios habituales. Si apagas los tres efectos, en esos personajes solo verás cambiar el indicador.

En **Automatic · likes**, prueba **+99**, **+1** y **+1**. La primera transformación aparece una vez. **+1k** suma 1000 y salta directamente a la última meta alcanzada. El contador muestra la siguiente meta o la última si ya se completaron todas. **Manual** fija una forma, incluida la base, mientras se siguen sumando likes. **Transform** es un acceso rápido a la primera forma. Volver a automático recalcula la forma con el total actual. **Reset likes** vuelve a cero y al modo automático. El simulador es local.

Para preparar accesorios independientes en Celestial, elige una forma manual y abre **Accessories**. La primera vez se copia el conjunto base. Edita o aplica un preset a la forma activa. Los presets de Celestial están disponibles para todas sus formas. Recargar Avatar Studio reinicia el contador y el modo, pero conserva los accesorios, metas y efectos en el perfil local.

#### API para las sesiones 14 y 15

- `transformations(studioSequences(storage))` crea el motor local. Cada definición tiene `id`, `name`, `event` y `phases`. Cada fase incluye una clave de apariencia `form` y un `goal` entero positivo estrictamente creciente. Por ejemplo, `engine.put({ id: "tips", name: "Monedas", event: "coins", phases: [{ goal: 100, form: "gold" }] }, performance.now())` crea o actualiza una secuencia y recalcula su fase.
- `engine.input("tips", { event: "coins", total: 125 }, now)` recibe totales acumulados por ID. Ignora eventos de otro tipo y evita retrocesos o repeticiones. La fuente debe validar los eventos y convertir incrementos en totales. `engine.receive(platform, event, session, total, now)` distribuye las lecturas a las secuencias activas compatibles. `engine.winner(order)` decide la apariencia.
- `engine.dispatch(id, action, now)` acepta `form:0` para la base, `form:1` en adelante para fijar una fase, `transform`, `auto`, `reset` y `rebase`. Estos dos últimos ponen el contador a cero. Solo `rebase` conserva la selección manual. Usa el mismo reloj de `performance.now()` que el dibujo.
- `engine.read(id)` devuelve una copia con `total`, `phase`, `manual`, `startedAt`, `current` y `nextGoal` (null al completar). Para añadir diseños, resuelve `current.form` en la presentación de Studio y dibuja en `scene.mjs`. Una apariencia desconocida usa el aura común. El motor desconoce personajes y paletas.
- `engine.save(storage, ids)` guarda la biblioteca ordenada en `avatar-studio-transformations-v1` con versión interna 2. Lee también listas anteriores y recupera las cinco filas de `avatar-studio-power-v1` en la primera migración. La clave antigua permanece intacta. La recarga recupera definiciones, orden y activación. Los contadores empiezan en automático y se actualizan con los totales disponibles. Las simulaciones, los modos manuales y las referencias de reinicio duran hasta recargar.

**Verificación de la sesión 12**. Desde `apps/avatar-screen`, con Node 24, Edge y Playwright mediante `PLAYWRIGHT_PATH`, pasaron `node --test accessories.test.mjs likes.test.mjs transformations.test.mjs` (14 pruebas), `node preview.test.mjs` (seis personajes en horizontal y vertical, cambio de personaje, presets y recarga), `node ../broadcast/tests/avatar-browser.mjs` (enlace en ambos formatos) y `node ../broadcast/tests/direct-avatar-browser.mjs` (likes, reinicio, reconexión y cambio de sala). Se usaron perfiles temporales y datos sintéticos, sin dispositivos físicos ni emisión real.

**Verificación de la sesión 14**. Desde la raíz, con Node 24, Edge, Playwright mediante `PLAYWRIGHT_PATH`, perfiles temporales y entradas sintéticas, sin canales reales ni dispositivos físicos.

- Pasaron las 35 pruebas de `node --test apps/avatar-screen/likes.test.mjs apps/avatar-screen/transformations.test.mjs apps/avatar-screen/accessories.test.mjs apps/broadcast/tests/tab-focus.test.mjs apps/broadcast/tests/tiktok-direct.test.mjs apps/broadcast/tests/tiktok-gifts.test.mjs` y `git diff --check`.
- Pasaron `node apps/avatar-screen/preview.test.mjs` (seis personajes en ambos formatos), `node apps/broadcast/tests/direct-avatar-browser.mjs` (likes y monedas concurrentes, racha duplicada, empate, reinicios, reconexión, cambio de sala, copia, eliminación y recarga), `node apps/broadcast/tests/avatar-browser.mjs --controls-only` (panel remoto con cambio de personaje y secuencia) y `node apps/broadcast/tests/direction-browser.mjs` (horizontal, vertical, ambas grabaciones y salida retenida).
- Queda pendiente la cadencia WebRTC de `node apps/broadcast/tests/avatar-browser.mjs`. El primer ensayo dio 29,5 fps horizontales y 25,7 verticales con limitación de CPU en vertical. Otras dos ejecuciones se detuvieron en horizontal con 26,3 y 26,9 fps. El mínimo sigue en 28 fps decodificados. Sin medición comparativa previa en estas condiciones no se puede atribuir la causa a este cambio. Las pruebas funcionales no acreditan la cadencia.

### Fuentes de Broadcast

Avatar Studio consulta cada segundo el enlace local de Broadcast al arrancar. Solo usa conexiones que ya hayas autorizado. No abre canales ni pide claves. Desmarca **Broadcast · TikTok & Kick** para simular sin entradas. TikFinity y Broadcast son alternativas excluyentes. Los cortes conservan la última lectura. Al reconectar a la misma sesión se aplica el mayor total recibido desde el reinicio. La primera lectura de otra sesión empieza una referencia nueva.

- **TikTok** usa likes exactos de la conexión directa o del lector vinculado. Las estimaciones solo se muestran. Las monedas proceden de regalos recibidos por la conexión directa con precio verificado en el catálogo de la sala. Cuenta el cierre de cada racha y admite precios tardíos. El saldo cubre lo observado por Broadcast en la sala y dura en memoria. No equivale a dinero ni a diamantes.
- **Kick** aporta mensajes de chat mediante la extensión vinculada. Se cuenta cada mensaje no vacío entregado por el lector. El enlace solo envía el total y un identificador de sesión. No hay historial recuperable durante un corte ni identificación estable de cada mensaje. El lector actual no confirma likes, regalos, suscripciones ni pagos.
- **Payment** exige moneda explícita (EUR, USD o GBP). Ninguna conexión actual proporciona importes verificados. Se indica que la fuente no está disponible y solo se puede simular. Nunca se extraen importes del chat.

### Likes de TikFinity (opcional)

Con [TikFinity Desktop](https://tikfinity.zerody.one/tiktok/dev) abierto en el mismo equipo, marca **TikFinity** con cualquier personaje. El interruptor empieza apagado. **Connected** indica que se abrió el WebSocket local en `ws://localhost:21213/`. La recepción de likes depende de la fuente configurada en TikFinity. Avatar Studio solo escucha y no inicia una emisión. Broadcast recibe el estado desde Avatar Studio.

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
### Sesión 15 · Formas de Buñuelo

En **Edit sequence · goals & effects**, elige una forma para cada fase y pulsa **Save settings**. Después de Azul aparecen Kaiyoken x5 y x10 (aura roja de intensidad creciente), SS3 (melena dorada), SS Ego (violeta) y Ultra Instinct (plateado con destellos). Las secuencias guardadas mantienen el orden y los objetivos. Para probar una fase usa **Transformation mode** en manual o vuelve a automático y suma eventos en el simulador. Los tres Buñuelos llevan el cabello de la forma elegida cuando corresponde. Los demás personajes conservan su silueta y reciben los efectos de la fase. El Celestial recuerda sus accesorios por forma.

[Comparativa de las seis apariencias en cuatro personajes](comparativas/formas.png)

Desde `apps/avatar-screen`, con Node 24 y Playwright en `PLAYWRIGHT_PATH`, ejecuta `node --test accessories.test.mjs likes.test.mjs transformations.test.mjs` (16 pruebas), `node preview.test.mjs` y `node forms-browser.mjs`. La última prueba regenera la hoja, comprueba editor, simulador, manual y persistencia, y verifica movimiento con gafas y bordes en 640×360 y 360×640 con encuadre predeterminado. En Edge con perfil temporal, la mediana y el p95 en ms por dibujo de Celestial a 640×360 fueron 2,8/4,2 sin efectos, 3,0/5,4 con partículas y 3,1/4,4 con todos los efectos (120 muestras por grupo, canvas con lectura de píxel). Son medidas locales con movimiento sintético. Quedan fuera la cámara física, la codificación y la cadencia de un directo.
