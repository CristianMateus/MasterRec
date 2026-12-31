# MasterRec · 18 mejoras en 10 rondas y 17 sesiones

En un chat nuevo de MasterRec escribe **«Ejecuta la sesión 7 de PLAN-MEJORAS.md»**. Sustituye el 7 por el número deseado. No necesitas indicar la ronda ni copiar el prompt.

## Instrucciones comunes para cada chat

- Usa el número de sesión del índice. Los códigos M01–M17 identifican las tareas originales. Por ejemplo, la sesión 17 es el cierre general y la tarea M17 se ejecuta en la sesión 16.
- Lee esta cabecera y solo el apartado de la sesión solicitada. Ejecuta su prompt completo y termina ahí. Si ya hay trabajo hecho, comprueba lo que funciona y completa lo pendiente sin rehacerlo.
- Sigue AGENTS.md, los README de raíz y de la aplicación y las instrucciones locales. De plan.md consulta «Uso de agentes y cuota» y solo los antecedentes pertinentes. Esfuerzo medio como máximo. Trabaja solo por defecto.
- Revisa git status antes de editar. Respeta cambios ajenos. En rondas simultáneas comparte el espacio de trabajo con otro chat. Edita únicamente el ámbito asignado. Avatar Studio corresponde a apps/avatar-screen y Broadcast a apps/broadcast. No edites archivos comunes en paralelo.
- Implementa y verifica con datos sintéticos y perfiles temporales. Preserva proyectos, grabaciones, recursos, perfiles y secretos. No emitas a canales reales. Comprueba persistencia cuando proceda. Para composición en Broadcast prueba horizontal, vertical, ambas y programa retenido.
- Documenta una sola vez en el ámbito asignado. Resume cambios, comandos, resultados, limitaciones y pendientes para la sesión siguiente. Sin commit, push, etiquetas ni publicación. Solo la sesión 17 actualiza este archivo.

## Índice de ejecución

Abre un chat por sesión. En rondas con dos sesiones puedes iniciar las dos a la vez. Espera al cierre de ambas antes de pasar a la ronda siguiente. Las rondas individuales se ejecutan solas.

| Ronda | Chat A | Chat B | Ejecución |
|---|---|---|---|
| 1 | 1. Ventana y vista previa (M01) | 2. Chat y peticiones musicales (M02 + M03) | Simultánea |
| 2 | 3. Buñuelos y tatuaje (M04) | 4. Antispam TTS (M05) | Simultánea |
| 3 | 5. Barra de tareas de Windows (M06) | 6. Contabilización de monedas (M10) | Simultánea |
| 4 | 7. Gato y volteo (M08) | 8. Coin Jar (M11) | Simultánea con límites |
| 5 | 9. Accesorios y Sound Effects (M09) | 10. Bailarines pixel art (M12) | Simultánea |
| 6 | 11. Neon Sign (M07) | — | Individual |
| 7 | 12. Motor de transformaciones (M13) | 13. Volumen de YouTube Music (M16) | Simultánea |
| 8 | 14. Editor de transformaciones y conexiones (M14) | — | Individual |
| 9 | 15. Nuevas formas de Buñuelo (M15) | 16. Alertas de volumen (M17) | Simultánea |
| 10 | 17. Integración y QA final (QA) | — | Individual |

## Ronda 1 · Simultánea

### Sesión 1 · Ventana y vista previa

**M01** · Avatar Studio · Puntos 1 y 7

En Avatar Studio corrige el inicio maximizado al abrirlo explícitamente, tanto desde su lanzador como desde el botón de Broadcast. Distingue el arranque automático en segundo plano, que debe seguir minimizado. Revisa Launch-Avatar-Studio.ps1, la reutilización de ventanas y el botón antes de añadir flags. Quita el sticky de .preview en studio.css. Prueba inicio frío, reapertura, restaurar tamaño y scroll en escritorio y ventana estrecha. Conserva captura y controles flotantes independientes.

