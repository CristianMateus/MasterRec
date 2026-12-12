# Potaje Clipper

**Your footage. Your personality. Your AI editor.**

Potaje Clipper turns local recordings into reviewable highlights, caption files and vertical MP4 exports. The browser workbench and processing server run on your computer. Whisper runs on CPU by default. You can optionally use a local Ollama installation to refine the ranking.

## Start on this computer

Double-click **start.bat** in this directory. It opens http://127.0.0.1:8765 after the server starts. Press **Ctrl+C** in its console to shut it down. Closing the browser tab leaves the server running.

1. **Import** a completed OBS, Aitum Vertical, gameplay or camera recording. Select the microphone track if there are several.
2. **Analyze** with Potaje Carcelario or another personality. Review the titles, descriptions, time ranges and ranking reasons. Edit the suggested posting text before export. **Use local Qwen ranking** starts enabled in the desktop workbench. If local Qwen is unavailable, analysis automatically uses the built-in ranking. Uncheck it for faster analysis.
3. **Export** the selected clips at 30 or 60 FPS with SRT, burned-in captions plus SRT, or captions off. Each export creates its own folder with separate numbered MP4s, optional SRTs and a JSON report. The export panel shows its full path and offers **Download all MP4s** for one ZIP per batch.

If a highlight was missed, open a completed job and use **Add at playhead** while reviewing the full recording, or enter the moment with **Add at timestamp**. The app saves the clip with up to five seconds of lead-in and uses the job's existing transcript. Reopen **Recent jobs** to work on the same recording. An identical upload under the same filename reuses a verified copy after transfer. Plan for enough free space to receive the full file during import.

For an exact cut, seek to the first frame in **Recording preview** and click **Set start**, then seek to the end and click **Set end**. You can also type either time. **Add custom clip** saves the chosen range with captions from the existing transcript. Custom ranges can last from 0.25 to 180 seconds. Select the custom clip in **Highlights** and export it with your chosen subtitle settings.

Each analysis can store up to 12 manual clips alongside the automatic suggestions. An export can include up to 12 selected clips. Auto and manual clips both receive up to three hashtag suggestions based on recognized terms and the active preset. On export, the hashtags are included in the posting title, description, MP4 filename, and ZIP entry. Add a hashtag in the title to give it priority over suggestions.

The desktop workbench starts with **Subtitles → Impact · center + SRT** at export (CLI `--subtitles social`). This burns centered white uppercase phrases with a thick black outline into the MP4. The SRT contains text and timing only. Impact must be installed locally for the same look. The regular burn option still uses the profile color and size. The sample in the export panel illustrates the font. Check the exported video for placement over gameplay.

Analyze again for the revised ranking and posting suggestions. The ranker gives extra weight to spoken setups followed by an outcome or reaction within the cut. Short Spanish lines about the outcome can become titles. The suggestions can include a moment tag such as #Glitch alongside the game and creator. Check names, outcomes and tags before posting.

Automatic ranking can prioritize phrases of surprise and laughter transcribed as words and put them near the beginning of a clip. Gameplay events that are only visible on screen still need human review.

### Improve Spanish transcription

Select your microphone track and use the Spanish-language Potaje Carcelario preset. In **Personality Studio**, add Bogotá slang, names and gaming terms that Whisper commonly misses to **Words Whisper should listen for**. Save the personality and analyze the clip again. Try **Higher accuracy · Whisper Small** for a slower transcription pass. A larger model and vocabulary guidance can help, but accuracy still depends on the recording and spoken words.

To install Whisper Small on another machine, run the explicit model setup with an internet connection. The model uses about 484 MB for weights and stays in the local workspace. The app prefers Small when installed, and **Fast · Whisper Base** remains selectable. [Pinned Whisper Small conversion](https://huggingface.co/Systran/faster-whisper-small/tree/536b0662742c02347bc0e980a01041f333bce120)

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
uv run --no-sync potaje analyze "C:\Videos\stream.mkv" --top 3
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


