# Microcosmos Royale · propuesta para probar en MasterRec

Para continuar la entrega de **Potaje Plaza**, seguir el [plan de trabajo y agentes](PLAN-POTAJE-PLAZA.md). Este documento conserva la visión futura.

Borrador de diseño. Los tiempos y cifras son hipótesis para el primer ensayo. No cambia la versión ni el plan de rendimiento de 1.8.

## La invitación al directo

«Escribe !entro y busca tu bolita. Cuando caiga la Galaxia, nos vamos todos al cielo. Allí hasta el más chiquito puede comerse al campeón».

1. **La plaza.** Al entrar aparece un caminante si la fuente da una identidad fiable. Quien llegó sin aviso puede escribir `!entro`. El primer mensaje apto también sirve. Una persona conserva color, silueta y apodo durante la sala. Su último comentario moderado reemplaza la burbuja durante cuatro segundos. Ocultar comandos, recortar a dos líneas y permitir silenciar o retirar. Máximo tres burbujas simultáneas, sin tapar al anfitrión.
2. **El golpe.** Una Galaxia confirmada golpea al Buñuelo. Queda aplastado un instante, su alma sube y aparece el Buñuelo Celestial entre nubes. Abajo, los caminantes se ponen alas. Ensayar con un botón privado. Tras ocho segundos volver al programa si el operador no da paso a la ronda. Otra Galaxia durante el gag suma un destello, sin reiniciar la escena.
3. **La mutación.** El operador pulsa «Iniciar ronda», con o sin regalo. Las bolitas se convierten en bacterias reconocibles. Se conservan sus rasgos al pasar de la plaza a la arena y al volver.
4. **El desenlace.** Al terminar, mostrar el podio durante cinco segundos. El ganador vuelve a la plaza con una corona hasta la siguiente ronda. Cerrar o cambiar de escena manualmente debe cancelar cualquier regreso automático pendiente.

## Una ronda de 90 segundos

| Tiempo | Qué pasa | Qué decide el espectador |
| --- | --- | --- |
| 0–15 s | Inscripción y cuenta atrás. Con dos personas, una nube móvil de nutrientes las reúne. | `!entro` reserva plaza. |
| 15–75 s | Cada bacteria busca comida por sí sola. Cada 10 s aparece una zona de alimento. | `!caza` busca presas, `!huye` evita rivales, `!come` vuelve a buscar comida. La orden dura hasta cambiarla. |
| 75–90 s | Aparece un último banquete en el centro y se cierra la entrada. | Arriesgar masa por el centro o proteger la ventaja. |

- Cada bacteria comienza con 10 de masa. Un nutriente suma 1. Al llegar a 15 aparecen cilios y a 25 una segunda membrana. Los cambios de forma ayudan a leer el peligro.
- Para absorber hace falta contacto y un 30 % más de masa. La ganadora recibe la mitad de la masa rival, redondeada hacia abajo. La otra vuelve como espora a los 3 s con masa inicial y 2 s de protección mutua. Gana la mayor masa final. Empates comparten puesto.
- Cada 25 likes nuevos de la sala cae una lluvia de comida, como máximo una cada 5 s. El primer total tras conectar sirve de referencia. Ignorar repeticiones y reajustar si el contador baja. Solo probar crecimiento individual cuando la fuente demuestre autoría y cantidad por persona.
- A partir de la segunda prueba, ensayar una habilidad por ronda con `!pulso` para empujar rivales cercanas. Primero validar si la latencia del chat permite reaccionar a tiempo.
- Ensayar hasta 50 participantes. Con mucha gente, repartir el alimento, reservar los nombres para acciones recientes y mostrar solo tres líderes. El excedente espera turno para la ronda siguiente. Con una persona, practicar contra un objetivo de masa.

## Voz y avatares por encargo

**Voz del anfitrión.** Probar un medidor colectivo con valores sintéticos. Al alcanzar la meta, aplicar robot, grave o helio al micrófono durante 15 s. Mostrar la cuenta atrás, impedir acumulación y restaurar el efecto anterior al terminar o cancelar. Respetar los cambios manuales. Separar el micrófono del lector de chat. Antes de automatizar, verificar el valor real de cada regalo, el cierre de racha y las condiciones de la plataforma. La cantidad de regalos por sí sola no indica monedas.

**Taller de avatares.** «Pásame tu idea y la convertimos en personaje». Probar en privado con una ficha de tres campos, criatura, accesorio y poder visual. Ejemplo, una arepa astronauta con una antena que florece al evolucionar. El operador revisa, arma una combinación de piezas disponibles, enseña la vista previa y la estrena en la plaza. Confirmar moneda, alcance, plazo y entrega antes de anunciar los $10. Sin cobros automáticos ni ventaja en partida.

## Qué falta en la conexión actual

En [la conexión directa](apps/broadcast/tiktok-direct.mjs) los likes llegan como total y aún no se escucha la entrada individual. [El comentario normalizado](apps/broadcast/web/tiktok-comment.mjs) identifica el mensaje, pero falta conservar el ID del autor. Primero validarlo con dos cuentas ficticias y el mismo apodo. Hasta entonces, el prototipo utiliza eventos simulados. Empezar con inscripción explícita por chat y dejar la aparición automática al entrar para una fuente que la confirme.

## Cómo integrarlo sin interrumpir el programa