Sin subagentes. Si el botón requiere editar Broadcast, deja ese cambio para la sesión 5.

### Sesión 2 · Chat y peticiones musicales

**M02 + M03** · Broadcast · Puntos 14 y 15

En Broadcast amplía song-requests.mjs y sus pruebas para aceptar /musica:Mud, /music:Phill collins y /cancion:Till the bell tows desde TikTok y Kick. Admite espacios, mayúsculas, tildes y comillas opcionales. Mantén la sintaxis anterior, rechaza pedidos vacíos y respeta moderación y duplicados. Verifica que cada pedido válido aparezca automáticamente una vez en Peticiones musicales, sin lectura automática por TTS ni reproducción. Actualiza la ayuda.

En Broadcast reduce el padding y el espacio vertical del chat en pantalla en chat-widget.mjs y revisa el panel de chat combinado. Conserva tamaño de letra, separación de autores, emojis y legibilidad. Compara antes y después con mensajes cortos, largos y multilínea en horizontal y vertical. Evita cambiar estilos globales o recortar texto.

Sin subagentes. Prueba el recorrido completo desde ambos chats hasta la cola y conserva la legibilidad en ambas salidas.

## Ronda 2 · Simultánea

### Sesión 3 · Buñuelos y tatuaje

**M04** · Avatar Studio · Puntos 5 y 9

En Avatar Studio mejora la silueta redondeada, corteza dorada, poros y volumen de Buñuelo, Gangster y Celestial para que parezcan buñuelos fritos. Conserva sus rasgos distintivos. Cambia el tatuaje de Gangster a «Buñuelina» con ñ. Muestra comparativa de los tres en reposo y movimiento, con boca, ojos, accesorios y poses alineados. Conserva IDs y presets.

Busca el aspecto de un buñuelo colombiano con textura frita e iluminación que conserve el estilo caricaturesco y tierno. Verifica expresiones, seguimiento facial y animaciones. Especialidad opcional de UI/UX.

### Sesión 4 · Antispam TTS

**M05** · Broadcast · Puntos 16

En Broadcast revisa spoken-chat.mjs, text-to-speech.mjs y los filtros existentes. Refuerza solo la lectura automática con límites por autor y globales, detección de variantes repetidas y cola acotada con caducidad. Filtra antes de sintetizar. Mantén lectura manual, agradecimientos y comandos musicales. Prueba ráfagas, varios autores, mensajes legítimos similares, reconexión y recuperación tras la pausa con reloj simulado. Documenta los límites elegidos.

Haz configurables los límites principales, incluido el tiempo de espera por usuario. Controla caracteres y palabras excesivamente repetidos. Excluye comandos musicales y conserva la moderación. Simula TikTok y Kick. Especialidad opcional de IA.

## Ronda 3 · Simultánea

### Sesión 5 · Barra de tareas de Windows

**M06** · Herramientas Windows, lanzadores y apertura de Avatar Studio desde Broadcast · Puntos 8

Separa Broadcast y Avatar Studio en la barra de tareas de Windows, agrupando auxiliares con su app. Revisa Watch-MasterRecWindows.ps1, WindowIdentity.cs y el antecedente de búsqueda y reproductor en el README. Aísla la identidad AppUserModelID de los iconos personalizados. No actives globalmente el auxiliar antiguo ni reinicies Explorer. Prueba ambos órdenes de apertura, reapertura, búsqueda y reproductor. Deja reversión y distingue lo verificado en escritorio de las pruebas estáticas.

Conserva perfiles, iconos independientes y funcionamiento de los lanzadores. No modifiques servicios ni regalos. Cierra el pendiente de la sesión 1 sobre apertura explícita desde Broadcast, si existe. Especialidad opcional de Windows nativo.

### Sesión 6 · Contabilización de monedas

**M10** · Regalos y eventos de Broadcast · Puntos 2 y 11

