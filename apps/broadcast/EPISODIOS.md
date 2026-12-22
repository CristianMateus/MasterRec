# MasterRec Broadcast 1.7 · Episodios

## Seis fases del flujo de producción

1. **Añadir contenido** reúne imágenes, videos, presentaciones, ventanas, música, texto, cintas y herramientas del directo. Arrastra o pega imágenes sobre la vista privada. Elige una capa para editar sus propiedades. Las flechas y el arrastre cambian el orden.
2. **Alcance**. Cada elemento nuevo se retira al terminar el segmento. Con **Mantener durante el episodio** persiste desde su primera aparición. En otro segmento puedes ocultarlo o editar una copia local. Las capas de escena existentes siguen en **Capas compartidas de la escena**. Aplicar allí una posición a la escena afecta a sus demás usos.
3. **Vista privada**. Selecciona 16:9 o 9:16 para mover y redimensionar por separado. Deshacer y rehacer afectan al contenido del segmento durante esta sesión. Para enviar una edición a un segmento pendiente ya preparado pulsa **Actualizar en presentador**. Las ediciones ordinarias de la escaleta dejan intacta la copia preparada.
4. **Plantillas y última hora**. Usa Noticia, Opinión, Reacción, Análisis, Interacción, Descanso o Personalizado. Guarda tus plantillas en el episodio. La cuenta atrás usa el tiempo del segmento. Última hora inserta una noticia después del segmento actual. Revisa el titular público y mantén las notas en el guion privado.
5. **Presentación**. Elige avance manual con flechas o automático. Puedes saltar a un recurso, cambiar orden y duración, esperar al final de un video y ajustar el volumen. Usa corte, fundido o deslizamiento. El último recurso se mantiene por defecto. Puedes ocultarlo, repetir o avanzar de segmento automáticamente. Si varias presentaciones piden avanzar, la primera en terminar da paso. Se intenta precargar el primer archivo visual del segmento siguiente.
6. **Verificar, ensayar y dirigir**. La revisión indica referencias ausentes y capturas por reconectar. La preparación muestra avisos sin cambiar el programa. Ensayar abre reproductores privados, inicialmente silenciados. Usa auriculares y evita capturar el audio del escritorio al escuchar el ensayo. Ver próxima permite revisar el siguiente paso. El presentador controla visibilidad, reproducción y avance. La biblioteca cuenta segmentos distintos presentados desde el último inicio o reinicio.

El ensayo aproxima transiciones, puede mostrar marcadores para fuentes externas y no ejecuta acciones externas de emisión. La música del segmento puede mezclarse con la de escena. Para evitar superponer pistas, pausa la de escena en sus controles compartidos.

## Compatibilidad y recuperación

Cada recurso de una presentación puede tener un **Título en pantalla** de hasta 120 caracteres. Aparece en la parte inferior del encuadre del recurso y lo acompaña al reordenarlo. El título del segmento se controla por separado. En la presentación compartida de escena se configura por paso. Las plantillas guardadas se pueden eliminar sin modificar segmentos que ya las usaron.

Las confirmaciones se muestran dentro de Broadcast. Usa **Cancelar** o Escape para conservar el elemento. Los botones × de las fuentes, capas y archivos permiten quitar el elemento de su lista sin borrar el archivo original.

Broadcast conserva la biblioteca del perfil y guarda una copia del proyecto anterior en IndexedDB bajo `before-1.7` antes de normalizarlo. **Episodios → Recuperación** añade copias de sus episodios sin reemplazar los actuales. No restaura archivos eliminados, conexiones de captura ni escenas borradas. Mantén el mismo perfil y dirección local. Exportar guion sigue siendo una opción de intercambio de texto y tiempos, sin recursos locales.

## Verificación de 1.7

