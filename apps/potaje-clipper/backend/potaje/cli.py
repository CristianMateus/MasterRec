import argparse
import json
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path
from threading import Event, Thread

from . import editor, media
from .models import Analysis, Export
from .pipeline import BLOCK, Engine, Import
from .process import Problem, executable, open_edge, plain, run
from .storage import Store

ROOT = Path(__file__).resolve().parents[2]
MODEL_HOME = ROOT / "workspace"


def storage_locations() -> tuple[Path, Path]:
    config = ROOT / ".local" / "storage.json"
    if not config.exists() and not config.is_symlink():
        return MODEL_HOME, MODEL_HOME / "exports"
    try:
        with plain(config).open("rb") as handle:
            settings = json.loads(handle.read(4097))
        if set(settings) != {"workspace", "exports"}:
            raise ValueError
        root, exports = (plain(Path(settings[key])) for key in ("workspace", "exports"))
        if (
            not root.is_dir()
            or not exports.is_dir()
            or root.is_relative_to(exports)
            or exports.is_relative_to(root)
        ):
            raise ValueError
        return root, exports
    except (KeyError, TypeError, OSError, ValueError, Problem):
        raise Problem(
            "Configured storage is unavailable. Check the drive and .local/storage.json."
        ) from None


def readiness(root: Path, exports: Path) -> dict:
    report = {
        "python": sys.version.split()[0],
        "disk_free_gib": round(
            shutil.disk_usage(root if root.exists() else root.parent).free / 1024**3, 1
        ),
        "workspace": str(root),
        "exports": str(exports),
        "frontend": (ROOT / "frontend" / "dist" / "index.html").is_file(),
    }
    for name in ("ffmpeg", "ffprobe"):
        try:
            version = run(
                [executable(name), "-version"], Event(), "Could not get the version.", timeout=8
            )
            report[name] = version.decode(errors="replace").splitlines()[0]
        except Problem as exc:
            report[name] = str(exc)
    for size, key in (("base", "whisper"), ("small", "whisper_small")):
        try:
            editor.model_path(MODEL_HOME, size)
            report[key] = f"Multilingual {size} weights found. CPU int8."
        except Problem as exc:
            report[key] = str(exc)
    return report


def wait(engine: Engine, key: str):
    stage = None
    while True:
        job = engine.store.job(key)
        if job.stage != stage:
            print(f"{job.progress:3}%  {job.stage}", file=sys.stderr)
            stage = job.stage
        if not job.active:
            if job.error:
                raise Problem(job.error)
            return job
        time.sleep(0.25)


def benchmark(root: Path, exports: Path) -> dict:
    store = Store(root, exports=exports, model_home=MODEL_HOME)
    results = {}
    with store.lock(), tempfile.TemporaryDirectory(prefix="benchmark-", dir=root / "jobs") as temporary:
        for encoder in ("libx264", "h264_nvenc"):
            start = time.perf_counter()
            try:
                run(
                    [
                        *media.ffmpeg(),
                        "-f",
                        "lavfi",
                        "-i",
                        "testsrc2=size=1080x1920:rate=30",
                        "-t",
                        "3",
                        "-c:v",
                        encoder,
                        "-f",
                        "null",
                        "-",
                    ],
                    Event(),
                    "Encoder unavailable for this FFmpeg build or driver.",
                    timeout=25,
                    cwd=Path(temporary),
                )
                results[encoder] = {
                    "test_video_seconds": 3,
                    "wall_seconds": round(time.perf_counter() - start, 3),
                }
            except Problem as exc:
                results[encoder] = {"error": str(exc)}
    return results


def parser() -> argparse.ArgumentParser:
    cli = argparse.ArgumentParser(prog="potaje", description="Local video clipping")
    cli.add_argument("--nvenc", action="store_true", help="Try NVIDIA encoding, with CPU fallback")
    commands = cli.add_subparsers(dest="command", required=True)
    commands.add_parser("doctor")
    commands.add_parser("benchmark")
    serve = commands.add_parser("serve")
    serve.add_argument("--port", type=int, default=8765)
    serve.add_argument("--open-browser", action="store_true", help="Open the workbench after startup")
    for name in ("analyze", "process"):
        cmd = commands.add_parser(name)
        cmd.add_argument("recording", type=Path)
        cmd.add_argument("--top", type=int, default=5)
        cmd.add_argument("--duration", type=int)
        cmd.add_argument("--track", type=int)
        cmd.add_argument("--visual", action="store_true", help="Scan screen activity offline")
        cmd.add_argument("--game", default="", help="Optional game title for ranking")
        cmd.add_argument("--audio-only", action="store_true")
        cmd.add_argument("--whisper-model", choices=["base", "small"], default="base")
        cmd.add_argument("--ollama", action="store_true", help="Use optional local Qwen reranking")
        cmd.add_argument("--profile")
        if name == "process":
            cmd.add_argument(
                "--subtitles", choices=["off", "sidecar", "burn", "social"], default="sidecar"
            )
            cmd.add_argument("--fps", type=int, choices=[30, 60], default=30)
    return cli


