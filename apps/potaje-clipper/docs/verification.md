# Windows verification

## Workbench defaults · 2026-12-12

Ruff, TypeScript, both Vitest tests and the production build passed. The mocked workbench session verified Whisper Small, Qwen, audio-only toggling and centered Impact defaults. All 33 backend tests passed via the Windows smoke script in 84.96 seconds using synthetic media, CPU Whisper and software encoding. Qwen unavailability was simulated. No real gameplay or GPU encoding was tested in this run.

## Highlight ranking and Impact captions · 2026-12-12

- Ruff, Vitest (one Studio test), TypeScript and Vite production build passed using the installed Python environment and Node 24. Node 18 could not load the jsdom dependency.
- The Windows smoke script passed 32 tests in 148.18 seconds. Synthetic test video and synthesized English speech exercised CPU Whisper Base and Small, H.264 software encoding, source hashes, decode, metadata and downloads. Small used the social preset. NVENC and real gameplay were not tested.
- A separate Spanish text render on a solid background showed centered white Impact lettering, black outline and intact accents. The font is installed on this PC. Timing is estimated within each speech segment.
- In a separate CPU Qwen check with two constructed Spanish transcripts and equal initial scores, the last-bullet reaction scored 69.25 and waiting for the game scored 63.75. This small check does not establish real-world ranking accuracy or audience engagement.

## Automatic hashtags

- Ruff, TypeScript, Vitest and the production build passed. The smoke script passed all 30 backend tests in 47.01 seconds.
- Verified topic recognition from transcript and recording name, title length and case-insensitive deduplication. Real exports preserved hashtags in MP4 title and description tags, filenames, partial download responses and ZIP entries.

## Exact manual clip range

- Chrome marked 5.25 and 12.75 seconds using the player controls and saved that exact range. Ruff, TypeScript, Vitest and the production build passed.
- The 29-test smoke suite rendered a separate 3.40–10.15 second selection at 60 FPS. FFprobe confirmed its 6.75-second duration, and the source hash matched after export.

## Separate data and exports

- Ruff, TypeScript, Vitest and the production build passed. The smoke script passed 29 backend tests in 61.68 seconds with separate data, model and export directories.
- FFprobe verified numbered MP4 exports in the batch folder. The smoke checked captions, MP4 metadata, ZIP contents and source SHA-256 with this layout.

## Missed moments and repeated imports

- Ruff, TypeScript, Vitest and the production build passed. The smoke script passed 29 backend tests in 53.26 seconds.
- The real media smoke verified that importing the same file twice leaves one managed input, then added a timestamp to the finished job, reopened it, and exported the manual clip at 60 FPS. A focused ranking check verified that a transcribed surprise beats an ordinary speech window and includes a five-second lead-in. Visual-only events still need manual review.

## Posting text for incomplete excerpts

- Reopened the saved Spanish analysis from the reported screenshot in read-only mode. Verified topic-based copy for the BYD, Melgar, 4x4 and Starship excerpts and a review label for the fragment with insufficient context.
- Ruff, TypeScript, Vitest and the production build passed. The smoke script passed all 28 backend tests in 52.95 seconds, including Base and Small transcription, MP4 metadata and source hash checks.

## Transcription and export follow-up

- Ruff, TypeScript, the Vite production build and the Vitest suite passed. The smoke script reported 23 passing tests in 52.43 seconds, including real renders from audio-only, Whisper Base and Whisper Small analyses. The Small run used a saved vocabulary hint and the existing English speech fixture. Accuracy for a Bogotá speaker still needs testing with representative speech.
- FFprobe verified the edited Spanish title and description embedded in the MP4. The smoke tests checked the MP4-only ZIP against the rendered file and confirmed that the original recording hash stayed the same. A separate archive test verified multiple members and their CRCs.
- Chrome verified editing the title and description before export and retrieving both the resulting report and the ZIP. A separate Base run confirmed that optional local Qwen reranking still works.

Verified on November 17, 2026 with local test media. The app and runtime assets are installed in this checkout.

## Machine and runtime