Desde la raíz, con Node 24, Edge y Playwright, ejecuta `node --test apps/broadcast/tests/*.test.mjs` y `node apps/broadcast/tests/episode-production-browser.mjs`. Repite con los scripts `episodes-browser.mjs`, `workspace-browser.mjs`, `avatar-browser.mjs`, `tab-focus-browser.mjs`, `direction-browser.mjs` y `recording-browser.mjs` del mismo directorio. La grabación requiere FFmpeg. Para comprobar la ventana vertical por separado usa `node apps/broadcast/tests/vertical-window.mjs` con la ruta del medidor en `WGC_PROBE`. Los perfiles temporales y las fuentes sintéticas no validan el equipo físico del usuario, una emisión real ni la carga simultánea de un juego.

## Preparar segmentos y dar paso

1. En **Escaleta**, pulsa **Añadir segmento**. Escribe el nombre y la descripción. La intro empieza desactivada. El nombre identifica la tarjeta y el título opcional aparece en el presentador privado. El subtítulo del segmento tiene prioridad al mostrar Potaje News en ese paso.
2. Usa minutos y segundos, elige un tiempo de la lista o ajusta con los botones de 15 segundos y un minuto. **Duplicar segmento** crea una copia junto al original. Con **Seleccionar varios**, marca tarjetas y aplica una duración, elimina con confirmación, mueve o clona en un episodio de destino. Las copias conservan la escena y apuntan a la misma biblioteca.
3. En **Música y widgets al dar paso**, elige una pista de la biblioteca, añade un audio local o selecciona pausar. **Voz del micrófono** aplica un efecto al micrófono principal ya conectado. Elige **Natural** al volver a tu voz habitual. Mantener conserva el estado anterior. El efecto afecta al micrófono compartido por las salidas.
4. Añade un widget o despliega uno de la escena. Define mostrar, ocultar o mantener, con posición y tamaño opcionales en porcentajes comunes a ambos formatos. Para la cinta puedes definir mensajes, dirección, velocidad y estilo. Un widget nuevo permanece oculto hasta dar paso. Para ocultarlo después, elige **Ocultar** en el segmento siguiente. Los ajustes específicos de herramientas como ruletas y encuestas siguen en Stream Tools.
5. En **Multimedia**, arrastra imágenes al recuadro o haz clic en él y pega con Ctrl+V. Se guardan en la biblioteca local. Para una secuencia usa **+ Multimedia Presenter**. También puedes elegir **Usar Multimedia Presenter** en un widget con un recurso. Las secuencias antiguas se abren en modo manual.
6. En **Ampliar vista**, arrastra el recurso, ajusta los bordes, recorta con Alt o mueve con flechas en incrementos de 0,1 % y con Mayús en incrementos de 1 %. Ctrl + rueda amplía y el botón central desplaza la vista. **Aplicar a escena** comparte el encuadre con los demás segmentos de esa escena.
7. **Preparar** crea una copia de la escaleta. **Comenzar** reinicia el recorrido de la cinta de noticias. Si un paso sin escena explícita usa widgets de otra escena, se busca la escena que contiene sus referencias. Si se ha eliminado el recurso, corrige su asignación antes de preparar de nuevo.
8. En **Guion**, activa el teleprompter, ajusta la velocidad y pulsa **A+** para ampliar la letra. Al pausar el reloj se pausa la lectura. El guion permanece fuera de la grabación. **Reiniciar episodio** pide confirmación antes de volver al primer segmento, su reloj y la cinta.

Desde la raíz, con Node 24, Playwright y Edge, ejecuta `node --test apps/broadcast/tests/*.test.mjs` y los scripts `node apps/broadcast/tests/episodes-browser.mjs`, `node apps/broadcast/tests/avatar-browser.mjs`, `node apps/broadcast/tests/tab-focus-browser.mjs`, `node apps/broadcast/tests/workspace-browser.mjs` y `node apps/broadcast/tests/direction-browser.mjs`. Se usan perfiles temporales y fuentes simuladas. Se comprueba la selección del efecto de voz. La calidad acústica con un micrófono físico y la entrega a plataformas requieren pruebas aparte.

## Titular de noticia o segmento

En **Datos del segmento** escribe **Título de noticia o segmento**. **Solo guion** lo mantiene privado, también en episodios anteriores. Elige **Noticia** para el rótulo rojo o **Segmento** para el verde. Si el título está vacío, se muestra el nombre del segmento. Revisa la vista horizontal y vertical antes de preparar. La descripción y el guion permanecen privados.

