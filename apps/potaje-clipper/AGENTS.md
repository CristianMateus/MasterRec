# Potaje Clipper development

Potaje Clipper is a free, local-first clipping application. The runtime is a modular monolith comprising a FastAPI server, a React workbench, subprocess adapters and a SQLite workspace. Read README.md, DECISIONS.md and docs/security.md before changing processing behavior.

- Keep the desktop editing workflow import → analyze → review → export. Use strict Pydantic models at trust boundaries and TypeScript in the UI. Use small, explicit abstractions where they improve testing or resource ownership.
- Preserve original recordings. Import byte streams into a separate workspace and use fixed internal filenames and ID-validated routes. Keep exports separate from inputs. Do not automatically delete assets or completed work.
- Bind only to 127.0.0.1. Validate Host, Origin, request sizes and mutation token. Treat media, subtitles, profiles and model outputs as untrusted. Keep private content and models offline. Only the explicit setup process may fetch dependencies or weights.
- Keep executable resolution and subprocess timeouts centralized. Pass argument arrays and constrain the permitted demuxers and FFmpeg protocols. Keep the SSRF boundary of the optional model adapter fixed to the local address. Do not grant the model tools or use its response for paths, arguments or timestamps.
- Preserve saved profile snapshots and validate configuration, including imported profiles. Keep the default preset resettable. Maintain cache semantics when changing audio or transcription.
- Run Ruff, Pytest, Vitest and the frontend production build. Use scripts/smoke.ps1 for a real decode, local inference, render and source-integrity check. Document fixture and hardware limitations in the test record.
- Keep the version locks current with intentional upgrades. Review licenses, advisories and security implications. Do not modify OBS, install system-level software, publish or push without explicit authorization.

