# Avatar Studio · MasterRec 1.8

## A01 · Buñuelo Celestial

Implementada en `codex/masterrec-1-7` sobre `b62f9f6` y aprobada por el operador. Trabajó únicamente el Tech Lead. El hilo usó GPT-6.3 Astra Ultra y el proyecto conserva Medium por defecto.

### Revisión local

1. En Avatar Studio, desmarca **Keep scene when changing character**. Alterna **Terapia con Potaje**, **Buñuelo Gangster** y **Buñuelo Celestial**. Las dos escenas anteriores conservan sofá y chimenea. Celestial flota sin sofá sobre el degradado normal de escena.
2. Selecciona **Portrait (9:16)** y **1080p · 30 fps**. Con **Demo motion** apagado se aprecian la levitación y el balanceo de la aureola en reposo. Actívalo para ver el giro, el parpadeo y la boca. Prueba **Open live controls → Saludar → ◷** y **Open avatar window**.
3. Alterna dos imágenes en **Scene background**. Fija una escena y cambia de personaje para comprobar el fondo y el tamaño compartidos. Quita la fijación para recuperar la escena propia. Un fondo de chimenea fijado seguirá visible en Celestial.
4. La demostración de esta sesión utiliza Edge temporal, entrada audiovisual bloqueada y dos fondos sintéticos locales. Cierra la ventana de prueba al terminar. El perfil habitual conserva sus propios ajustes.

### Decisiones

- `apps/avatar-screen/index.html` añade `bunuelo-celestial`. El selector existente alimenta las listas de fondos, el estado publicado y la persistencia. No se modificó el esquema de almacenamiento. El catálogo de `apps/broadcast/web/index.html` permite que el enlace muestre el nombre seleccionado y evita un selector vacío.
- En `scene.mjs`, el registro `bunuelos` separa la sala de la escena propietaria de la postura y del accesorio del personaje visible. Se conserva el lienzo opaco del estudio. El fondo se compone por separado. La caja de selección incluye la aureola y permanece fija durante la oscilación.
- `drawPotaje` comparte escala, desplazamiento, zoom de reacción y postura. Las extremidades flotantes siguen la traslación facial incluso en los extremos. La bandana y `drawHalo` usan el mismo anclaje de cabeza antes del desplazamiento de los ojos y la boca. En A02, dibujar las alas detrás del cuerpo con esa transformación corporal y mantener la aureola en el anclaje de cabeza.
- La animación consume el tiempo del renderizado existente. Continúan `stageReaction`, el suavizado facial y `voiceJaw`. Las manos del detector se pausan como en los otros buñuelos. Las reacciones conservan las manos animadas. Sin relojes, capturas ni superficies adicionales en producción.

### Verificación desde la raíz

Node 24.22.3, Edge, Playwright y las herramientas locales de FFmpeg. PowerShell tenía Node 18 por defecto. Para repetir con el runtime usado en este equipo, ejecutar en una consola temporal.

```powershell
$runtime = "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node"
$env:PATH = "$runtime/bin;$env:PATH"
$env:PLAYWRIGHT_PATH = "$runtime/node_modules/playwright"
node apps/avatar-screen/preview.test.mjs
node apps/broadcast/tests/avatar-browser.mjs
node apps/broadcast/tests/direction-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
git diff --check
```

- Avatar Studio pasó persistencia, cambio de escena, tamaño, deshacer, formatos y pantalla completa. Con reloj simulado de 60 Hz hubo 30 dibujos, 20 muestras de cara y 0 de manos por segundo en Celestial. Se comprobaron por píxeles el movimiento relativo de la aureola y el cuerpo, la ausencia del sofá y la apertura y cierre de boca con un tono Web Audio sin altavoces.
- Broadcast pasó el cambio de personaje con enlace directo, Saludar y el retorno al anterior. Realización pasó programa retenido, recuperación de captura y grabación local temporal en ambos formatos a 720p con H.264 y AAC. Pasaron las 107 pruebas unitarias.
- En una comparación local adicional de `scene.mjs` contra `git show b62f9f6:apps/avatar-screen/scene.mjs`, coincidieron las 25 imágenes de los cinco personajes previos en reposo y con gaming, wave, zoom y laptop a tiempo fijo. Dos poses límite revelaron una separación de brazo en Celestial. Se corrigió y se repitieron ambas poses y la comparación. Se revisaron dos fondos sintéticos, el movimiento de cara y el saludo.