Al dar paso, el título se sitúa sobre la cinta de noticias. Si hay intro, esta se dibuja por encima. En **Guion**, pulsa **Ocultar rótulo** o **Mostrar rótulo** sin cambiar el tiempo ni la multimedia. El siguiente segmento usa su propio ajuste. La salida que retiene otro programa conserva su rótulo.

## Multimedia Presenter

En un segmento, añade archivos juntos o de uno en uno. El selector **Añadir paso** incorpora un recurso de la lista del widget. Pulsa el nombre o la miniatura para revisarlo en privado, usa ↑ y ↓ para ordenar y × para quitarlo de la presentación. El archivo sigue en la biblioteca.

En **Manual**, usa las flechas del panel **Guion** o las teclas ← y →. Si tienes varias presentaciones, el teclado controla la última que manejaste con los botones. Los campos de texto y los controles de encuadre conservan sus teclas. **Anterior** y **Siguiente** cambian de segmento directamente.

En **Automático**, elige de 1 a 3600 segundos por recurso. El valor inicial es 5 segundos. El intervalo también se aplica a videos. Puedes pausar cada lista por separado. Pausar el reloj del segmento detiene el avance de todas las listas. Al llegar al último recurso la imagen se mantiene y el episodio espera tu decisión. Los botones de reproducción de video controlan el video independientemente del avance.

## Grabación y guion

Arrastra cada tarjeta de la escaleta hasta la posición que quieres o usa Subir y Bajar. El guion, los archivos, el personaje y la transición viajan con el segmento. Una escaleta ya preparada conserva su orden hasta que vuelvas a prepararla.

En **Estilo del episodio**, elige la transición habitual, por ejemplo **Corte directo** o **Fundido**. En **Entrada del segmento**, elige una excepción o deja que herede la del episodio. Si el episodio usa la entrada de la escena y esta usa el ajuste de Realización, se aplica el estilo global. Solo se realiza la transición al cambiar de escena. **Probar transición** ensaya el efecto con la imagen actual en un lienzo privado.

La opción de grabación controla cada inicio de grabación, incluso si preparas el episodio sin dar paso a ningún segmento. **Mostrar Potaje News al dar paso** sirve para abrir una sección durante la emisión aunque no se inicie ninguna grabación. Los ajustes de intro y transición se incluyen al exportar el guion.

En la barra superior, **Cuenta atrás · 5 s** está activa por defecto y recuerda tu elección en este equipo. Si pulsas ambas salidas y alguna graba, las dos esperan la misma cuenta. Cancela con el botón de inicio durante la cuenta. Una emisión sin grabación y la cámara virtual arrancan como antes. El indicador rojo **● REC** aparece debajo de cada vista mientras su grabador está activo. La cuenta y REC solo se ven en el editor.

Si al avanzar falta una captura, usa **Guion → Reconectar**, elige la ventana o pestaña y comprueba **Vista privada**. Pulsa **Reintentar** para realizar el cambio pendiente. Elegir la ventana mantiene el segmento actual en programa.

Abre **Episodios → Grabación y guion**. Puedes elegir una carpeta local existente o pegar la ruta absoluta. Deja el campo vacío para usar la carpeta predeterminada de Broadcast. El nombre se toma del título salvo que escribas otro. Comprueba los nombres previstos y pulsa **Preparar** antes de iniciar la grabación. Abrir un episodio para editarlo no lo activa.

Con el título «Mi episodio» se generan `Mi episodio_horizontal_raw.mkv` y `Mi episodio_vertical_raw.mkv` para las salidas que grabes. Si el nombre ya existe, se añade un número por formato, por ejemplo `Mi episodio (2)_vertical_raw.mkv`. La ruta queda fijada al iniciar cada salida. Sin episodio preparado se usa la fecha y un identificador. Si la carpeta configurada no está disponible, corrige la ruta antes de volver a grabar.