| Component | Observed |
| --- | --- |
| CPU | AMD Ryzen 5 3400G |
| RAM | 31.9 GiB visible to Windows |
| GPU | GeForce GTX 1660 SUPER, 6,144 MiB, driver 617.42 |
| Runtimes | Python 3.12.14 and Node.js 24.22.1 for the build |
| Multimedia | FFmpeg and FFprobe 9.0.2 Windows essentials build |
| Transcription | Pinned Systran multilingual Whisper base, CPU int8 |
| Optional semantic service | Ollama 0.40.16 at 127.0.0.1:11434 with qwen2.5:7b Q4_K_M present |
| Free disk at audit | About 51.5 GiB after provisioning and smoke tests |

The three-second synthetic 1080×1920, 30 FPS encoding check took **1.876 s on libx264** and **1.006 s on NVENC**, including process startup. This check exercised the encoders without measuring the entire clipping pipeline. CUDA Whisper was outside this build.

## Automated and browser checks

| Check | Observed result |
| --- | --- |
| Ruff check | Passed |
| Python suite | 20 passed in 85.33 s, including real FFmpeg, Whisper and Ollama processing |
| TypeScript and Vite production build | Passed |
| Vitest and React Testing Library | 1 passed |
| Chrome browser smoke | Imported the fixture, transcribed with Whisper, sought to a suggested clip, burned captions, exported and fetched MP4 bytes through HTTP Range. Opened Personality Studio. |
| Offline HTML | All 13 slides and six tutorial steps navigated in Chrome at desktop and mobile widths. Embedded images loaded. |
| Python locked dependency audit | No known advisories reported by pip-audit after updating pytest |
| npm production dependency audit | No known advisories reported |
| npm full dependency audit | Five development dependency entries trace to the same picomatch advisory. Version 4.0.7 was the latest published at verification. The runtime serves the built bundle and never runs Vite or Vitest. [GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) |

The browser and Python processing checks used actual FFmpeg binaries and the installed Whisper model. Unit tests supplied controlled metadata, transcript and model responses to exercise validation and prove that personality preferences can change which candidate ranks first. API tests used FastAPI TestClient for rejected headers and inputs. The cancellation test checks termination of a real child subprocess.

## Processing results

- Generated a horizontal 640×360 moving test recording with two audio tracks. The real Whisper test put speech on the selected microphone track and a tone on the other. It used the [OpenAI Whisper test speech sample](https://github.com/openai/whisper/blob/main/tests/jfk.flac) as audio. No private media was used.
- The real API smoke exported a 15-second 1080×1920, 30 FPS H.264/AAC clip with burned-in captions and timed SRT. FFmpeg decoded the entire output successfully. Another run exported at 30 and 60 FPS into two distinct folders and retained the original export.
- The browser smoke exported a 27-second 1080×1920, 30 FPS H.264/AAC MP4. Its SRT began at 00:00:00,000 and included the recognized opening sentence. The range request returned HTTP 206 and the 64 requested bytes.
- The Whisper test source SHA-256 matched before and after processing. The browser fixture SHA-256 independently matched before and after as well.

```text
Whisper / MKV    c1b59ef53019ddc8165cab1d3f7409dfb8d3d02fcfb42e91e504e94b25d36b66
Browser / MP4    05400d3614b9b9434ecdfd310c52b587962bde442daf7c5f489e47ecb640f477
```

## Reproduce the real smoke test

Install development tools with `uv sync --locked` and prepare the local model and multimedia tools as described in [README.md](../README.md). Use `scripts\smoke.ps1 -SpeechPath C:\Path\to\speech.wav` with a short English recording that contains a fixture phrase such as “country” or “chat.” The test synthesizes the video and second audio track. Passing `-SpeechPath` avoids depending on Windows speech synthesis. Add `-Ollama` to require a successful Qwen rerank during the test. The test prints the output clip path and source SHA-256.

## Limitations

The optional local Qwen request succeeded on CPU in 53.85 s for the final single-candidate fixture. GPU-assisted trials on this machine stalled or returned a daemon error, and the worker kept its heuristic results. This build uses four CPU threads for Qwen, with a bounded shortlist and a deterministic fallback. A larger shortlist can take longer.

Real OBS or Aitum sessions, multi-hour footage, Spanish transcription quality and clean-machine provisioning were outside this Windows smoke test. One-second fixture probes also passed for MOV/H.264, WebM/VP9 and AVI/MPEG-4. Browser previews depend on codec support and may use the browser’s default audio track. Advanced visual and gameplay detection, frame-accurate subtitle editing, smart reframing and watermark compositing are outside this MVP. See [local data handling](security.md) for trust assumptions and residual decoder and prompt risks.