### Rendimiento sintético

```powershell
$env:AVATAR_BENCHMARK = "potaje"
node apps/avatar-screen/preview.test.mjs
$env:AVATAR_BENCHMARK = "bunuelo-celestial"
node apps/avatar-screen/preview.test.mjs
Remove-Item Env:AVATAR_BENCHMARK
```

Cada pasada usó Avatar Capture 1080 × 1920/30, la escena predeterminada de Robot fijada, Demo motion, Edge sin interfaz y 2 s de calentamiento. La sonda reduce el lienzo a 90 × 160 en cada repintado durante 60 s y compara píxeles. Añade una lectura de GPU y puede omitir cambios pequeños. La GPU es la carga global de la GTX 1660 SUPER muestreada cada segundo con `nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits -l 1` durante la ejecución de la prueba completa.

| Personaje | Cambios/s | p95 | Máximo | Pausas ≥100 ms | GPU media |
| --- | ---: | ---: | ---: | ---: | ---: |
| Terapia con Potaje antes de A01 | 30,01 | 33,4 ms | 33,6 ms | 0 | 33,34 % |
| Celestial tras corregir el anclaje | 30,00 | 33,4 ms | 33,6 ms | 0 | 33,39 % |

Se repitió la comprobación en la ventana clásica 1080 × 1920/30 con una copia temporal de `apps/broadcast/tests/diagnostics-browser.mjs --window-only`. Para replicarla, arrancar Avatar en 24978, definir `MASTERREC_AVATAR_LINK_PORT=24978` en el servidor temporal de Broadcast y añadir la fuente por enlace directo antes del chat. Usar la misma escena Robot fijada con Demo motion en ambos casos. El comando estándar sin adaptación carece de avatar. Se usó `node classic.mjs --window-only` en la copia adaptada para cada valor de `AVATAR_BENCHMARK`. Sin salidas activas.

| Personaje | Composición | Repintados estimados | Cambios/s WGC | Máximo WGC | Pausas ≥100 ms | Pico GPU |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Terapia con Potaje | 30,00 | 30,00 | 29,98 | 50 ms | 0 | 42 % |
| Celestial final | 30,00 | 30,00 | 30,03 | 50 ms | 0 | 37 % |

El diagnóstico duró 30 s y Windows Graphics Capture midió 19,98 s del cuadro completo con una barra en movimiento. No informa p95 ni aísla al avatar. Una pasada final por variante no demuestra un ahorro de GPU ni descarta tirones en otras cargas.

### Pendientes

- **S01 sigue primero en rendimiento.** Faltan PS5 y capturadora USB reales, vista previa local de LIVE Studio con Go LIVE apagado y arranque de clips y grabación doble. También faltan cámara, micrófono y seguimiento con los modelos reales del operador.
- Reservar para A03 la validación de Celestial por segmento, la comparación de ambas salidas con Avatar Capture y el retorno a una escena de producción.

## A02 · Aprobada

Con Celestial seleccionado, alternar **Angel wings** y **Halo** debajo de Character. Probar también **Open live controls → Play PS5 → ∞**. La demostración arranca en reposo para apreciar el movimiento propio sin gestos simulados. Cada opción empieza activa y se guarda por separado en el navegador de Avatar Studio, independientemente de la escena fijada.

En `scene.mjs` las alas comparten el anclaje corporal, se reflejan entre lados y se pintan antes del personaje y del mando. El ciclo de unos 6 s gira ±2,6° en los hombros. La levitación pasó de ±13 a ±7 unidades cada 6,9 s. La aureola oscila ±3 y sus destellos varían más despacio. Se conserva el reloj de dibujo y la caja de selección permanece estable al alternar piezas. Las reacciones explícitas y la entrada facial conservan su respuesta.