En Broadcast revisa tiktok-comment.mjs, tiktok-gifts.mjs y la entrada directa. Conserva el valor unitario y total en monedas solo cuando la fuente permita verificar su significado. Distingue cantidad, monedas, diamantes y dinero. Marca valores desconocidos sin inventar equivalencias. Reutiliza la deduplicación y prueba rachas acumulativas, cierre único, reconexión, datos ausentes y regalos simultáneos. Documenta el contrato mínimo para M11 y M14.

Sin subagentes. Conserva identificación de regalos, alertas y TTS. Prueba también combos y duplicados. Documenta los campos, unidades y valores ausentes para las sesiones 8 y 14. Deja el widget, el editor y los lanzadores fuera de esta sesión.

## Ronda 4 · Simultánea con Broadcast en solo lectura para la sesión 7

### Sesión 7 · Gato y volteo

**M08** · Avatar Studio · Puntos 13

Localiza el widget de gato y confirma su aspecto y comportamiento antes de portarlo a Avatar Studio y su Control Center. Si falta el recurso, pide una referencia y avanza con el volteo. Añade espejo horizontal y vertical por elemento gráfico compatible, con persistencia y deshacer donde exista. Conserva posición, área de selección, arrastre y orientación de etiquetas. Prueba dos instancias independientes y la salida enlazada.

Consulta Broadcast solo en lectura. Deja la parte del Control Center que requiera editar Broadcast para la sesión 11. Permite añadir, eliminar, mover y redimensionar el gato conservando sus animaciones. Guarda cada orientación en presets y configuración. Muestra la prueba visual. Especialidad opcional de UI/UX.

### Sesión 8 · Coin Jar

**M11** · Broadcast · Puntos 11

En Broadcast crea Coin Jar con meta editable, total y porcentaje visibles, modo por directo y modo general persistente con reinicio confirmado. Usa los regalos normalizados de M10. Una reconexión o una segunda salida no inicia otro directo ni duplica el saldo. Anima monedas cayendo al frasco, limita partículas en ráfagas y conserva el total exacto aunque supere la meta. Prueba reinicio, recarga, cambio de escena y dos salidas con eventos simulados.

Requiere la sesión 6. Diseña un frasco transparente de cristal con volumen, brillo y fondo transparente. Anima monedas doradas con rebote y acumulación proporcional al progreso. Celebra al alcanzar la meta. Permite editar textos, colores, tamaño y posición por formato. Incluye botones para simular monedas y completar la meta sin alterar saldos reales. Muestra el resultado visual. Especialidad opcional de UI/UX.

## Ronda 5 · Simultánea

### Sesión 9 · Accesorios y Sound Effects

**M09** · Avatar Studio · Puntos 4

Extiende la asociación actual entre Sound Effects y animaciones para elegir también un accesorio opcional por efecto. Permite previsualizarlo y definir su duración. Al finalizar o cancelar, respeta el preset y cualquier cambio manual posterior. Prueba solapamientos, repetición del atajo, cambio de avatar y configuraciones antiguas sin accesorio.

Sin subagentes. Reutiliza el sistema de accesorios y permite combinarlos con sonido y animación, por ejemplo gafas para celebrar o sombrero de fiesta. Restaura el estado previo al terminar salvo cambios posteriores. Conserva atajos y permite ajustes por avatar cuando haga falta.

### Sesión 10 · Bailarines pixel art

**M12** · Broadcast · Puntos 12

Añade a las alertas de Broadcast pequeños bailarines originales de pixel art sobre cada tarjeta. Empieza por rosa en la boca para rosas, celebración para seguidores y baile genérico para eventos sin tema. Mapea por tipo o ID disponible. Permite desactivarlos. Prueba varias alertas simultáneas, límites de pantalla y fin de animación sin repetir sonidos ni tapar nombres.