def open_when_ready(server, port: int) -> None:
    import webbrowser

    for _ in range(200):
        if server.started:
            url = f"http://127.0.0.1:{port}"
            if os.name == "nt":
                try:
                    open_edge(url, ROOT.parents[1] / "tools/windows/Watch-MasterRecWindows.ps1")
                except (OSError, Problem) as exc:
                    print(f"{exc} Abre {url} en Edge.", file=sys.stderr)
            else:
                webbrowser.open(url)
            return
        if server.should_exit:
            return
        time.sleep(0.1)


def main() -> None:
    args = parser().parse_args()
    for name in ("ffmpeg", "ffprobe"):
        bundled = ROOT / ".tools" / "ffmpeg" / "bin" / (name + ".exe")
        if bundled.is_file():
            os.environ.setdefault("POTAJE_" + name.upper(), str(bundled))
    encoder = "h264_nvenc" if args.nvenc else "libx264"
    try:
        root, exports = storage_locations()
        if args.command == "doctor":
            print(json.dumps(readiness(root, exports), indent=2))
        elif args.command == "benchmark":
            print(json.dumps(benchmark(root, exports), indent=2))
        elif args.command == "serve":
            import uvicorn
            from .api import create_app

            frontend = ROOT / "frontend" / "dist"
            if not (frontend / "index.html").is_file():
                raise Problem("Build the frontend with setup.bat before starting the app.")
            if not 1024 <= args.port <= 65535:
                raise Problem("Choose a port from 1024 to 65535.")
            server = uvicorn.Server(
                uvicorn.Config(
                    create_app(
                        root,
                        frontend,
                        port=args.port,
                        encoder=encoder,
                        exports=exports,
                        model_home=MODEL_HOME,
                    ),
                    host="127.0.0.1",
                    port=args.port,
                    access_log=False,
                    proxy_headers=False,
                    server_header=False,
                    limit_concurrency=32,
                    timeout_keep_alive=5,
                )
            )
            if args.open_browser:
                Thread(target=open_when_ready, args=(server, args.port), daemon=True).start()
            server.run()
            if not server.started:
                raise Problem(
                    "Could not start the local app. Close other Potaje sessions and try again."
                )
        else:
            source = plain(args.recording.absolute())
            if not source.is_file():
                raise Problem("Choose a local recording file.")
            store = Store(root, exports=exports, model_home=MODEL_HOME)
            options = Analysis(
                visual=args.visual,
                game=args.game,
                whisper_model=args.whisper_model,
                track=args.track,
                count=args.top,
                duration=args.duration,
                semantic=args.ollama,
                audio_only=args.audio_only,
                **({"profile_id": args.profile} if args.profile else {}),
            )
            engine = Engine(store, encoder)
            with store.lock():
                engine.recover()
                try:
                    with (
                        source.open("rb") as incoming,
                        Import(store, source.name, source.stat().st_size) as transfer,
                    ):
                        while data := incoming.read(BLOCK):
                            transfer.add(data)
                        asset = transfer.finish()
                    job = wait(engine, engine.analyze(asset, options, audio_only=options.audio_only).id)
                    if args.command == "process":
                        export = Export(
                            clips=[clip.id for clip in job.candidates],
                            fps=args.fps,
                            subtitles=args.subtitles,
                        )
                        job = wait(engine, engine.export(job.id, export).id)
                    print(job.model_dump_json(indent=2))
                    for batch in job.exports:
                        print(exports / batch, file=sys.stderr)
                finally:
                    engine.stop()
    except (ValueError, OSError, Problem) as exc:
        message = (
            str(exc) if isinstance(exc, Problem) else "Invalid options or local storage unavailable."
        )
        print(message, file=sys.stderr)
        raise SystemExit(1) from None
    except KeyboardInterrupt:
        raise SystemExit(130) from None


if __name__ == "__main__":
    main()