Se repitió el ensayo de Avatar Capture de A01 con ambas piezas. En 60 s se midieron 29,99 cambios/s, p95 de 33,5 ms, máximo de 50 ms y 0 pausas ≥100 ms. GPU global media del 34,91 % frente al 33,39 % anterior. Una pasada por versión no permite atribuir la diferencia solo a las alas. La prueba `preview.test.mjs` verifica las cuatro combinaciones por píxeles con Play PS5, la recarga, el cambio de personaje y la amplitud de levitación.

Pasó también `node apps/broadcast/tests/avatar-browser.mjs`. En la copia temporal de `classic.mjs --window-only` con Celestial y enlace directo se observaron 30,00 FPS de composición, 29,98 cambios/s de Windows durante 19,98 s, máximo de 33 ms y cero pausas ≥100 ms. Pico de GPU del 41 %. Se revisó el mando delante del cuerpo en Play PS5. Pendiente valorar la distracción durante una partida real.

## A03 · Producción y enlace directo · Aprobada

A02 aprobada. El catálogo de Episodios que se amplió en A01 alimenta también Avatar Control Center. El segmento guarda el identificador del personaje. Los accesorios pertenecen al perfil de Avatar Studio y se pueden cambiar en ambos paneles. El canal existente publica el campo opcional `celestial` y acepta comandos de alas y aureola solo mientras está seleccionado este personaje. Sin capacidades compatibles o al desconectarse se ocultan los controles.

En el perfil temporal de Edge, elegir **Buñuelo Celestial** en Avatar Control Center. Probar **Alas de ángel**, **Aureola** y una reacción. Abrir **Episodios**, preparar y dar paso a cada segmento. Preparar deja el programa intacto. Dar paso cambia el personaje del estudio compartido. Para inspeccionar el lienzo local usar **Open avatar window** en la pestaña Avatar Studio. El selector de formato cambia la fuente compartida para ambos encuadres.

Se ejecutaron `node apps/avatar-screen/preview.test.mjs`, `node apps/broadcast/tests/avatar-browser.mjs`, `node --test apps/broadcast/tests/*.test.mjs` (107 aprobadas) y `git diff --check`. La integración comprueba el retorno al fondo y a Cheems, la selección bidireccional, la secuencia Potaje → Celestial → Kilómetro 12, las reacciones, la base y la reconexión. La prueba compara muestras de 96 × 96 del lienzo de Avatar Capture y del vídeo WebRTC recibido por Broadcast en cada orientación. El enlace limita su lado mayor a 1280 y el receptor puede adaptar la resolución.

Antes del ajuste hubo pasadas de 27,26 FPS en vertical y 27,55 en horizontal. En esta última se observaron 550 cuadros de fuente y 550 enviados en 20 s. También hubo una pasada estable antes del ajuste. Se eliminó el muestreo redundante de `captureStream(30)` en `link-publisher.mjs`. La pista sigue las actualizaciones del lienzo que Studio ya limita a 30 FPS incluso con la ventana local a 60 FPS.

Con 5 s de estabilización por formato y 20 s de medida, la primera pasada corregida registró 30,00 FPS en ambos formatos y 600 cuadros enviados por formato. Avatar Capture usó 1920 × 1080 y 1080 × 1920. Broadcast recibió 1280 × 720 y 720 × 1280. El contador de vídeo del navegador incluye cuadros descartados y las muestras de estadísticas no son simultáneas. No equivale a una medición de imágenes únicas de la ventana de Windows ni del arranque durante el cambio. S01 sigue pendiente de PS5 física y LIVE Studio.

Segunda pasada corregida con la misma prueba, 29,99 FPS en horizontal y 30,00 en vertical. Vista previa local de Broadcast y Avatar Studio con perfil temporal, dos segmentos y ambas salidas en espera. Pendiente revisión del operador antes de A04.

