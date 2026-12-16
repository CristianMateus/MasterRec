# Potaje Clipper

**Your footage. Your personality. Your AI editor.**

Potaje Clipper turns local recordings into reviewable highlights, caption files and vertical MP4 exports. The browser workbench and processing server run on your computer. Whisper runs on CPU by default. You can optionally use a local Ollama installation to refine the ranking.

## Start on this computer

Double-click **start.bat** in this directory. On Windows it opens http://127.0.0.1:8765 in a dedicated Edge app window with its own Potaje icon and profile. The default browser stays unchanged. If Edge is missing, the console prints the local address. Press **Ctrl+C** in its console to shut it down. Closing the Edge window leaves the server running.

1. **Import** a completed OBS, Aitum Vertical, gameplay or camera recording. Select the microphone track if there are several.
2. **Analyze** with Potaje Carcelario or another personality. Review the titles, descriptions, time ranges and ranking reasons. Edit the suggested posting text before export. The workbench starts with Whisper Base when available. Open **Options** to choose Small or enable **Use local Qwen ranking**. Both can add CPU time.
3. **Export** the selected clips at 30 or 60 FPS with SRT, burned-in captions plus SRT, or captions off. Each export creates its own folder with separate numbered MP4s, optional SRTs and a JSON report. The export panel shows its full path and offers **Download all MP4s** for one ZIP per batch.

### Reopening a long recording

Choose a job under **Recent jobs**. Selecting **Preview** while metadata loads queues the requested timestamp. **Ajustar** reuses the same video player. For H.264 footage with AAC or no sound, **Preparar vista rápida** can create one indexed MP4 in the workspace cache. This optional operation needs roughly the recording size in free space. It copies streams without re-encoding, can be cancelled and uses the processing worker while running. Keep the server open until it finishes. All jobs for this recording can reuse the copy. Analysis and export still use the verified workspace input.

### Series labels and local copies

Open **TikTok · título y textos** on a clip. Enter its publishing title and description, then choose the group setting, **Personalizar este clip** or **Sin textos en este clip**. Edit the upper and lower lines independently. **Guardar textos** saves the current job’s edits locally. Export also saves the draft. Existing exports are unchanged. No content is posted automatically.


Enable **Textos de TikTok arriba y abajo** before exporting. Set a series name and first number. Selected clips are numbered in the visible export order. The lower line starts with a short version of the posting title. Edit either line for an individual clip, clear it to hide it, or choose **Texto automático**. **Ver en 9:16** shows approximate placement. The two labels are permanent parts of the rendered MP4, independent of speech subtitles. Choose SRT or Off if you do not want center captions burned into the image. Font metrics, wrapping and emoji appearance can differ between the browser and FFmpeg.

In **Destino de exportación**, choose **Carpeta del grupo** or choose a separate folder for any clip. Each individual destination overrides the group. Optionally type a filename without a path. The browser saves MP4 and available SRT copies together and numbers conflicting names. Potaje keeps the verified batch in the configured export root. Leave the browser tab open until copying finishes. In a completed batch, **Guardar otra copia sin renderizar** lets you copy files again. Directory selection requires a browser with the directory picker such as desktop Chrome or Edge. Standard downloads remain available. Folder permissions are held only in the current workbench session. Saved text drafts persist in SQLite.

### Gameplay highlights

**Scan gameplay visuals** starts on in the workbench. Leave **Game** empty for any recording. Potaje compares two small grayscale frames per second, looks for unusual movement and combines it with speech and audio reactions. This can pick up silent action. The first pass decodes video and takes extra time. Uncheck the scan for a quicker audio and speech pass, or use **Options → Skip transcription and captions** for visuals and sound levels alone.

Type any game name to boost spoken mentions. Apex Legends, CS2, Elden Ring, Fortnite, GTA V, League of Legends, Minecraft, Rocket League, Valorant and Warzone also have English and Spanish vocabulary hints and a region to watch for HUD changes. These are approximate. A menu, overlay or camera cut can trigger the detector. It cannot read the scoreboard or confirm a win. Custom HUD layouts and very short events can be missed.

Review the **Screen activity** graph with its slider. The brightest bars mark the current clip. Switch between **Source** and **9:16 framing** to check the padded vertical composition. Captions appear in the rendered export. Changing the game or focus reuses cached frame measurements. Old jobs need a new analysis to get a graph.