Crea un catálogo ampliable de personajes tiernos con animación fluida sobre la tarjeta. Añade corazones para corazón, caja para regalo, saludo para seguimiento y monedas para premios en monedas. Incluye tamaño y previsualización sintética. Comprueba que no se tapen imágenes ni textos, no se dupliquen eventos o recompensas y se mantenga la fluidez. Muestra ejemplos. Especialidad opcional de UI/UX.

## Ronda 6 · Individual

### Sesión 11 · Neon Sign

**M07** · Avatar Studio y Broadcast · Puntos 6

Implementa Neon Sign en Broadcast y Avatar Studio con texto editable para @usuario, color, brillo, tamaño y posición persistentes. Reutiliza el render donde sea viable manteniendo arranque independiente. Comprueba transparencia, bordes del resplandor, textos largos, edición y salida limpia. Si se recibe mediante Avatar Capture, evita añadir otra copia automáticamente en Broadcast.

Diseña tubos luminosos con resplandor interior y exterior. Permite ajustar tipografía, grosor, encendido, marco o soporte, parpadeo y pulso suave opcionales. Incluye presets rosa neón, azul eléctrico, morado, rojo, blanco cálido y RGB animado. Admite varias instancias. Verifica escalado, rendimiento y muestra ejemplos en ambas aplicaciones. Cierra la integración pendiente del gato y volteo de la sesión 7 en Avatar Control Center. Especialidad opcional de UI/UX.

## Ronda 7 · Simultánea

### Sesión 12 · Motor de transformaciones

**M13** · Avatar Studio · Puntos 2 y 3

En Avatar Studio extrae de likes.mjs y studio.mjs un módulo de transformaciones independiente del personaje. Modela varias secuencias guardadas con ID, nombre, fases ordenadas y umbrales editables. Separa progreso y apariencia. Migra las cinco fases de Celestial conservando presets, manual, simulador y enlace. Comprueba que todos los avatares pueden usar el motor con una apariencia común de respaldo. Prueba cambio de avatar, salto de umbrales, reinicio y recarga.

Dale a cada secuencia progreso y estado independientes. Permite reutilizarla entre avatares. Prepara entradas para likes, monedas y otros eventos y formas extensibles sin cambiar el motor. Conserva el contrato actual con Broadcast y documenta la API para las sesiones 14 y 15. Reserva el editor completo y los nuevos diseños para esas sesiones. Especialidad opcional de software.

### Sesión 13 · Volumen de YouTube Music

**M16** · Broadcast · Puntos 17

En Broadcast añade volumen 0–100 y silencio para la pestaña vinculada de YouTube Music en Ahora suena. Revisa la extensión tab-extension y el enlace actual de metadatos. Controla solo el reproductor autorizado, sincroniza el valor real y deshabilita el control al desconectar. Prueba cambios desde ambos lados, varias pestañas, recarga y pérdida de vínculo con un reproductor simulado. No cambies el volumen de Windows ni el del resto de la mezcla.

Añade indicador numérico y restauración tras silencio. Integra el control en el mezclador si encaja. Prueba cambios de canción y recuperación del vínculo. Mantén permisos mínimos, compatibilidad entre versiones y Peticiones musicales. Evita duplicar la captura y afectar otras pestañas. Indica si hay que recargar la extensión. Especialidad opcional de software.

## Ronda 8 · Individual

### Sesión 14 · Editor de transformaciones y conexiones

**M14** · Avatar Studio y Broadcast · Puntos 2

En Avatar Studio permite crear, duplicar, ordenar y activar varias secuencias. Configura por secuencia plataforma, evento, unidad, umbrales y prioridad si coinciden. Conecta automáticamente las fuentes ya autorizadas de Broadcast y conserva TikFinity y simulación. Usa likes y monedas de TikTok cuando estén disponibles. En Kick verifica qué eventos llegan realmente. Para importes exige fuente fiable y moneda explícita. Señala fuentes no disponibles, sin interpretar mensajes como pagos. Prueba dos secuencias concurrentes, empates, reconexión y reinicio independiente.