## A04 · Transformación dorada · Aprobada

Avatar Studio es dueño del total de likes y del instante de activación en memoria. El módulo likes.mjs aplica la meta de 100 a totales acumulados. Un salto de contador cruza la meta una vez. Los totales repetidos o inferiores no reinician la entrada. Los botones +1, +10 y +99 son incrementos locales intencionados. Transformar conserva el total y Reiniciar limpia ambos valores. Cambiar de personaje mantiene la sesión y recargar Avatar Studio la termina. No se conecta a TikFinity. Broadcast transmite comandos por el canal de control ya existente y oculta el simulador si la versión conectada no lo admite.

El renderizador usa el mismo reloj de dibujo para la entrada de 950 ms, la corona y el aura de diseño original. La aureola se eleva para dejar espacio. Las alas, el mando y la boca conservan sus capas. La revisión local abre el personaje ya transformado. Pulsar Reiniciar, +99, +1 y +1 para probar 99, 100 y 101. Reiniciar otra vez y pulsar Transformar.

Con el runtime de A01 se ejecutaron las pruebas desde la raíz.

```powershell
node --test apps/avatar-screen/likes.test.mjs
$env:AVATAR_BENCHMARK = "bunuelo-celestial"
$env:AVATAR_POWER = "1"
node apps/avatar-screen/preview.test.mjs
Remove-Item Env:AVATAR_BENCHMARK,Env:AVATAR_POWER
node apps/broadcast/tests/avatar-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
git diff --check
```

Pasaron 2 pruebas del contador, 107 de Broadcast y ambas integraciones. Avatar Capture con efecto activo a 1080 × 1920 durante 60 s dio 30,00 cambios/s, p95 33,4 ms, máximo 33,5 ms y cero pausas ≥100 ms. GPU media global 25,5 %. A02 registró 29,99 cambios/s sin transformación en otra sesión. No se puede atribuir una diferencia de GPU al efecto. El enlace directo con 20 s por formato envió 600 cuadros en cada uno. El contador del receptor indicó 30,05 FPS horizontal y 30,04 vertical. La prueba de integración incluye el cruce automático, el reinicio y la activación manual. Las medidas corresponden al estado activo estable, sin hardware real ni LIVE.

## A05 · Editor y presets · Aprobada

A04 aprobada. En Avatar Studio se abre **Accessories** junto a **Avatar**. La demostración temporal contiene Celestial, Aviador y Navidad para Buñuelo Celestial. Elegir un preset y pulsar **Apply**. Los ejemplos solo existen en ese perfil. Los seis personajes admiten las diez piezas previstas, con X/Y, escala, rotación, dos capas, animación y visibilidad. La posición es relativa al anclaje del personaje. La capa delantera queda debajo de las manos y objetos de reacción.

- `accessories.mjs` normaliza valores y guarda el último conjunto y copias de los presets por identificador del personaje en `avatar-studio-accessories-v1-<id>`. El nombre de preset es local a cada personaje. Se pide confirmación para sobrescribir o borrar. Se recuperan las preferencias anteriores de alas y aureola si todavía no hay ajustes nuevos. Los demás personajes empiezan sin piezas activas.
- `studio.mjs` prepara las dos listas visibles al editar o cambiar de personaje. El dueño de la escena puede ser distinto. Al aplicar un preset se sincronizan alas y aureola con el panel de Celestial en Broadcast. El editor completo se utiliza desde Avatar Studio. No se incluyen fondo, widgets ni likes en el preset.
- `scene.mjs` reutiliza las transformaciones de dibujo y el tiempo del programa. Los accesorios de cabeza acompañan la inclinación y los faciales siguen la mirada de la cabeza. Desmarcar la animación detiene solo el movimiento propio. No se crean superficies ni capturas adicionales. Es posible colocar piezas fuera del cuadro u ocultarlas detrás del avatar. Usar Reset accessory para recuperar la pieza.