For a first pass on gameplay, choose **Gameplay · clutches and fails** and enter a few phrases you say during the action, such as `sin balas, por la espalda, me mataron`. Each comma-separated cue matches a complete phrase in the transcript regardless of case. Scores are review priorities, not forecasts of audience engagement.

For a second pass, open **Recent jobs**, choose **New recording or reanalyze**, change the focus or cues and select **Analyze again**. Keeping the same recording, track, language, vocabulary and model revision lets the app reuse its transcript after the integrity check. A new job preserves the previous selections in history. The selected duration is a target. Automatic cuts longer than 15 seconds can shorten by up to a quarter to avoid splitting speech, with a 15-second floor.

### Adjust a saved clip

In **Highlights**, select **Ajustar** on an automatic or manual clip. Drag the left handle to change its start and the right handle to change its end. Click or drag on the timeline to move the playhead without changing the cut. With the timeline focused, use the arrow keys for 0.1-second steps. Drag **Antes** left or **Después** right to reveal more footage, up to the entire recording. **Centrar clip** restores 15 seconds of context per side where available. Enter a timestamp or use the 0.1-second buttons for finer changes. **Probar corte** previews the selection and **Últimos 3 s** checks the ending. Select **Guardar ajuste** to update that clip for future exports. To undo saved changes, reopen it, choose **Restaurar original** and save. The clip can be 0.25 to 180 seconds long within the recording.

Timing changes keep the same clip ID, posting suggestions and original ranking. Check the wording if you move the cut. Subtitles are generated from the existing transcript at export. Earlier MP4 and SRT files stay intact.

If a highlight was missed, expand **Trim or add a missed moment** under the player. To make a manual pick, open a completed job and use **Add at playhead** while reviewing the full recording, or enter the moment with **Add at timestamp**. The app saves the clip with up to five seconds of lead-in and uses the job's existing transcript. Reopen **Recent jobs** to work on the same recording. An identical upload under the same filename reuses a verified copy after transfer. Plan for enough free space to receive the full file during import.

For an exact cut, seek to the first frame in **Recording preview** and click **Set start**, then seek to the end and click **Set end**. You can also type either time. **Add custom clip** saves the chosen range with captions from the existing transcript. Custom ranges can last from 0.25 to 180 seconds. Select the custom clip in **Highlights** and export it with your chosen subtitle settings.

Each analysis can store up to 12 manual clips alongside the automatic suggestions. An export can include up to 12 selected clips. Auto and manual clips both receive up to three hashtag suggestions based on recognized terms and the active preset. Generated titles, descriptions, MP4 filenames and ZIP entries use those suggestions. Customized posting titles from the workbench retain the exact wording you enter. Add a hashtag in the title to give it priority over suggestions.

The desktop workbench starts with **Subtitles → Impact · center + SRT** at export (CLI `--subtitles social`). This burns centered white uppercase phrases with a thick black outline into the MP4. The SRT contains text and timing only. Impact must be installed locally for the same look. The regular burn option still uses the profile color and size. The sample in the export panel illustrates the font. Check the exported video for placement over gameplay.

Analyze again for the revised ranking and posting suggestions. The ranker gives extra weight to spoken setups followed by an outcome or reaction within the cut. Short Spanish lines about the outcome can become titles. The suggestions can include a moment tag such as #Glitch alongside the game and creator. Check names, outcomes and tags before posting.

Automatic ranking can prioritize phrases of surprise and laughter transcribed as words and put them near the beginning of a clip. Gameplay events that are only visible on screen still need human review.

### Improve Spanish transcription

Select your microphone track and use the Spanish-language Potaje Carcelario preset. In **Personality Studio**, add Bogotá slang, names and gaming terms that Whisper commonly misses to **Words Whisper should listen for**. Save the personality and analyze the clip again. Try **Higher accuracy · Whisper Small** for a slower transcription pass. A larger model and vocabulary guidance can help, but accuracy still depends on the recording and spoken words.

