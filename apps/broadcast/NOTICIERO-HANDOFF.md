# MasterRec · Handoff para planificar un noticiero

## Mensaje para pegar en la próxima sesión de ChatGPT

Quiero diseñar un modo de noticiero en MasterRec Broadcast partiendo de Episodios y Realización. Trabajo solo, produzco en horizontal y vertical, grabo y hago directos. Necesito ver mi guion privado, el programa y las acciones más importantes a la vez. Quiero pasar de una noticia a otra sin buscar pestañas ni exponer notas o material sin revisar. Ayúdame a planificar primero. Entrega una escaleta de ejemplo, un boceto del editor y del panel en vivo, el modelo de datos compatible con episodios existentes y un plan por fases con pruebas de aceptación. Distingue lo que ya existe de lo que propones. Pregúntame solo por decisiones editoriales o de operación que cambien el diseño. No implementes todavía.

## Base disponible en 1.6

- Broadcast ya permite preparar episodios, ordenar segmentos, escribir guiones privados, elegir escena, duración opcional, aviso y transición. Ver [Episodios](EPISODIOS.md).
- Multimedia permite preparar archivos o capturas y revisar encuadres por formato. Una pestaña puede necesitar reconexión. El presentador permite recuperarla antes de avanzar.
- Realización ofrece secuencias, animaciones de capas, títulos, cintillo, ruleta y efectos de sonido. El panel derecho reúne guion y acciones. Ver [Realización](REALIZACION.md) y [Broadcast](README.md).
- Cada formato puede mantener una escena diferente al aire. RTMP incluye la mezcla. La ventana vertical y la cámara virtual transportan imagen. Las pruebas se hacen con perfiles temporales y receptores locales.

## Propuesta para discutir

Usar una plantilla de episodio «Noticiero». Convertir un segmento en una noticia opcionalmente. Probar primero un programa ficticio de diez minutos.

| Inicio | Duración | Bloque | Qué hace el operador |
| --- | --- | --- | --- |
| 00:00 | 00:15 | Apertura | Lanzar una cabecera y comprobar el primer titular |
| 00:15 | 00:45 | Titulares | Avanzar tres tarjetas con atajo |
| 01:00 | 03:00 | Noticia principal | Mostrar imagen, fuente y fecha, retirar el rótulo y comentar |
| 04:00 | 02:30 | Segunda noticia | Dar paso a un clip revisado y volver al presentador |
| 06:30 | 03:00 | Contexto | Comparar dos datos, mostrar cintillo y separar opinión de hechos |
| 09:30 | 00:30 | Cierre | Ocultar gráficos y cerrar el programa |

**Preparación.** A la izquierda, escaleta reordenable con tiempo restante. Al centro, titular, bajada, guion privado y medios. A la derecha, miniaturas H/V con áreas seguras. Separar URL privada y crédito público. Guardar fecha, estado de verificación, derechos de uso del recurso, responsable y alternativa si falla. Permitir duplicar el formato del programa sin copiar sus noticias.

**En directo.** Mantener el programa visible. En el panel lateral, mostrar noticia actual y siguiente, tiempo, estado del recurso y botones para tomar, omitir, retirar rótulo o volver al presentador. Preparar «Última hora» en privado, confirmar para emitir y permitir volver al punto anterior. El reloj avisa sin cambiar de tema automáticamente.

**Identidad visual y sonora.** Diseñar una familia de cabeceras, separadores, rótulos, créditos, mapas y cintillos por formato. Definir entrada, permanencia y salida. Para una transición, permitir un efecto de sonido de biblioteca elegido por el operador con volumen, punto de disparo y escucha privada. Reproducirlo una sola vez al confirmar el paso aunque se pinten dos formatos. Cancelar acciones pendientes al saltar o volver. Incluir corte limpio si falta un recurso.

## Orden sugerido y criterios

1. Prototipo editorial. Ensayar la escaleta con escenas actuales. Abrir un episodio anterior sin migraciones destructivas. Ninguna nota, URL privada o control debe terminar en programa.
2. Plantillas de noticia y gráficos. Validar titulares largos, créditos legibles y encuadres independientes a 720p y 1080p. Probar ambos formatos y una salida retenida.
3. Transiciones y sonido. Comprobar avance rápido, doble clic, silencio, cancelación, reconexión y ausencia de audio duplicado. Si falla la pestaña, conservar el programa actual.
4. Operación en vivo. Ensayar interrupción y regreso, registrar tiempos para clips y medir 30 minutos de grabación y dos horas de RTMP local. Revisar fps, sincronía, memoria y continuidad de audio antes de una emisión real.

## Decisiones abiertas

- ¿El estilo principal es un boletín breve, un noticiero con análisis o una reacción en vivo?
- ¿Qué gráficos deben salir automáticamente y cuáles requieren confirmación?
- ¿Horizontal y vertical cuentan siempre la misma noticia? ¿Dónde se inicia el directo de TikTok?
- ¿Se necesita importar noticias desde un documento o basta la edición local para la primera versión?

Si la nueva sesión no tiene acceso al repositorio, adjunta este documento, EPISODIOS.md y REALIZACION.md. Omite perfiles, claves, grabaciones, guiones y enlaces privados.