### Pruebas de A05

Con el runtime y las variables de A01, desde la raíz, por separado.

```powershell
node --test apps/avatar-screen/accessories.test.mjs apps/avatar-screen/likes.test.mjs
$env:AVATAR_BENCHMARK = "bunuelo-celestial"
$env:AVATAR_POWER = "1"
$env:AVATAR_ACCESSORIES = "1"
node apps/avatar-screen/preview.test.mjs
Remove-Item Env:AVATAR_BENCHMARK,Env:AVATAR_POWER,Env:AVATAR_ACCESSORIES
node apps/broadcast/tests/avatar-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
git diff --check
```

Pasaron las pruebas de Avatar Studio y las 107 unitarias de Broadcast. Se verificaron guardado, aplicación, borrado, aislamiento por personaje manteniendo la escena y recuperación al recargar en los seis personajes. Una sonda adicional temporal de Playwright cerró y reabrió un perfil aislado de Edge, comprobó la preferencia antigua de alas apagadas y recuperó las diez piezas desde un preset. Inspección visual de los seis personajes con gafas, alas y aureola.

Con transformación, alas, aureola, gafas, angelitos orbitales y ambos acompañantes, Avatar Capture a 1080 × 1920 dio 30,00 cambios/s, p95 de 33,4 ms, máximo de 33,8 ms y cero pausas ≥100 ms en 60 s. GPU global media de 26,44 % frente al 25,50 % de A04 en otra sesión. El resultado de A04 fue 30,00 cambios/s y p95 de 33,4 ms. La prueba independiente de Broadcast usó la configuración transformada estándar de A04. En 20 s por formato, el receptor registró 30,04 FPS en horizontal y 30,00 en vertical. Sin afirmar rendimiento de todas las combinaciones ni de una partida física. S01 sigue pendiente. Esperar aprobación antes de A06.

## A06 · Cinco transformaciones y recuperación del arranque

A05 y A06 aprobadas. Se dejaron cinco formas originales del buñuelo seleccionables con sus metas iniciales de 100, 500, 1000, 2500 y 5000. En Avatar Studio usar **Goals & effects** y **Save settings** para editar las cinco metas crecientes y los interruptores de aura, partículas y rayos. El perfil guarda la configuración en `avatar-studio-power-v1`. La primera visita a una forma parte de una copia del conjunto base. Editar la forma activa en **Accessories** para conservar sus ajustes independientes. Todas comparten la biblioteca de presets de Celestial.

El simulador de Avatar Studio y Avatar Control Center usa el mismo estado de `likes.mjs`. En automático, **+1k** desde cero activa directamente la tercera forma con las metas iniciales. Manual fija la forma aunque el total siga creciendo. Al volver al automático o guardar nuevas metas se recalcula el nivel. Reiniciar vuelve a cero, al personaje base y al automático. La sesión de likes no se guarda ni se conecta a TikFinity. La corona y los colores cambian por forma. Los rayos usan curvas periódicas, sin destellos de pantalla completa.

### Comprobaciones

Con el entorno de Node 24, Playwright y Edge descrito en A01, desde la raíz y por separado.

```powershell
node --test apps/avatar-screen/*.test.mjs
$env:AVATAR_BENCHMARK = "bunuelo-celestial"
$env:AVATAR_POWER = "5"
$env:AVATAR_ACCESSORIES = "1"
node apps/avatar-screen/preview.test.mjs
Remove-Item Env:AVATAR_BENCHMARK,Env:AVATAR_POWER,Env:AVATAR_ACCESSORIES
node apps/broadcast/tests/avatar-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
git diff --check
```