To install Whisper Small on another machine, run the explicit model setup with an internet connection. The model uses about 484 MB for weights and stays in the local workspace. Select Small under **Options** when Base misses speech. [Pinned Whisper Small conversion](https://huggingface.co/Systran/faster-whisper-small/tree/536b0662742c02347bc0e980a01041f333bce120)

```powershell
.venv\Scripts\python.exe scripts\fetch-model.py small
```

Open [the offline tutorial](docs/quick-start.html) in your browser for illustrated steps and recovery instructions.

## First-time setup on another Windows computer

Prerequisites are 64-bit Windows, Python 3.12 through [uv](https://docs.astral.sh/uv/), Node.js 24 LTS with npm, and a recent FFmpeg build with FFprobe, `libx264`, AAC and `libass`. Obtain the tools from their official download pages. The [FFmpeg download page](https://ffmpeg.org/download.html#build-windows) links to Windows builds. Put FFmpeg and FFprobe on PATH or put both executables in `.tools\ffmpeg\bin`. A project-local FFmpeg build takes precedence when present.

Run **setup.bat** once while online. It syncs the locked Python environment, fetches the pinned multilingual Whisper base weights into `workspace\models`, installs the locked npm tree and builds the interface. It creates project-local caches, downloads dependencies from package repositories and runs the doctor command. It leaves OS settings and OBS alone. Daily startup uses the installed environment and built frontend without downloads.

For optional semantic ranking, use [Ollama](https://docs.ollama.com/) on `127.0.0.1:11434` with the local `qwen2.5:7b` tag. Disable Ollama cloud functionality in your Ollama configuration before use. The optional reranker runs on CPU and can take a minute or more. The built-in ranker works independently of Ollama.

## Commands

Use these in PowerShell from the project directory after setup. The equivalent prefix is `.venv\Scripts\python.exe -m potaje.cli` when using the installed environment directly.

```powershell
uv run --no-sync potaje doctor
uv run --no-sync potaje benchmark
uv run --no-sync potaje analyze "C:\Videos\stream.mkv" --top 3 --visual --game "Rocket League"
uv run --no-sync potaje analyze "C:\Videos\stream.mkv" --whisper-model small
uv run --no-sync potaje process "C:\Videos\stream.mkv" --top 3 --subtitles burn
uv run --no-sync potaje --nvenc serve
```

Quit the browser server before using the CLI analysis, processing or benchmark commands. NVENC is opt-in with CPU fallback. For the browser launcher use `start.bat --nvenc`.

## Workspace and formats

The app defaults to `workspace` for data and `workspace\exports` for clips. A local installation can set absolute, separate paths in `.local\storage.json` using the keys `workspace` and `exports`. Configure existing local directories and close Potaje before migrating any data. Whisper weights stay under the project’s `workspace\models`. On the configured Windows checkout, the managed workspace is `D:\YouTube\Potaje Carcelario\.potaje-workspace` and the export root is `D:\YouTube\Potaje Carcelario\clips`.

| Location | Contents |
| --- | --- |
| `backend/potaje/` | API, processing pipeline, media and AI adapters, storage and CLI |
| `backend/tests/`, `frontend/src/*.test.tsx` | Automated verification |
| `frontend/src/` | React workbench and Personality Studio |
| `workspace/inputs/` | App-owned, hashed copies of imported recordings |
| `workspace/jobs/`, `workspace/cache/` | Per-job transcripts and cached analysis |
| `workspace/potaje.sqlite3` | Assets, jobs, profile snapshots and active preference |
| `workspace/exports/` | Unique output batches, each with a JSON report |
| `workspace/models/` | Local Whisper weights |

Import MP4, MOV, MKV, WebM or AVI up to 32 GiB and eight hours. Actual support depends on the media streams and FFmpeg build. Browser preview depends on browser codecs. Exports use 1080×1920, H.264 and AAC when an audio track exists. Horizontal sources fit inside the vertical canvas with padding. The workspace needs free space for the local copy, temporary audio and exports.

## Development and verification

Use `uv sync --locked` to install development tooling. Run `uv run --no-sync ruff check backend scripts`, `uv run --no-sync pytest`, and `npm test` followed by `npm run build` from `frontend`. Use [the test report](docs/verification.md) for the exact smoke test and machine results.

- [Architecture presentation](docs/architecture-presentation.html)
- [Security and local data handling](docs/security.md)
- [Architecture decisions and dependency licenses](DECISIONS.md)
- [Roadmap](ROADMAP.md)


