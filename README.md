# MasterRec

La iniciativa 1.5 incorpora [Realización en Broadcast](apps/broadcast/REALIZACION.md) para dirigir escenas, animaciones y secuencias en horizontal y vertical. Consulta [AGENTS.md](AGENTS.md) para trabajar en el repositorio.

MasterRec reúne las herramientas locales de producción de streaming y video. Cada aplicación conserva su propio arranque y sus dependencias.

| Aplicación | Arranque en Windows | Uso |
| --- | --- | --- |
| [B-roll Studio](apps/b-roll/) | `apps\b-roll\Start Studio.cmd` | Reproducir imágenes y videos como fuente de OBS |
| [Avatar Studio](apps/avatar-screen/) | `apps\avatar-screen\Launch-Avatar-Studio.ps1` | Capturar el avatar y controlar los widgets de escena |
| [Potaje Clipper](apps/potaje-clipper/) | `apps\potaje-clipper\start.bat` | Analizar grabaciones y exportar clips |
| [MasterRec Broadcast](apps/broadcast/) | `apps\broadcast\Start Broadcast.cmd` | Componer, grabar y transmitir en horizontal y vertical |

Las instrucciones de instalación están en el README de cada aplicación. Los archivos importados de B-roll, los modelos de Whisper, las dependencias instaladas y la configuración local de Potaje están excluidos de Git. Potaje conserva en su configuración local las rutas externas de su historial y sus exportaciones.
