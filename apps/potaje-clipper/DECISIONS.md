# Architecture decisions

## One loopback process with one worker

Serving the bundled browser UI from FastAPI avoids a development server or CORS configuration during daily operation. A single cancellable worker serializes the heavy stages. SQLite stores profile settings, validated ingest records and jobs. Each job captures a profile snapshot. A process lock prevents concurrent writers across CLI and browser sessions.

## Controlled import copies

The browser supplies file bytes instead of a filesystem path. The CLI reads the explicitly supplied source and uses the same copying pipeline. A managed copy gives FFmpeg a stable input, avoids arbitrary-path APIs and lets the engine check SHA-256 at stage boundaries. This uses additional disk space. Files are retained for review and retry.

## Practical inference

Whisper Base and Small use CPU int8 and Silero VAD in a child process. Input uses 90-second audio blocks and bounded transcript output. FFmpeg extracts the selected track once. Cache identity includes the source hash, track, language, model and model file revision, and vocabulary hints. Existing Base caches remain valid when the vocabulary field is empty. Hints steer decoding without requiring a voice recording or training session. Qwen ranks up to four non-overlapping candidates and can only score existing IDs. CPU inference completed the test after GPU-assisted runs stalled. Heuristic ranking combines phrasing, speech coverage and relative audio events. Per-job focus and literal cues only affect ranking, so the same transcription cache can serve different searches. The built-in scorer checks complete transcript segments for hooks, outcomes and spoken cues, penalizes downtime and split speech, and can shorten long windows at segment edges. Base is the fast desktop default and Qwen is opt-in. Its scores guide review. Exclusions and free-text instructions are soft editorial inputs for Qwen, with no automatic moderation gate.

## Gameplay analysis

The desktop enables visual scanning by default. Legacy API clients and CLI calls retain the prior behavior unless they request visual analysis. FFmpeg samples 64 × 36 grayscale video twice per second in bounded five-minute blocks. NumPy measures full-frame and regional changes. A rolling median reduces the influence of continuous movement. Localized changes count more for a matching game preset. Spoken title and vocabulary matches are literal. Ranking can use these signals without Qwen or Whisper.

The visual-v1 cache uses the source digest and duration. It stores five integers per second, independent of game, track, profile, model and transcript. The job stores a graph with up to 120 bins. Cache misses run only on the verified workspace copy. Cancellation propagates. A failed scan adds a notice and leaves the other ranking signals available. No game hooks, account, remote service, new package or weight download is involved.

## Vertical rendering

Scale to fit and pad, using FFmpeg rotation handling and square output pixels. Preserve every part of the frame. Use H.264 and AAC, with CPU libx264 by default and NVENC as an option. SRT cues are clipped to the selected window and start at zero relative to the clip. Timings follow Whisper segments, with long lines divided by token groups. The optional social export uses a fixed Impact style with centered, outlined uppercase phrases. The font comes from the host and is not bundled. No user-supplied font or filter syntax enters the renderer. Branding notes are stored and available to Qwen. The MVP exports clean video without a watermark renderer.

Posting copy starts with a hook and excerpt-based description, and users can edit both during review. Each export stores the selected text in MP4 tags and its JSON report. Batch downloads stream the already-rendered MP4s as an uncompressed ZIP without rerendering or writing a second copy to the workspace.

## Series text and destination choices

Optional per-clip labels use an application-generated ASS file with fixed styles and a fixed staging filename. User text is bounded, stripped of ASS override characters and kept out of filter expressions. Per-batch settings record the requested labels. Existing speech captions and time ranges are unchanged.

The desktop browser holds user-selected directory handles in memory. It streams verified MP4 and SRT files from the existing ID-based local endpoints. The API continues to accept no filesystem paths. Failed delivery can be retried from the original managed batch. This uses extra disk space for the selected copies.

## Redistribution notes

These are component license observations for future diligence. The pinned distributions contain transitive packages and may carry additional notices.

| Component | Published license or distribution issue |
| --- | --- |
| FastAPI, React, Vite, Uvicorn | MIT for FastAPI, React and Vite. BSD-3-Clause for Uvicorn. See the pinned distributions. |
| Faster Whisper and upstream Whisper | MIT. Review CTranslate2, PyAV, model conversion and the exact weights before redistribution. [Faster Whisper source](https://github.com/SYSTRAN/faster-whisper) · [Whisper license](https://github.com/openai/whisper/blob/main/LICENSE) |
| Silero VAD | MIT. Verify notices for bundled model assets. [Silero source](https://github.com/snakers4/silero-vad) |
| Qwen2.5-7B Instruct | Apache 2.0 upstream. Verify the exact local Ollama distribution and quantization. [Qwen model card](https://huggingface.co/Qwen/Qwen2.5-7B-Instruct) |
| FFmpeg Windows build | The build used for tests links GPL components including libx264. Review build flags, source distribution obligations and applicable codec patent terms before bundling. [FFmpeg legal notes](https://ffmpeg.org/legal.html) |

The project ships source, locks and a setup script. The portable test binaries and model weights are ignored by Git.

## Creator context

The Potaje Carcelario preset follows the master specification and the earlier AI Clipping Software Plan in the Potaje Carcelario project. The livestream planning provided context for the completed-recording workflow. The preset describes editorial preferences for footage the creator supplies.