Requiere las sesiones 6 y 12. Crea el módulo Transformaciones y sus controles en Avatar Control Center. Permite nombrar, guardar, recuperar, desactivar y eliminar secuencias, añadir, eliminar y reordenar fases y elegir forma por fase. Muestra progreso y próxima meta. Conserva el control manual. Prueba con cualquier avatar compatible, por ejemplo con umbrales de 1.000, 5.000 y 10.000 likes frente a 100, 500 y 1.000 monedas. Documenta la prioridad y las limitaciones por plataforma. Especialidad opcional de UI/UX o software.

## Ronda 9 · Simultánea

### Sesión 15 · Nuevas formas de Buñuelo

**M15** · Avatar Studio · Puntos 10

En Avatar Studio rediseña el cabello SSJ con raíces, volumen y mechones en punta integrados en la cabeza, evitando la silueta de diadema. Añade Kaiyoken x5, Kaiyoken x10, SS3, SS Ego y Ultra Instinct como formas seleccionables con diseños propios. Diferencia siluetas, auras e intensidad. No cambies el orden de presets existentes. Verifica las formas en los tres Buñuelos y otro avatar, con movimiento, accesorios, control manual y simulador. Muestra una hoja comparativa.

Requiere las sesiones 12 y 14. Para SSJ varía tamaños y direcciones de los mechones con sombreado y movimiento secundario sutil. Usa aura roja para Kaiyoken x5 y roja más intensa para x10, cabello dorado largo para SSJ3, violeta para SS Ego y plateado con destellos y aura blanca azulada para Ultra Instinct. Conserva IDs, poses, expresiones, boca y seguimiento facial. Verifica selección en el editor, recortes y coste de partículas y efectos. Especialidad opcional de UI/UX.

### Sesión 16 · Alertas de volumen

**M17** · Broadcast · Puntos 18

En Broadcast reutiliza los medidores del mezclador para avisar al operador de picos por fuente y salida en dBFS. Empieza con umbral configurable de −3 dBFS y marca aparte la saturación a 0 dBFS. Añade retención visual y recuperación sin parpadeo. Identifica la fuente o mezcla afectada, sin modificar ganancias ni mostrar avisos en programa. Prueba señales sintéticas, silencio y suma de fuentes. Indica qué rutas de audio no se pueden medir.

Usa indicadores verde, amarillo y rojo. Revisa micrófono, capturadora, sonido del PC, música, TTS, efectos y salidas independientes. Mide la señal real, sin inferir dBFS del porcentaje del control. Mantén los avisos fuera de grabación y emisión. No introduzcas compresión ni limitadores. Comprueba el coste de los medidores. Especialidad opcional de rendimiento.

## Ronda 10 · Individual

### Sesión 17 · Integración y QA final

**QA** · Todo el proyecto, limitado a las 18 mejoras · Puntos 1–18

Requiere el cierre de las sesiones 1–16. Revisa las evidencias disponibles y corrige regresiones dentro del alcance. Evita refactorizaciones ajenas. Puedes recurrir a QA independiente y a rendimiento si hay indicios de regresión.

Comprueba las 18 mejoras y sus interacciones en estas tres áreas.

- **Avatar Studio** — Apertura, scroll, tres Buñuelos, tatuaje, accesorios, sonidos, gato, volteo, Neon Sign, motor, editor y nuevas formas en distintos avatares.
- **Broadcast** — Chat compacto, peticiones, TTS, saldo de monedas, Coin Jar, bailarines, Neon Sign, volumen de YouTube Music y alertas de nivel.
- **Integración** — Barra de tareas, Avatar Control Center, Avatar Capture, TikTok y Kick disponibles, proyectos anteriores, persistencia, reconexiones, ausencia de duplicados, continuidad y rendimiento con varios widgets activos en las distintas salidas.

Actualiza la sección de seguimiento con una fila por mejora original. Usa los títulos y números de mejora que aparecen en los apartados anteriores. Registra evidencia y pendientes. Distingue pruebas sintéticas de comprobaciones reales. Entrega un informe breve de pruebas, correcciones y pendientes.

