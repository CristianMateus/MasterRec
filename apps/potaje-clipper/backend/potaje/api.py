import asyncio
import json
import logging
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from urllib.parse import unquote

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.requests import ClientDisconnect

from . import editor
from .archive import mp4_archive
from .media import MAX_BYTES
from .models import ID, POTAJE, Analysis, ClipRange, Export, Moment, Profile, TikTokDraft, Trim
from .pipeline import Engine, Import, export_path
from .process import Problem, plain
from .storage import Store

LOG = logging.getLogger(__name__)
HEADERS = {
    "Content-Security-Policy": (
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
        "media-src 'self' blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
    ),
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "X-Frame-Options": "DENY",
}


def error(message: str, status: int = 400) -> JSONResponse:
    return JSONResponse({"detail": message}, status, headers=HEADERS)


def create_app(
    root: Path,
    frontend: Path,
    *,
    port: int = 8765,
    encoder: str = "libx264",
    exports: Path | None = None,
    model_home: Path | None = None,
) -> FastAPI:
    store = Store(root, exports=exports, model_home=model_home)
    engine = Engine(store, encoder)
    token = secrets.token_urlsafe(32)
    host = f"127.0.0.1:{port}"
    origin = f"http://{host}"
    upload_guard = asyncio.Lock()

    @asynccontextmanager
    async def lifespan(_app):
        with store.lock():
            engine.recover()
            try:
                yield
            finally:
                engine.stop()

    app = FastAPI(
        title="Potaje Clipper", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan
    )

    @app.middleware("http")
    async def local_boundary(request: Request, call_next):
        headers = request.headers
        if headers.getlist("host") != [host]:
            return error("Open Potaje Clipper using its local address.", 403)
        if headers.get("origin") not in {None, origin} or headers.get("sec-fetch-site") not in {
            None,
            "same-origin",
            "none",
        }:
            return error("This request must come from Potaje Clipper.", 403)
        if request.method not in {"GET", "HEAD"}:
            received = headers.get("x-potaje-token", "")
            if (
                headers.getlist("origin") != [origin]
                or not received.isascii()
                or not secrets.compare_digest(received, token)
            ):
                return error("Refresh the app and try again.", 403)
            lengths = headers.getlist("content-length")
            if headers.get("transfer-encoding") is not None or len(lengths) != 1:
                return error("Send a request with a known size.", 411)
            if not lengths[0].isascii() or not lengths[0].isdigit() or len(lengths[0]) > 12:
                return error("Invalid request size.")
            limit = MAX_BYTES if request.url.path == "/api/import" else 24 * 1024
            if int(lengths[0]) > limit:
                return error("The request is too large.", 413)
        try:
            response = await call_next(request)
        except (OSError, ClientDisconnect):
            return error("Could not access local storage or complete the transfer.")
        except Exception:
            LOG.exception("Unexpected local API error")
            return error("Potaje Clipper could not complete the request.", 500)
        response.headers.update(HEADERS)
        return response

    @app.exception_handler(Problem)
    async def domain_error(_request: Request, exc: Problem):
        return error(str(exc))

    @app.exception_handler(RequestValidationError)
    async def validation_error(_request: Request, _exc: RequestValidationError):
        return error("Check the selected file, options or personality fields.", 422)

    @app.get("/api/session")
    def session():
        models = []
        for size in ("base", "small"):
            try:
                editor.model_path(store.model_home, size)
            except Problem:
                continue
            models.append(size)
        return {
            "token": token,
            "profile": store.active_profile(POTAJE),
            "whisper_models": models,
            "export_root": str(store.exports),
        }

    @app.get("/api/profiles")
    def profiles():
        return store.profiles()

    @app.post("/api/profiles")
    def create_profile(profile: Profile):
        return store.save_profile(profile)

    @app.put("/api/profiles/{key}")
    def update_profile(key: ID, profile: Profile):
        return store.save_profile(profile, key)

    @app.post("/api/profiles/{key}/reset")
    def reset_profile(key: ID):
        return store.reset_profile(key)

    @app.post("/api/profiles/{key}/active")
    def choose(key: ID):
        store.set_active_profile(key)
        return {"profile": key}

    @app.post("/api/import")
    async def import_recording(request: Request):
        if upload_guard.locked():
            return error("Wait for the current recording to finish importing.", 409)
        async with upload_guard:
            filename = unquote(request.headers.get("x-potaje-filename", ""), errors="strict")
            size = int(request.headers["content-length"])
            try:
                async with asyncio.timeout(1800):
                    with Import(store, filename, size) as transfer:
                        async for block in request.stream():
                            await run_in_threadpool(transfer.add, block)
                        return await run_in_threadpool(transfer.finish)
            except TimeoutError:
                return error("The recording transfer timed out. Try again.", 408)
            except UnicodeError:
                return error("The recording filename is invalid.")

    @app.get("/api/jobs")
    def jobs():
        return store.jobs()

    @app.get("/api/jobs/{key}")
    def job(key: ID):
        return store.job(key)

    @app.post("/api/jobs/{asset}")
    def analyze(asset: ID, options: Analysis):
        return engine.analyze(store.asset(asset), options, audio_only=options.audio_only)

    @app.post("/api/jobs/{key}/cancel")
    def cancel(key: ID):
        engine.cancel(key)
        return {"requested": True}

    @app.post("/api/jobs/{key}/export")
    def export(key: ID, options: Export):
        return engine.export(key, options)

    @app.put("/api/jobs/{key}/tiktok")
    def save_tiktok(key: ID, draft: TikTokDraft):
        return engine.save_tiktok(key, draft)

    @app.post("/api/jobs/{key}/trim")
    def trim(key: ID, edit: Trim):
        return engine.trim(key, edit)

    @app.post("/api/jobs/{key}/moments")
    def add_moment(key: ID, moment: Moment | ClipRange):
        return engine.add_moment(key, moment)

    @app.get("/api/media/{key}/index")
    def preview_state(key: ID):
        return engine.preview_state(store.asset(key))

    @app.post("/api/media/{key}/index")
    def prepare_preview(key: ID):
        return engine.prepare_preview(store.asset(key))

    @app.post("/api/media/{key}/index/cancel")
    def cancel_preview(key: ID):
        engine.cancel_preview(key)
        return {"requested": True}

    @app.get("/api/media/{key}")
    def preview(key: ID):
        asset = store.asset(key)
        indexed = engine.preview_path(asset)
        if indexed.is_file():
            return FileResponse(indexed, media_type="video/mp4")
        # Always use a known media MIME, never interpret source content as HTML.
        types = {
            ".mp4": "video/mp4",
            ".mov": "video/quicktime",
            ".webm": "video/webm",
            ".mkv": "video/x-matroska",
            ".avi": "video/x-msvideo",
        }
        return FileResponse(engine.source(asset), media_type=types[Path(asset.name).suffix.lower()])

    @app.get("/api/jobs/{key}/exports/{batch}")
    def report(key: ID, batch: ID):
        if batch not in store.job(key).exports:
            return error("Export report not found.", 404)
        return FileResponse(plain(store.exports / batch / "report.json"), media_type="application/json")

    @app.get("/api/jobs/{key}/exports/{batch}/mp4.zip")
    def download_batch(key: ID, batch: ID):
        if batch not in store.job(key).exports:
            return error("Export batch not found.", 404)
        folder = store.exports / batch
        try:
            with plain(folder / "report.json").open("rb") as handle:
                manifest = json.loads(handle.read(512 * 1024 + 1))
            clips = manifest.get("clips") if isinstance(manifest, dict) else None
            if not isinstance(clips, list) or not 1 <= len(clips) <= 12:
                raise ValueError
            files = [plain(export_path(folder, i, ".mp4")) for i in range(1, len(clips) + 1)]
            if not all(path.is_file() for path in files):
                raise ValueError
        except (OSError, ValueError, Problem):
            return error("The export batch is incomplete. Export these clips again.", 404)
        return StreamingResponse(
            mp4_archive(files),
            media_type="application/zip",
            headers={"Content-Disposition": f'attachment; filename="potaje-{batch[:12]}.zip"'},
        )

    @app.get("/api/jobs/{key}/exports/{batch}/{clip}/{filename}")
    def exported(key: ID, batch: ID, clip: int, filename: str):
        job = store.job(key)
        types = {"clip.mp4": "video/mp4", "clip.srt": "text/plain"}
        if batch not in job.exports or not 1 <= clip <= 12 or filename not in types:
            return error("Export file not found.", 404)
        path = export_path(store.exports / batch, clip, Path(filename).suffix)
        if not path.is_file():
            return error("Export file not found.", 404)
        return FileResponse(
            plain(path),
            media_type=types[filename],
            filename=path.name if " #" in path.stem else f"potaje-{clip:02d}-{filename}",
            content_disposition_type="inline",
        )

    if (frontend / "index.html").is_file():
        app.mount("/", StaticFiles(directory=frontend, html=True), name="frontend")

    return app