- Broadcast mantiene una sola simulación por sala y procesa cada evento una vez. Cada formato dibuja la misma partida con encuadre independiente. En vertical, arena centrada con espacio para el anfitrión. En horizontal, arena completa y mensajes laterales. Mantener las reglas y posiciones en coordenadas comunes.
- Avatar Studio aporta al anfitrión y sus transformaciones. Los caminantes son dibujos ligeros en una fuente de Broadcast. Evitar una instancia de Avatar Studio por participante. Mantener el funcionamiento independiente de cada aplicación.
- Usar un identificador estable por sala y persona. Nunca fusionar por apodo. Sin identificación suficiente, mostrar solo actividad colectiva. Al cambiar de sala, limpiar participantes, textos y temporizadores. No guardar mensajes en el proyecto.
- Usar el evento de regalo ya filtrado antes de la cola visual. Verificar el identificador de Galaxia. Probar racha, duplicado y reconexión. Conservar el agradecimiento habitual. Si falta el personaje o la escena, omitir el gag y mantener el programa.
- Controles fuera del aire con botones para probar, iniciar, pausar y volver al programa. La salida no seleccionada sigue intacta. Un efecto de micrófono compartido requiere advertir qué salidas lo escucharán.

## Radio Plaza y sesiones largas

**Propuesta.** Una lista local variada mantiene la plaza sonando aunque nadie escriba. Solo entran pistas propias o con permiso documentado para los usos previstos, incluidos LIVE monetizado, grabación y clips cuando corresponda. Registrar alcance y vencimiento por pista. Una pista sin autorización confirmada queda fuera. Conservar el flujo actual de aprobación manual de YouTube Music en [Broadcast](apps/broadcast/README.md), separado de Radio Plaza.

1. Una gramola muestra el tema actual y tres opciones del catálogo. Durante los últimos 30 s del tema, cada participante vota con `!1`, `!2` o `!3`. El último voto sustituye al anterior. Solo contar una identidad estable por sala. Sin identidad fiable, mantener la rotación automática.
2. Al terminar, reproducir la más votada. En empate o sin votos, elegir la menos reciente entre las candidatas. Evitar las últimas cinco si hay repertorio suficiente. En la segunda versión, `!tema 07` propone un código del catálogo para la siguiente votación. Ignorar enlaces y texto libre. No exigir regalos para elegir.
3. Durante la partida, bajar el volumen y conservar la pista. Mostrar el resultado al volver a la plaza. Respetar silencio, pausa manual y mezcla independiente por salida. Si falla una pista, saltarla una vez y probar la siguiente. Si todas fallan, mantener el juego en silencio y avisar.

**Operación.** Probar ciclos de tres minutos de plaza, 90 s de partida y cinco segundos de podio. Con menos de dos inscritos mantener la plaza y ofrecer práctica. Mostrar cuándo el juego está automatizado. Si se pierde el chat, cancelar votos, ocultar burbujas, detener nuevas rondas y pasar a pausa con aviso al operador. No repetir regalos al reconectar. Requerir supervisión para reanudar tras un fallo prolongado. Prever aviso al móvil y cierre de emergencia verificable en el emisor real, incluido TikTok LIVE Studio si captura la ventana. Ocultar la escena no confirma el fin del LIVE.

**Antes de plantear operación sin presencia.** Revisar en el Centro de seguridad LIVE de la cuenta las condiciones de presencia, interacción y monetización. La [guía pública de TikTok](https://newsroom.tiktok.com/tiktoklive?lang=en-ZA) advierte de restricciones para contenido inauténtico o de baja calidad. No confirma que este formato pueda monetizarse sin anfitrión. Hasta comprobarlo, ensayar en privado y prever supervisión humana. Limitar los regalos a agradecimientos y efectos visuales, sin prometer pagos, premios ni ventajas.

**Ensayo privado de dos horas.** Simular sala vacía, 50 participantes, spam de votos, pérdida del chat, pista dañada y cierre del reproductor. Comprobar memoria y cadencia al principio y al final, ausencia de audio duplicado, respeto del silencio y recuperación sin repetir eventos. Validar por separado el aviso al móvil y la parada del emisor con un destino de prueba. Pendiente de implementación y medición.

## Orden de prueba

1. **Plaza privada.** Dos usuarios sintéticos con igual apodo y distinto ID, un mensaje repetido y otro bloqueado. Verificar que cada cual reconoce su personaje, que no se duplica y que el texto bloqueado nunca sale. Probar después con 12 y 50.
2. **Galaxia y regreso.** Simular el golpe y cancelar durante la subida. Verificar el regreso y repetir cambiando de escena a mano. Sin cortes de captura ni cambios en la otra salida.
3. **Arena.** Ronda reproducible con dos y con cincuenta. Comprobar órdenes, protección, ganador idéntico en ambos formatos y reinicio limpio. Comparar cadencia con y sin widget a 1080 × 1920, 30 FPS en el mismo equipo.
4. **Voz y taller.** Ensayar restauración, silencio y revisión de un encargo ficticio. Dejar la monetización pendiente de validación.

Referencias locales consultadas con `Get-Content` y `Select-String` en [plan](plan.md), [Broadcast](apps/broadcast/README.md), [Realización](apps/broadcast/REALIZACION.md), [voz](apps/broadcast/web/voice-processor.mjs) y [Avatar Studio](apps/avatar-screen/README.md). Diseño sin ejecución de pruebas de hardware, conexión a un LIVE ni publicación.