## Seguimiento de las 18 mejoras

Sesión 17 · 30/12/2026. La verificación local usa perfiles temporales, proyectos de prueba y señales sintéticas. H y V indican horizontal y vertical. Las pruebas de Windows, Edge, WebRTC y FFmpeg se ejecutaron en el equipo. TikTok, Kick y los reproductores externos se simularon. El estado refleja la evidencia disponible para cada punto.

| Mejora | Estado | Evidencia | Pendiente |
|---|---|---|---|
| 1 · Ventana y vista previa (M01) | Completada y verificada | Edge reutilizó el estudio minimizado y lo maximizó. REALIZACION.md recoge arranque explícito, automático y restauración a 800 × 600. | — |
| 2 · Contabilización de monedas y conexiones (M10, M14) | Implementada con verificación pendiente | Rachas acumuladas, crédito tardío, duplicados, empate de likes y monedas, reconexión y cambio de sala. Avatar Control Center editó y recuperó secuencias. | Contrastar catálogo y eventos reales. Kick solo aportó chat en las pruebas. No se infirieron pagos. |
| 3 · Motor de transformaciones (M13) | Completada y verificada | Migración de ajustes antiguos, secuencias concurrentes, prioridades, bloqueo manual, reinicio independiente y recarga. | — |
| 4 · Accesorios y Sound Effects (M09) | Implementada con verificación pendiente | Presets, efecto temporal, retorno al estado base, WAV guardado y una activación por racha. | Atajo físico y escucha en altavoces. |
| 5 · Buñuelos y tatuaje (M04) · tres Buñuelos | Completada y verificada | Comparativas M04 de Buñuelo, Gangster y Celestial en reposo, saludo y parpadeo. Prueba de vista previa con movimiento simulado. | — |
| 6 · Neon Sign (M07) | Completada y verificada | Ambos estudios, halo, apagado, pulso, ajustes tras recarga, H, V, ambas y V retenida con chat y frasco. | — |
| 7 · Ventana y vista previa (M01) · desplazamiento | Completada y verificada | Con anchos de 1366 y 375 px, la vista previa se desplazó 400 px al recorrer 400 px de página. Captura independiente y controles flotantes. | — |
| 8 · Barra de tareas de Windows (M06) | Implementada con verificación pendiente | Ventanas de Edge de prueba en ambos órdenes, cierre y reapertura. Identidades distintas por aplicación y compartidas con sus auxiliares. | Aspecto de iconos, búsqueda y reproductor del escritorio real. |
| 9 · Buñuelos y tatuaje (M04) · Gangster | Completada y verificada | Contorno y relleno del tatuaje usan «Buñuelina» con ñ en scene.mjs. Comparativa previa de Gangster. | — |
| 10 · Nuevas formas de Buñuelo (M15) | Completada y verificada | forms-browser y comparativas de formas, editor, simulador, manual, accesorios, movimiento en H/V y persistencia. Celestial con todos los efectos a 640 × 360 dio 3,2 ms de mediana y 4,1 ms de p95. | — |
| 11 · Coin Jar (M11, M10) | Completada y verificada | Saldo por sala y general, recarga, reinicio confirmado y crédito único. La ventana V retenida dibujó 950 y luego 1000 sobre meta 800 al cambiar a solo H. | Precios reales cubiertos por el pendiente del punto 2. |
| 12 · Bailarines pixel art (M12) | Completada y verificada | Alertas, tamaños y restauración, ráfaga con chat, H/V y V retenida. Durante la muestra de animación el p95 entre repintados fue 16,8 ms. | — |
| 13 · Gato y volteo (M08) | Completada y verificada | Dos gatos, volteos independientes, presets, recarga y enlace WebRTC H/V. | — |
| 14 · Peticiones musicales (M02) | Completada y verificada | TikTok y Kick simulados, comandos nuevos y anteriores, cola, moderación, pausa y duplicados sin lectura ni reproducción automática. | — |
| 15 · Chat compacto (M03) | Completada y verificada | Filas cortas de 71 a 65 px en 640 × 400 y de 39 a 36 px en 360 × 640. Mensajes largos, multilínea y emojis. | — |
| 16 · Antispam TTS (M05) | Completada y verificada | Ráfagas, variantes, límites, caducidad y reconexión. Lectura manual y agradecimientos disponibles. Prueba adicional en segundo plano. | — |
| 17 · Volumen de YouTube Music (M16) | Implementada con verificación pendiente | Extensión en navegador con reproductor simulado, volumen, silencio, restauración, cambio de canción, aislamiento y recarga. | Confirmar sincronía con la interfaz real de YouTube Music. |
| 18 · Alertas de volumen (M17) | Implementada con verificación pendiente | Señales sintéticas, umbral por entrada y suma, silencio, retención y mezclas independientes. Cinco medidores estables costaron 0,0052 ms por actualización. | Contrastar con micrófono, capturadora y retorno físicos. |