El perfil local conserva los episodios. **Exportar guion** guarda un archivo privado `.masterrec-episode.json` con los textos, los tiempos y las prioridades. **Importar guion** crea un episodio independiente. Vuelve a asignar las escenas y los medios en el equipo de destino. El guion no incluye capturas, claves ni rutas.

En **Multimedia → + Archivos** y **Fuentes → Archivo de imagen, video o audio**, vuelve a seleccionar los videos antiguos que no se abrían. Si el navegador no decodifica el primer fotograma, Broadcast intenta crear una copia MP4 local con FFmpeg. Conserva el original. La conversión procesa un archivo a la vez, de hasta 8 GiB, y requiere espacio temporal. El límite de conversión no afecta a videos compatibles.

Desde la raíz, usa Node 24 con Edge y Playwright para ejecutar `node apps/broadcast/tests/recording-browser.mjs`. El ensayo usa un perfil temporal, grabación local y video sintético. No comprueba el selector nativo de Windows, dispositivos físicos ni emisiones externas.

## Plan de trabajo

La ampliación de segmentos se organizó en tres partes. Primero se conservan las referencias a escenas, widgets y recursos al editar o copiar la escaleta. Después se aplican las acciones de cada segmento al dar paso y se avanza la multimedia sin reiniciar el reloj. Finalmente se comprueban la recuperación del proyecto, el guion privado y la continuidad de ambas salidas. Los campos nuevos son opcionales para abrir proyectos anteriores.

| Fase | Alcance | Estado |
| --- | --- | --- |
| 1 | Entrada por escena, herencia global y selección por segmento | Implementada |
| 2 | Biblioteca local, escaleta editable, guion, objetivos, plantilla de reacción y presentación manual con avisos | Implementada |
| 3a | Multimedia por segmento, archivos, captura de pestaña o ventana, previa privada y ocultación por widget | Implementada |
| 3b | Navegador dedicado, precarga automática del próximo segmento y atajo de emergencia global | Pendiente |
| 4 | Atajos, automatización opcional, control de reproducción, anotaciones, encuadres, audio y ritmo acumulado | Pendiente |
| 5 | Series, plantillas personalizadas, estados, ensayos, comprobación de recursos, tomas, historial, estadísticas y marcadores para Potaje | Pendiente |

## Preparar un episodio

1. En **Realización → Escenas**, selecciona una escena y configura su **Entrada**. Seleccionar una escena cambia el programa. Hazlo antes de grabar. **Probar entrada** simula el efecto en privado. Una copia de escena hereda su ajuste inicial.
2. Abre **Episodios**. Crea un episodio, duplica uno existente o empieza con la plantilla de 15 minutos. Ponle nombre, describe el objetivo y fija el tiempo total en minutos.
3. Selecciona un segmento y escribe el guion. Indica su duración en minutos y segundos, por ejemplo 02:30. Un número entero representa minutos. El aviso se expresa en segundos. El total planificado se compara con el objetivo al editar. La prioridad es una referencia editorial.
4. Elige una escena o **Mantener escena** para cambiar solo las notas. Al entrar en una escena distinta se usa la entrada del segmento, la de la escena o la global, en ese orden. **Usar global** en un segmento omite la entrada personalizada de la escena. El stinger utiliza el WebM y el punto de corte configurados en el control global. Los segmentos consecutivos en la misma escena conservan las capturas.
5. Usa **Subir**, **Bajar**, **Duplicar** y **Quitar** para ajustar la escaleta. El proyecto guarda los cambios en el perfil local junto a las escenas. El guion queda fuera de la composición. Evita capturar el escritorio o la ventana de control donde lo estás leyendo.

**Sin objetivo de tiempo** elimina la comparación con el total del episodio. Los tiempos ya escritos se conservan. Los nuevos segmentos de un episodio abierto nacen sin límite. Marca **Sin límite** en cualquier segmento existente para ver solo el tiempo transcurrido, sin barra ni avisos. Desmarca la opción para recuperar su duración.

## Multimedia desde un segmento