Pasaron 7 pruebas de Avatar Studio, 107 unitarias de Broadcast y la integración por enlace directo. Se verificaron metas inválidas, saltos, cambios de modo, regreso al automático, recarga y accesorios separados. Se corrigió la orden antigua Transform para evitar que un duplicado bloquee el modo automático. Se inspeccionaron las cinco formas en vertical. Azul con rayos, partículas, aura y seis accesorios a 1080 × 1920 dio 30,00 cambios/s durante 60 s, p95 de 33,5 ms, máximo de 49,9 ms y cero pausas ≥100 ms. GPU global media del 25,33 %. Referencia A05 de 30,00 cambios/s con p95 de 33,4 ms. En la prueba separada de Broadcast con Azul se enviaron 600 cuadros en 20 s por orientación y el receptor contó 30,03 FPS en ambos formatos. Las cifras no cubren PS5 física ni LIVE Studio.

### Incidencia del servidor habitual

La instancia que seguía en 4173 desde el 23 de diciembre servía los archivos del disco con una tabla de rutas anterior. Respondía correctamente a /healthz pero devolvía 404 para likes.mjs y accessories.mjs. Las pruebas en servidores nuevos no reproducían el fallo. Se verificó el ejecutable, el comando y el puerto antes de reiniciar únicamente ese servidor en el mismo origen. Se comprobó HTTP 200 para ambos módulos y se probó en 4173 con Edge temporal, dispositivos y señalización bloqueados. Funcionaron Avatar Capture, Azul y Accessories.

Launch-Avatar-Studio.ps1 ahora comprueba los imports locales directos de studio.mjs antes de reutilizar el servidor. Se probó la función de comprobación con Windows PowerShell, con el servidor correcto y con un import inexistente simulado en una copia temporal. La prueba de navegador también fuerza un 404 de likes.mjs y comprueba el aviso y la recuperación al recargar. Si una ventana se abrió antes de reiniciar, recargarla. No limpiar el almacenamiento. Los módulos y sus pruebas quedaron incluidos en 9e8f5fa con la base aprobada A01–A06.

## A07 · Likes de TikFinity