### Integración y recorte de audio

- Corregí un falso positivo en `coin-jar-browser.mjs`. La vista previa inactiva podía conservar píxeles. Ahora se abre la ventana vertical y se comprueba el texto dibujado en su propio canvas después del cambio de escena. Con `--widgets` se verifica una instancia visible de chat, Neon Sign y Coin Jar por formato y en V retenida.
- En 90 muestras tras 10 de calentamiento, el p95 del tiempo de dibujo conjunto a 640 × 360 y 360 × 640 fue 0,1 ms de base, 1,2 ms con los tres widgets y 1,0 ms con V retenida y H nueva. Se midieron las llamadas de canvas, sin esperar la GPU. En otra prueba, FFprobe midió 29,97 fps H y 29,94 fps V en la grabación dual con tonos de intro y programa. Avatar Capture superó el mínimo de 28 fps decodificados en ambos formatos en esta ejecución. Estos resultados no garantizan la misma cadencia con cámara física o emisión pública.
- **Editor de recorte de audio adicional**. Un WAV sintético de cinco segundos conservó límites independientes tras la recarga en ruleta, regalos, seguidores, soundboard, música de escena, fuente de audio, intro, música de segmento y archivo de contenido. Pasaron la edición numérica, el arrastre sobre la onda, la reproducción acotada instrumentada, Escape y el restablecimiento. Edge estuvo silenciado. Queda la escucha física.
- La compatibilidad se probó con configuraciones heredadas sintéticas de transformaciones, episodios e intros. Se verificaron reconexiones y reinicios del navegador y del servidor, aislamiento de perfiles, revocación y ausencia de reenvío del historial. No se abrieron proyectos personales ni se emitió.

### Repetición desde la raíz

Node 24.22.3, Playwright local en `PLAYWRIGHT_PATH`, Edge y FFmpeg de Potaje Clipper. Las 160 pruebas de Node pasaron sin omisiones. Para la hoja de formas se redirigió la imagen a un temporal y para el desplazamiento se instrumentó la vista previa en memoria.

```powershell
node --test apps/avatar-screen/*.test.mjs apps/broadcast/tests/*.test.mjs
node apps/avatar-screen/forms-browser.mjs # Regenera comparativas/formas.png
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/windows/Test-WindowGroups.ps1
foreach ($test in 'audio-trim','audio-peaks','chat-requests-layout','tts-antispam','coin-jar','gifts','neon','avatar','direct-avatar','tab-focus','tiktok-resume','chat-window','direction','workspace','quick-audio','recording') {
  node "apps/broadcast/tests/$test-browser.mjs"
  if ($LASTEXITCODE) { throw $test }
}
node apps/broadcast/tests/coin-jar-browser.mjs --widgets
node apps/broadcast/tests/tab-focus-browser.mjs --background
```