1. Abre un episodio existente y elige la escena del primer segmento. Con **Mantener escena**, el editor usa la última escena explícita de la escaleta o la actual si todavía no hay ninguna. Para empezar a mitad del programa, indica la escena de ese segmento si necesita un widget concreto.
2. En **Multimedia**, pulsa **+ Widget** una vez por recuadro. También puedes crearlo en **Realización → Escenas** o **Fuentes → Añadir fuente → Multimedia**.
3. Selecciona el widget y el formato en **Vista privada**. Arrastra la imagen para moverla, incluso si ocupa todo el ancho. Los ocho tiradores siguen el contenido visible. Con **Encajar** se mantiene la proporción. Mantén **Mayús** para estirar. La miniatura muestra fotogramas de referencia y rótulos para capas sin imagen disponible.
4. Pulsa **+ Archivos** para importar imágenes o videos locales. Puedes elegir varios. El primero se asigna al segmento y los demás quedan disponibles en el menú del widget. Usa **Vista privada** antes de presentar. Para un video local elige reproducción inmediata o inicio en pausa.
5. En el siguiente segmento usa **Mantener escena** y elige otro recurso en el mismo widget. Puedes mantener, ocultar y silenciar, pausar o reanudar. El fundido de 400 ms entre archivos solo afecta al recuadro. Al cambiar de escena manda la transición de escena. Cada widget admite una instrucción independiente. La visibilidad y la inclusión por formato se respetan.
6. Si prefieres improvisar, selecciona la capa en **Fuentes** y usa **Mostrar**, **Anterior** o **Siguiente**. Al volver a abrir Broadcast, la lista permanece guardada y empieza sin mostrar contenido hasta que lo elijas o ejecutes un segmento.

**Ventanas y pestañas.** Usa **+ Ventana o pestaña** y elige una superficie concreta. La captura sigue todo lo que aparezca en esa superficie. Usa una pestaña separada, revisa la vista privada y evita capturar los controles de Broadcast. La reproducción de una web se controla en la propia página. El audio depende de lo que comparta el navegador. **Ocultar y silenciar** retira la imagen y el audio del widget. **Desconectar** también termina la captura. Tras recargar, usa **Reconectar**. El perfil conserva una referencia local, sin guardar el contenido de la captura.

**Extensión.** El planificador registra módulos con editor, preparación y controles de presentación. Cada módulo resuelve sus recursos antes del cambio, aplica las acciones al entrar y libera lo que no se usó. Multimedia guarda una lista de identificadores en la capa y una instrucción por identificador de widget en el segmento. Duplicar una escena crea widgets independientes para proteger las salidas retenidas. Los archivos se reutilizan desde la biblioteca local.

### Traer al frente un video del navegador

La captura por sí sola no permite recuperar el foco al avanzar. La [extensión local](tab-extension/) es opcional. Se instala en el perfil de Edge o Chrome donde tienes los videos. La aplicación de Broadcast puede seguir en su propio perfil.

1. Abre `edge://extensions` o `chrome://extensions`, activa el modo de desarrollador y usa **Cargar descomprimida** o **Cargar sin empaquetar**. Selecciona la carpeta `apps/broadcast/tab-extension` del repositorio. Fija **MasterRec · Enfocar pestaña** en la barra del navegador.
2. Deja la ventana de los videos en el monitor derecho. En el segmento, elige una captura conectada en Multimedia. Usa **Vincular pestaña → Copiar código**.
3. Antes de poner el video en pantalla completa, abre la extensión en la pestaña exacta que compartiste. Pega el código y pulsa **Vincular esta pestaña**. Es de un solo uso y caduca a los 90 segundos. Si se agota, cancela y vuelve a vincular.
4. Comprueba **Ir a pestaña** antes de grabar. Broadcast confía en tu asociación manual. Si capturas una ventana, se verá todo lo que aparezca en ella. Dedica esa ventana a los videos de la reacción. Nunca cambies de pestaña en una ventana al aire si el contenido no debe verse.
5. Al entrar en el segmento o mostrar el recurso manualmente, se activa la pestaña vinculada en su ventana actual. Si hay varias capturas vinculadas en un paso, solo la primera recibe el foco. No se mueve la ventana, no se inicia la reproducción ni se fuerza la pantalla completa. **Mantener contenido** conserva el foco. La vista previa privada no activa pestañas.

