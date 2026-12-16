# Security and local data handling

## Assumptions and trust boundaries

Potaje Clipper is a single-user tool. Run it as a standard Windows user with maintained FFmpeg and an up-to-date browser. The workspace, installed Python and JavaScript dependencies, approved executable paths, model files and (if enabled) local Ollama daemon are trusted. A compromised local process operating as your user can read files and call the service. Keep the workspace out of public or shared directories and use normal Windows disk and account protections.

| Surface | Controls | Residual risk |
| --- | --- | --- |
| Browser to FastAPI | The server binds to IPv4 loopback. Exact Host and mutation Origin checks, Fetch Metadata checks, a random startup token, request size limits, no CORS grants, restricted CSP and resource policy. | Same-user local processes can impersonate a browser and read the session token. |
| Recording to decoder | Streamed copies under generated IDs. Signature detection, demuxer and local file protocol allowlists, MOV external references disabled, FFprobe metadata checks, subprocess timeouts and caps on size, pixels and stream count. | Native decoder bugs, slow inputs and malformed media can still cause failures. The app uses OS user permissions rather than a dedicated OS sandbox. |
| Workspace paths | No path input over HTTP. Known route identifiers, fixed internal names, reparse point checks, exclusive file creation and app-owned temporary directories. | Checks assume an app-owned workspace. A malicious local user process could race path checks or modify cached data. |
| Transcript and profile to model | Whisper runs with local weights. Optional Ollama requests go to a fixed loopback address with proxy bypass and redirects disabled. Prompt separates instructions and untrusted excerpts. Model gets no tools. Schema, IDs and score ranges are verified. | Prompt injection can influence recommendations and generated titles. User review remains necessary. A separately configured Ollama daemon is trusted and must run with cloud disabled. |
| Subtitle and export | Fixed FFmpeg filter and filenames, cleaned and time-bounded subtitle text, structured rendering settings, FFprobe verification and unique batch directories. | Complex Unicode and speech recognition errors can alter caption appearance or wording. |
| Dependencies | Exact direct pins, lockfiles, official registries in setup and no normal-startup installation. | Maintain the lockfiles and native FFmpeg build. An audit has limited coverage and can miss vulnerabilities. |

## Gameplay scan

The game field is bounded text used as a lookup key and escaped transcript vocabulary. Optional local Qwen receives it as untrusted context. No game name enters a path or command. The decoder reuses the file-only input restrictions and maps the first real video stream. Only the fixed raw output uses the stdout pipe. Each block has a timeout and output limit. Only validated numeric activity measurements persist in the visual cache. A corrupt cache is recomputed. No screen capture, access to game processes or external event service is needed.

## Integrity and lifecycle

The browser reads your original. The CLI opens it read-only. Import streams the bytes to a managed copy, records SHA-256, and probes the copy before creating an asset record. Analysis and export confirm the copy matches. Export writes into a staging directory and verifies every output before publishing a new batch. A previous batch stays available if a later export fails. Cancelled exports discard the files they created. Sudden process termination can leave staging files and a job marked interrupted.

Recordings, transcripts, and reports remain on disk. The application does not encrypt the workspace or automatically delete existing recordings or completed batches. Shut down before moving or backing up workspace files. Opening an exported clip in a third-party app is a separate action under your control.


## Local viewing and drafts

Windows uses a dedicated Edge profile under the current user's LocalAppData folder. The window watcher assigns the Potaje taskbar identity only to its matching profile and title. The app does not change the system default browser. Drafts are stored locally with each job. The optional preview cache holds a full playable copy of the recording. Give that folder the same privacy protections as the inputs. Only a token-protected mutation starts the worker. The preview uses a fixed ID-derived name and is published after verification. It is never the export source.
