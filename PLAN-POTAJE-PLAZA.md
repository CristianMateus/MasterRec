# Potaje Plaza · plan de entrega

**Primera entrega verificada en local.** PP05 y PP06 quedan como ampliaciones opcionales. El prototipo está en el árbol local de trabajo. La primera entrega termina en PP04. Los pasos PP05 y PP06 pueden esperar. [Microcosmos](MICROCOSMOS.md) reúne ideas futuras de juegos y radio. No forman parte de esta entrega.

## Objetivo de la primera prueba privada

Desde Avatar Control Center de Broadcast, el operador puede ver una prueba privada y elegir en qué salidas aparecen los visitantes. Cada persona es una bolita con foto circular, brazos y piernas que camina junto al Buñuelo. Si envía una Rosa, su personaje lleva flores unos segundos. Con la plaza apagada el programa sigue como antes.

## Proceso para cada sesión

1. El Tech Lead lee [AGENTS.md](AGENTS.md), [Uso de agentes y cuota](plan.md#uso-de-agentes-y-cuota), [README](README.md), [instrucciones de Broadcast](apps/broadcast/AGENTS.md), [README de Broadcast](apps/broadcast/README.md) y [Realización](apps/broadcast/REALIZACION.md). Si toca Avatar Studio, revisar también su [README](apps/avatar-screen/README.md) e instrucciones locales. Ejecutar `git status -sb` y preservar los cambios ajenos, incluidos archivos sin seguimiento.
2. Retomar la primera casilla abierta. Solo el Tech Lead delega. Trabaja solo por defecto y comprueba los modelos antes de convocar especialistas. Máximo tres plazas de subagentes, esfuerzo medio como máximo. Usar GPT-6.2 Sol para Software, UI/UX y QA, GPT-6.3 Astra para Tech Lead, AI, Performance y Native. Si falta el modelo, el Tech Lead asume el trabajo.
3. Para cada delegación, dar objetivo, archivos exclusivos, aceptación y evidencia previa. Un responsable por pregunta, contexto mínimo y reutilización del mismo especialista en seguimientos. El Tech Lead integra, verifica y registra una sola vez. Evitar trabajo simultáneo sobre el mismo archivo y ejecutar ensayos de carga de uno en uno.
4. Registrar abajo qué se probó, comandos, resultados, limitaciones y siguiente paso. Marcar solo lo comprobado. Usar perfiles temporales, medios y eventos sintéticos. Sin LIVE real, publicación ni etiquetas.

## Orden y aceptación

- [x] **PP01 · Comprobar el prototipo.** Tech Lead. Revisar `apps/broadcast/web/avatar-plaza.mjs`, `studio.mjs`, `tiktok-chat.mjs`, `tiktok-direct.mjs` y `tests/direct-provider.mjs` en Broadcast. Añadir pruebas de plaza. Una entrada y un comentario de la misma cuenta producen un solo personaje. Dos ID con igual apodo permanecen separados. Probar ráfaga, límite de seis, salida a los 90 s de inactividad, vaciado, reconexión y cambio de sala. La demostración privada nunca llega a programa.
- [x] **PP02 · Personajes con foto.** `software_engineer` para trasladar identidad y foto desde el conector y reutilizar la carga validada de avatares. `ui_ux_designer` para el dibujo en `web/avatar-plaza.mjs` y los controles en `web/index.html` y `web/style.css`. Acordar el contrato antes de dividir el trabajo. Dibujar cara genérica si falta la foto o falla. Ignorar descargas tardías al cambiar de sala. Sin guardar fotos ni datos de visitantes en el proyecto. Verificar pasos, brazos y piernas visibles en ambos formatos, sin tapar al anfitrión.
- [x] **PP03 · Rosas.** `software_engineer` revisa el evento de regalo normalizado según [TIKTOK-GIFTS.md](apps/broadcast/TIKTOK-GIFTS.md). El Tech Lead conecta el evento a la plaza y conserva las alertas actuales. Comprobar el ID de Rosa y del remitente en la misma sala. Una racha cerrada produce un solo ramo temporal. Duplicados, actualizaciones intermedias o datos ambiguos no atribuyen rosas a otra persona. Si hay sitio, admitir al remitente identificado aunque se haya omitido su entrada.
- [x] **PP04 · Ensayo de entrega.** `qa_engineer` verifica de forma independiente en Edge el recorrido completo con datos ficticios. Probar H, V, ambas, programa retenido, escena sin Avatar Capture, cambio de escena, apagado y demo privada. Comparar el mismo escenario con cero y seis visitantes a 1080 × 1920 y 30 FPS. Convocar a `performance_engineer` si hay regresión o mediciones ambiguas y a `native_engineer` solo si la evidencia apunta a Windows nativo. Documentar qué falta probar en hardware real.
- [ ] **PP05 · Gestos opcionales.** Validar con Software si el proveedor entrega autor, cantidad y evento distinguible para likes y compartidos. Pulgar arriba por like atribuible. Pancarta al alcanzar un umbral de compartidos por persona, por definir tras medir. Nunca asignar totales de sala a un individuo. Sin evidencia fiable dejar desactivado el gesto correspondiente.
- [ ] **PP06 · Burbujas opcionales.** Último mensaje apto, dos líneas, con caducidad y retirada manual. Consultar a `ai_engineer` si hace falta evaluar moderación adicional. Mantenerlas desactivadas hasta probar bloqueos y legibilidad.

## Registro y relevo

**Inicio · PP01 pendiente.** Existe una base local con controles por formato, prueba privada, caminantes genéricos y eventos de entrada o comentario con ID. Durante el prototipo pasaron 145 de 145 pruebas de Broadcast con Node 24.22.3, desde `apps/broadcast` con `node --test tests/*.test.mjs`. Ese resultado no verifica el dibujo ni la entrega real de TikTok. Pendientes las pruebas específicas de plaza y Edge. Para integración usar el proveedor simulado de `tests/direct-avatar-browser.mjs` y Playwright local. El Node 18 del PATH no incluye todas las API de prueba.

Al cerrar cada paso, añadir una fila con el resultado y la siguiente acción.

| Paso | Responsable y decisión | Comando y evidencia | Límites y siguiente acción |
| --- | --- | --- | --- |
| Inicio | Tech Lead · alcance mínimo | 145/145 en suite previa | PP01 · pruebas específicas y demo aislada |
| PP01 | Tech Lead · prototipo conservado sin cambios de producción | Desde apps/broadcast con Node 24.22.3, `node --test tests/*.test.mjs` pasó 148/148. `node tests/avatar-plaza-browser.mjs` pasó en Edge con PLAYWRIGHT_PATH apuntando al módulo Playwright local, puertos 24976 y 24977 y direct-provider. Entrada y comentario del mismo ID, apodos iguales con ID distintos, ráfaga de 500, seis plazas, sustitución a los 5 s, caducidad a los 90 s desde la última actividad, vaciado, apagado, reconexión y cambio de sala. Demo visible y apodos de prueba ausentes del compositor H, V y ambas. | Reloj simulado para los límites. Programa retenido probado con holdProgram y draw sobre lienzos temporales. Sin grabación, LIVE, dispositivos físicos ni medición de FPS. PP02 · identidad y foto. Ensayo completo en PP04. |
| PP02 | Software trasladó ID y foto opcional y reutilizó el cargador de seguidores. UI/UX dibujó el círculo y la cara genérica y confinó los caminantes al borde inferior de Avatar Capture. El Tech Lead acordó el contrato e integró las pruebas. Una carga por estancia con bitmaps en memoria. | Desde apps/broadcast con Node 24.22.3, `node --test tests/*.test.mjs` pasó 149/149. `node tests/avatar-plaza-browser.mjs` y `node tests/direct-avatar-browser.mjs` pasaron en Edge con PLAYWRIGHT_PATH local. Se comprobó recorte central, brazos y piernas, pasos en H/V, dibujo inferior, fallback tras rechazo, demo aislada y descarte de una descarga completada después del cambio de sala. | Foto sintética servida al navegador y URL rechazada por la ruta local. Queda por validar encuadre con hardware real y medir rendimiento en PP04. PP03 · Rosas. |
| PP03 | Software revisó el contrato, el cierre y la deduplicación. El Tech Lead integró Rosa 5655 con un ramo de 6,5 s por visitante. Una racha cerrada con ID estable se atribuye al remitente numérico en la sala activa. Los regalos no desalojan a otro visitante. | Desde apps/broadcast con Node 24.22.3, `node --test tests/*.test.mjs` pasó 151/151. `node tests/avatar-plaza-browser.mjs` y `node tests/direct-avatar-browser.mjs` pasaron en Edge con PLAYWRIGHT_PATH local. Se comprobaron racha abierta, cierre duplicado, atribución, ocupación, caducidad, H/V y regresión de alertas de regalos. | Proveedor simulado, sin LIVE ni hardware real. PP04 · ensayo independiente y comparación de rendimiento. |
| PP04 | QA verificó el recorrido en Edge y el Tech Lead comparó la ventana vertical clásica con cero y seis visitantes. | Desde apps/broadcast con Node 24.22.3 y PLAYWRIGHT_PATH local, `node --test tests/*.test.mjs` pasó 151/151. `node tests/avatar-plaza-browser.mjs` pasó con cambio real de escena, programa vertical retenido y regreso a H/V. `node tests/avatar-plaza-cadence-browser.mjs` pasó la comparación de abajo. | Primera entrega lista para la prueba privada. PP05 y PP06 opcionales. |

### Cadencia de la ventana vertical en PP04

Edge 159.0.4402.78 en Windows, Ryzen 5 3400G y GTX 1660 SUPER instalada. Lienzo de 1080 × 1920, objetivo de 30 FPS, mismo Buñuelo enlazado desde Avatar Studio y la misma escena. Perfiles temporales, proveedor simulado y seis fotos sintéticas con apodos visibles. Cuatro muestras consecutivas de diez segundos, con dos segundos de estabilización tras cada cambio. Demo cerrada durante la comparación.

| Visitantes | Fotogramas compuestos | FPS | p95 entre fotogramas | Intervalo máximo | p50 / p95 de dibujo |
| --- | --- | --- | --- | --- | --- |
| 0 | 300 | 30,00 | 35 ms | 35 ms | 0,20 / 0,30 ms |
| 6 | 300 | 30,00 | 35 ms | 36 ms | 0,50 / 0,90 ms |
| 6 | 300 | 29,99 | 35 ms | 36 ms | 0,60 / 0,90 ms |
| 0 | 300 | 30,00 | 35 ms | 36 ms | 0,40 / 0,60 ms |

No hubo intervalos de 100 ms o más. El tiempo de dibujo mide la llamada de composición en el navegador, no la entrega del vídeo codificado ni el coste completo en GPU. Pendiente en hardware real la cadencia de una sesión larga con capturadora, cámara virtual o LIVE Studio y grabación simultánea. El ensayo local tampoco confirma la recepción en un LIVE de TikTok.

## Ampliación de paseo y mobiliario

El operador dibuja una ruta horizontal y marca sus apoyos sobre el encuadre de Avatar Capture. Cada escena conserva su configuración por formato. Una escena sin ajustes conserva la franja inferior original. Las guías son controles del editor. El proyecto guarda la geometría y los puntos, mientras que los visitantes, fotos y acciones viven en memoria.

| Elemento de Avatar Studio | Interacción | Alcance |
| --- | --- | --- |
| Sofá de Terapia con Potaje | Acercarse, subir, sentarse un momento y regresar | Primera ampliación |
| Television y Retro TV | Acercarse, saltar al borde marcado, asomarse y regresar. Colocar el punto sobre el marco permite mantener despejada la pantalla. | Primera ampliación |
| Carpet | Usar la alfombra como recorrido al situar la guía sobre ella | Disponible con el editor de ruta |
| Cat 1, Cat 2 y Cheems | Acercarse y saludar | Posible ampliación con puntos específicos |
| Coffee table, Candle table y chimenea | Pararse junto al mueble o usarlo como extremo del paseo | Posible ampliación. El operador conserva el control sobre el encuadre, la luz y las capas. |
| Neon Sign, Christmas lights, News ticker, timer, ruleta y contador | Pueden quedar fuera del recorrido para que los visitantes dejen libres los textos y controles | Mantener su operación actual |

Broadcast recibe un vídeo compuesto. El operador marca el sofá y la TV en cada encuadre. Si mueve u oculta un mueble dentro de Avatar Studio, puede recolocar o desactivar su punto. Un visitante puede ocupar cada punto durante un turno. El reloj del compositor decide cuándo comienza otra interacción en cada salida. El ensayo usa escenas y eventos locales.

### Configurar el paseo en Broadcast

1. Selecciona la escena y el formato que quieres editar.
2. En **Avatar Control Center → Plaza de visitantes**, pulsa **Editar zona de paseo**. Arrastra los extremos de la guía y usa el tirador central para subirla o bajarla.
3. Activa **Sofá · sentarse** o **TV · asomarse** y coloca el punto sobre el asiento o el marco de la TV. Pulsa **Aplicar**. Repite el ajuste en el otro formato si lo usas.
4. Para retirar los puntos y volver al recorrido original, pulsa **Usar borde inferior** y después **Aplicar**.

### Verificación de la ampliación

Software implementó la ruta y las interacciones. UI/UX implementó el editor. QA verificó de forma independiente el recorrido con Terapia con Potaje y Retro TV en Edge. Se comprobó el guardado independiente en horizontal y vertical, el arrastre real del punto TV, el salto y regreso, la recarga, la restauración por formato y la ventana vertical retenida. La guía mantuvo idéntico el lienzo limpio.

Desde `apps/broadcast`, se ejecutaron con Node 24.22.3 y Playwright local:

- `node --test tests/*.test.mjs` · 155 de 155.
- `node tests/plaza-walk-browser.mjs` y `node tests/avatar-plaza-browser.mjs` · aceptación y regresión en Edge con temporales y visitas simuladas.
- `node tests/avatar-plaza-cadence-browser.mjs` · el recorrido original mantuvo 30 FPS con cero y seis visitantes a 1080 × 1920. El intervalo máximo fue 36 ms en las cuatro muestras. La prueba de cadencia cubre la franja original, mientras que la prueba funcional cubre los saltos y posturas.

Quedan pendientes un ensayo de carga con los puntos activos durante una sesión larga y la comprobación con dispositivos físicos.