**Desvincular** quita la activación automática y conserva la captura. Si falla la activación, el avance se cancela antes del cambio de escena. Desvincula o vuelve a vincular el recurso y repite el paso. Repite la vinculación si cierras la pestaña, cargas otra página, desconectas la captura o reinicias Broadcast. Los identificadores de pestañas se mantienen dentro del navegador. El proyecto no contiene códigos de enlace ni direcciones de los videos.

Desde la raíz, `node apps/broadcast/tests/tab-focus-browser.mjs` verifica el cambio a una pestaña existente en otro perfil temporal de Edge con la extensión cargada, el puerto local 24885 y una captura simulada. No prueba monitores físicos ni el comportamiento de un reproductor a pantalla completa.

### Encuadre privado

- Pulsa **Recortar** o mantén **Alt** y arrastra un borde o esquina. Pulsa **Recortar** otra vez para mover. Usa **Quitar recorte** para recuperar la imagen completa. Para recortar con los tiradores hace falta una imagen, un video o una captura conectada.
- Usa **Ctrl + rueda** para ampliar y el botón central para desplazar la vista. **Centrar vista** restablece el zoom sin alterar la imagen. **Posición, tamaño y recorte (%)** admite valores exactos.
- Cada formato tiene su propio historial de borrador. Usa las flechas o **Ctrl+Z** y **Ctrl+Y** con la miniatura enfocada. El borrador del widget se mantiene al cambiar de recurso, segmento o formato en esta sesión. **Descartar** restaura los encuadres guardados en ambos formatos.
- Pulsa **Aplicar a escena** para guardar los formatos pendientes antes de cerrar o recargar Broadcast. El encuadre y el recorte se comparten entre los segmentos que usen ese widget. Si la escena está en programa, se actualizará al aplicar. Las transiciones, los marcos y el orden de capas se siguen configurando en el estudio.

### Quitar multimedia

- **Quitar acción** vuelve a **Mantener contenido**. El segmento deja de enviar instrucciones a ese widget y puede seguir viéndose el recurso anterior.
- **Ocultar en este segmento** retira la imagen y el sonido al llegar a ese paso. Elige otro recurso en un paso posterior para volver a mostrarlo.
- **Eliminar de la escena** retira el widget y las acciones asociadas en los episodios. Revisa el número de segmentos afectados antes de confirmar. Los archivos quedan en la biblioteca. Para retirar una capa de una salida retenida, cambia primero la escena de esa salida.

## Presentar

**Preparar desde el inicio** abre una copia de la escaleta en el estudio. Los cambios posteriores de guion y orden se aplican al volver a preparar. **Comenzar** aplica el primer segmento. Inicia la grabación por separado desde las salidas de Broadcast.

**Siguiente** y **Anterior** aplican el segmento y reinician su reloj. El aviso de cierre cambia a ámbar y el exceso a rojo. El avance es manual. **Pausar tiempo** solo congela el reloj. Al cerrar el presentador puedes usar **Continuar** en la biblioteca para regresar al último segmento iniciado, con su reloj a cero. **Finalizar episodio** borra ese punto de retorno. Ninguna de estas acciones detiene las salidas.

## Verificación local

Desde la raíz con Node 24, Edge, Playwright y el FFmpeg local de Broadcast. Si Playwright está fuera del proyecto, define PLAYWRIGHT_PATH con su carpeta.

~~~powershell
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/episodes-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
~~~

La prueba de episodios usa el puerto 24883 y un perfil temporal. Crea imágenes y un WebM sintéticos y simula una pestaña con un lienzo. Comprueba píxeles, cambio de segmento, modo manual, tiempos abiertos y persistencia del encuadre. La de realización usa el 24879 y grabaciones sintéticas. Estas pruebas no verifican el selector real de ventanas, audio de pestañas, periféricos físicos, carga con juegos, cámara virtual ni emisiones a plataformas reales.
