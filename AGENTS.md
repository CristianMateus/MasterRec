# MasterRec

MasterRec reúne aplicaciones locales para que una persona pueda producir un directo y convertir grabaciones en clips. El objetivo de 1.5 es dirigir escenas y momentos del programa sin perder la continuidad del directo ni el control individual de cada salida.

- Lee el README de la raíz y el de la aplicación afectada. Respeta los AGENTS.md más específicos. Cada aplicación conserva su arranque, dependencias y almacenamiento.
- Broadcast compone y emite. Avatar Studio produce el avatar y widgets. B-roll Studio reproduce recursos. Potaje Clipper procesa copias de grabaciones. Mantén compatibles las conexiones entre aplicaciones y permite usarlas por separado.
- Preserva proyectos anteriores, grabaciones y recursos. Mantén privados perfiles, claves, registros y modelos. Usa datos sintéticos y perfiles temporales en pruebas. No emitas a canales reales para probar.
- Revisa git status antes de editar. Separa cambios ajenos. Documenta las decisiones, comandos de verificación y limitaciones de hardware. Publica cambios y etiquetas solo cuando se solicite.
- Para MasterRec 1.8, consulta «Uso de agentes y cuota» en plan.md. El Tech Lead trabaja solo por defecto. Cuando una tarea independiente requiera especialización, delega en un subagente si el beneficio justifica el contexto adicional o si el usuario lo solicita.
- Usa `software_engineer` para lógica e integraciones acotadas, `ui_ux_designer` para flujos, controles y widgets, y `ai_engineer` para TTS, pronunciación, moderación o inferencia. Para rendimiento, Windows nativo y validación independiente usa `performance_engineer`, `native_engineer` y `qa_engineer`, respectivamente.
- Solo el Tech Lead delega. Envía el objetivo, archivos asignados, criterio de aceptación y evidencia previa con el contexto mínimo. Reutiliza al especialista para seguimientos. El Tech Lead integra, verifica y documenta una sola vez.
- Usa esfuerzo medio como máximo salvo petición expresa del usuario. Usa GPT-6.2 Sol para Software, UI/UX y QA, y GPT-6.3 Astra para Tech Lead, AI, Native y Performance. Comprueba la disponibilidad del modelo antes de delegar. Si falta, resuelve el encargo con el agente principal.