En Avatar Studio, seleccionar Buñuelo Celestial y activar **TikFinity · local**. La conexión es voluntaria por sesión. Solo el estudio abre un WebSocket de lectura en `ws://localhost:21213/`. [API de eventos de TikFinity Desktop](https://tikfinity.zerody.one/tiktok/dev). Broadcast muestra la fuente conectada y recibe el contador y la forma por el enlace habitual. Avatar Capture comparte el dibujo y no crea otro cliente. La captura, el seguimiento y la animación no esperan a la red.

- Se procesan eventos `like`. El máximo de `data.totalLikeCount` o `data.total` evita retrocesos y reenvíos. Si falta el total, se acepta `likeCount` o `count` solo con `msgId` en data, data.common o la raíz. Se recuerdan los últimos 4096 identificadores en memoria. Un incremento más antiguo podría repetirse si ya salió de esa ventana. No se guardan mensajes, nombres ni credenciales.
- La reconexión conserva el máximo y los identificadores. Esperas de 1, 2, 4, 8, 16 y hasta 30 s, con 6 s de límite para abrir la conexión. Apagar cancela los reintentos. Reiniciar descarta el lote pendiente y usa el máximo como punto de partida. Recargar antes de otro directo.
- El simulador y el contador recibido comparten el mismo progreso. Se conserva el mayor para evitar contar dos veces el mismo avance. El modo manual bloquea la forma y sigue recibiendo likes. La interfaz recibe como máximo cuatro actualizaciones por segundo desde TikFinity.
- Prueba adicional con Edge temporal en 4173. Se redirigió únicamente el WebSocket de TikFinity a un servidor sintético de bucle local en puerto aleatorio. Tras un corte, dos conexiones y un incremento reenviado, se obtuvo 101/500 con la primera forma activa. No se inició ningún LIVE. Falta validar los campos y el comportamiento del equipo con TikFinity Desktop y una fuente real.

Reproducción desde la raíz con Node 24, Playwright y Edge en perfiles temporales. Las pruebas interceptan el WebSocket antes de navegar.

```powershell
$env:AVATAR_BENCHMARK = 'bunuelo-celestial'
$env:AVATAR_POWER = '5'
$env:AVATAR_ACCESSORIES = '1'
$env:AVATAR_TIKFINITY = '1'
node --test apps/avatar-screen/*.test.mjs
node apps/broadcast/tests/avatar-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
git diff --cached --check
```

Pasaron 9 pruebas de Avatar Studio, 107 de Broadcast y la integración en Edge. Se verificaron entradas inválidas, saltos, duplicados, reinicio, reconexión, cancelación, el origen mostrado en Control Center y el bloqueo de forma manual mientras llegaban likes.

Con Azul y seis piezas en vertical a 1080 × 1920 durante 60 s, A06 dio 30,00 cambios/s y p95 de 33,5 ms. A07 con lotes de 100 ms dio 29,97 cambios/s y GPU global media de 29,93 %. Con lotes de 250 ms y 2017 mensajes sintéticos en pares se midieron 1800 cambios, 29,99 cambios/s, p95 de 33,4 ms, máximo de 50,1 ms y cero pausas ≥100 ms. GPU global media de 28,21 % frente al 25,33 % de A06 en otra sesión. La carga global no permite aislar el coste de TikFinity.

En Broadcast con tráfico sintético de 10 eventos/s y ventanas de 20 s, el receptor pasó de 29,64 a 30,00 FPS en horizontal y de 30,00 a 29,94 en vertical. La prueba mide el enlace directo local. Sigue pendiente S01 con hardware físico y gameplay.

## A08 · Comparación de efectos y regresión

A07 aprobada. Ejecutar desde la raíz en una sesión nueva de PowerShell con Edge, Node 24, Playwright disponible por módulo o PLAYWRIGHT_PATH y FFmpeg/FFprobe de Potaje Clipper. Usar los perfiles desechables de las pruebas y correr cada comando por separado para evitar interferencias.

```powershell
$env:AVATAR_COMPARE = '1'
$env:AVATAR_BENCHMARK = 'bunuelo-celestial'
$env:AVATAR_POWER = '5'
$env:AVATAR_ACCESSORIES = '1'
$env:AVATAR_TIKFINITY = '1'
node --test apps/avatar-screen/*.test.mjs
node apps/broadcast/tests/avatar-browser.mjs
node --test apps/broadcast/tests/*.test.mjs
node apps/broadcast/tests/direction-browser.mjs
node apps/broadcast/tests/episodes-browser.mjs
node apps/broadcast/tests/workspace-browser.mjs
```

El comparador fija Azul en manual y cambia aura, partículas y rayos desde el editor. Avatar Capture usa seis accesorios y demo. Por orientación se miden 60 s sin efectos y otros 60 s con ellos. Se cuentan cambios visibles en una muestra del lienzo a 1/12 de cada dimensión. La prueba informa las cuatro series antes de comprobar el umbral de regresión de 29,5 cambios/s y cero pausas de al menos 100 ms. Revisar también maxTickGap, el intervalo máximo entre muestras del navegador. Para GPU, ejecutar en paralelo `nvidia-smi --query-gpu=timestamp,utilization.gpu --format=csv,noheader,nounits -l 1` y cruzar la hora local con los límites UTC de cada tramo. La carga es global.

El enlace directo mantiene sus propios accesorios y fondo de prueba. Tras 5 s de adaptación mide 20 s por combinación. El vídeo de entrada alimenta al compositor sin insertarse en la página. Edge puede marcar todos sus cuadros como descartados para presentación. Por eso se consulta framesDecoded y framesDropped del receptor WebRTC y se comprueban cambios de píxeles en la entrada y el programa correspondiente. La cadencia de decodificación no mide la presentación del monitor. El umbral histórico de 28 FPS del enlace detecta regresiones grandes. Revisar las cifras frente al objetivo de 30 FPS.

Los resultados de A08 se conservan en el plan local. La integración de Realización comprueba ambos formatos, grabaciones sintéticas y continuidad del programa retenido. S01 sigue pendiente de validación física. El ensayo no utiliza PS5, TikFinity real ni una emisión pública.
