import json
import hashlib
import logging
import re
import time
from collections.abc import Callable
from pathlib import Path
from threading import Event, Lock, Thread


from . import editor, media, visual
from .models import Analysis, Candidate, ClipRange, Export, Moment, TikTokDraft, Trim, new_id
from .posting import HASHTAG, append_hashtags, merge_hashtags
from .process import Cancelled, Problem, atomic, check, ensure_space, plain
from .storage import Asset, Job, Store

LOG = logging.getLogger(__name__)
BLOCK = 1024**2


def export_path(batch: Path, index: int, suffix: str) -> Path:
    stem = f"clip-{index:02d}"
    flat = batch / f"{stem}{suffix}"
    if flat.exists() or flat.is_symlink():
        return flat
    if batch.is_dir():
        pattern = re.compile(re.escape(stem) + r"(?: #[A-Za-z0-9]{1,24}){1,3}" + re.escape(suffix))
        tagged = [
            path for path in plain(batch).glob(f"{stem} #*{suffix}") if pattern.fullmatch(path.name)
        ]
        if len(tagged) > 1:
            raise Problem("The export folder contains multiple files for one clip.")
        if tagged:
            return tagged[0]
    return batch / f"{index:02d}" / f"clip{suffix}"


def safe_name(name: str) -> str:
    if (
        not 1 <= len(name) <= 255
        or any(c in name for c in '/\\:<>"|?*')
        or any(ord(c) < 32 or ord(c) == 127 for c in name)
        or name.rstrip(" .") != name
        or Path(name).suffix.lower() not in media.EXTENSIONS
    ):
        raise Problem("Use a valid MP4, MOV, MKV, WebM or AVI filename.")
    return name


class Import:
    """Byte stream into a new workspace file with one publication point."""

    def __init__(self, store: Store, name: str, size: int):
        self.name = safe_name(name)
        if not 0 < size <= media.MAX_BYTES:
            raise Problem("Use a recording no larger than 32 GiB.")
        ensure_space(store.root, size)
        self.store = store
        self.size = size
        self.count = 0
        self.digest = hashlib.sha256()
        self.id = new_id()
        self.path = store.root / "inputs" / self.id
        plain(self.path.parent)
        self.handle = self.path.open("xb")

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        self.handle.close()
        if not self.store.get("assets", self.id):
            self.path.unlink(missing_ok=True)

    def add(self, data: bytes) -> None:
        self.count += len(data)
        if self.count > self.size:
            raise Problem("The upload exceeded its declared size.")
        self.handle.write(data)
        self.digest.update(data)

    def finish(self) -> Asset:
        if self.count != self.size:
            raise Problem("The recording did not finish transferring.")
        self.handle.close()
        digest = self.digest.hexdigest()
        for existing in self.store.matching_assets(digest, self.name):
            try:
                path = plain(self.store.root / "inputs" / existing.id)
                if (
                    path.is_file()
                    and path.stat().st_size == self.size
                    and digest_file(path, Event()) == digest
                ):
                    return existing
            except (OSError, Problem):
                continue
        asset = Asset(
            id=self.id,
            name=self.name,
            digest=digest,
            media=media.probe(self.path, Event()),
        )
        self.store.put("assets", self.id, asset.model_dump_json())
        return asset


def digest_file(path: Path, cancel: Event) -> str:
    value = hashlib.sha256()
    with path.open("rb") as handle:
        while data := handle.read(BLOCK):
            check(cancel)
            value.update(data)
    return value.hexdigest()


class Engine:
    def __init__(self, store: Store, encoder: str = "libx264"):
        self.store = store
        self.encoder = encoder
        self.guard = Lock()
        self.preparing: str | None = None
        self.preview_errors: dict[str, str] = {}
        self.worker: Thread | None = None
        self.active: tuple[str, Event] | None = None

    def preview_path(self, asset: Asset) -> Path:
        path = plain(self.store.root / "cache") / (asset.id + ".preview.mp4")
        if path.exists() or path.is_symlink():
            plain(path)
        return path

    def preview_state(self, asset: Asset) -> dict:
        with self.guard:
            if self.preparing == asset.id:
                return {"state": "preparing"}
            if self.preview_path(asset).is_file():
                return {"state": "ready"}
            return {"state": "idle", "error": self.preview_errors.get(asset.id, "")}

    def prepare_preview(self, asset: Asset) -> dict:
        with self.guard:
            if self.preview_path(asset).is_file():
                return {"state": "ready"}
            if self.active:
                raise Problem("Espera a que termine el trabajo actual.")
            if asset.media.codec != "h264" or any(t.codec != "aac" for t in asset.media.audio):
                raise Problem("Vista rápida disponible para H.264 con audio AAC o sin audio.")
            cancel = Event()
            self.active = (new_id(), cancel)
            self.preparing = asset.id
            self.preview_errors.pop(asset.id, None)
            self.worker = Thread(
                target=self._prepare_preview, args=(asset, cancel), name="potaje-preview"
            )
            try:
                self.worker.start()
            except RuntimeError:
                self.active = self.preparing = self.worker = None
                raise
            return {"state": "preparing"}

    def cancel_preview(self, key: str) -> None:
        with self.guard:
            if self.preparing == key and self.active:
                self.active[1].set()

    def _prepare_preview(self, asset: Asset, cancel: Event) -> None:
        issue = ""
        try:
            destination = self.preview_path(asset)
            ensure_space(destination.parent, int(asset.media.size * 1.1))
            source = self.checked_source(asset, cancel)
            pending = destination.parent / (new_id() + ".pending.mp4")
            try:
                media.index_preview(source, pending, asset.media, cancel)
                check(cancel)
                pending.rename(destination)
            finally:
                pending.unlink(missing_ok=True)
        except Cancelled:
            pass
        except Problem as exc:
            issue = str(exc)
        except Exception:
            LOG.exception("Error preparing indexed preview")
            issue = "No se pudo preparar la vista rápida."
        finally:
            with self.guard:
                if issue:
                    self.preview_errors[asset.id] = issue
                self.active = self.preparing = None

    def recover(self) -> None:
        for job in self.store.jobs(all_jobs=True):
            if job.active:
                job.state = "ready" if job.candidates else "failed"
                job.stage = "Interrupted"
                job.error = "Processing stopped before finishing. You can retry."
                job.finished = time.time()
                self.save(job)

    def save(self, job: Job) -> None:
        self.store.put("jobs", job.id, job.model_dump_json())

    def stage(self, job: Job, message: str, progress: int) -> None:
        job.stage, job.progress = message, progress
        self.save(job)

    def launch(self, job: Job, operation: Callable[[Job, Event], None]) -> Job:
        if self.active:
            raise Problem("Finish or cancel the current job first.")
        snapshot = job.model_copy(deep=True)
        cancel = Event()
        self.active = (job.id, cancel)
        try:
            self.save(job)
            self.worker = Thread(
                target=self.perform, args=(job, operation, cancel), name="potaje-worker"
            )
            self.worker.start()
        except BaseException:
            self.active = None
            raise
        return snapshot

    def analyze(self, asset: Asset, options: Analysis, *, audio_only: bool = False) -> Job:
        with self.guard:
            profile = self.store.profile(options.profile_id)
            track = media.audio_track(asset.media, options.track)
            if track is not None and not audio_only:
                editor.model_path(self.store.model_home, options.whisper_model)
            job = Job(
                id=new_id(),
                asset=asset,
                options=options,
                profile=profile,
                track=track,
                created=time.time(),
                started=time.time(),
            )
            return self.launch(job, lambda j, c: self._analyze(j, c, audio_only))

    def excerpt(self, job: Job, start: float, end: float) -> str:
        transcript = plain(self.store.root / "jobs" / job.id / "transcript.json")
        segments = editor.SEGMENTS.validate_json(transcript.read_bytes())
        return " ".join(s.text for s in segments if s.end > start and s.start < end)

    def save_tiktok(self, key: str, draft: TikTokDraft) -> Job:
        with self.guard:
            job = self.store.job(key)
            if job.state not in {"ready", "complete"}:
                raise Problem("Espera a que termine el trabajo para guardar.")
            allowed = {c.id for c in job.candidates}
            for rows in (draft.edits, draft.posting):
                ids = {item.id for item in rows}
                if len(ids) != len(rows) or not ids <= allowed:
                    raise Problem("Revisa los clips de este trabajo.")
            job.tiktok = draft
            self.save(job)
            return job

    def trim(self, key: str, edit: Trim) -> Job:
        with self.guard:
            job = self.store.job(key)
            if job.state not in {"ready", "complete"}:
                raise Problem("Finish processing before adjusting a clip.")
            if edit.end > job.asset.media.duration:
                raise Problem("Choose a range inside the recording.")
            clip = next((item for item in job.candidates if item.id == edit.id), None)
            if clip is None:
                raise Problem("Choose a clip from this job.")
            if (edit.start, edit.end) == (clip.start, clip.end):
                return job
            original = clip.original or ClipRange(start=clip.start, end=clip.end)
            clip.text = self.excerpt(job, edit.start, edit.end)[:2000]
            clip.start, clip.end = edit.start, edit.end
            clip.original = (
                None if (clip.start, clip.end) == (original.start, original.end) else original
            )
            self.save(job)
            return job

    def add_moment(self, key: str, moment: Moment | ClipRange) -> Job:
        with self.guard:
            job = self.store.job(key)
            if job.state not in {"ready", "complete"}:
                raise Problem("Finish this analysis before adding a moment.")
            duration = job.asset.media.duration
            if isinstance(moment, ClipRange):
                if moment.end > duration:
                    raise Problem("Choose a range inside the recording.")
                start, end = moment.start, moment.end
            else:
                if moment.position >= duration:
                    raise Problem("Choose a moment inside the recording.")
                length = min(duration, job.options.duration or job.profile.duration)
                start = min(max(0, moment.position - min(5, length / 3)), duration - length)
                end = min(duration, start + length)
            if any(
                abs(clip.start - start) < 0.000001 and abs(clip.end - end) < 0.000001
                for clip in job.candidates
            ):
                raise Problem("This clip range is already available in Highlights.")
            if sum(clip.manual for clip in job.candidates) >= 12:
                raise Problem("This job already has 12 manually added moments.")
            text = self.excerpt(job, start, end)
            title, description = editor.posting_copy(text, start, job.profile.language)
            job.candidates.append(
                Candidate(
                    id=max((clip.id for clip in job.candidates), default=-1) + 1,
                    start=start,
                    end=end,
                    text=text[:2000],
                    title=title,
                    description=description,
                    reason="Manually added from the recording.",
                    score=0,
                    manual=True,
                )
            )
            job.add_hashtags()
            self.save(job)
            return job

    def export(self, key: str, options: Export) -> Job:
        with self.guard:
            job = self.store.job(key)
            if job.state not in {"ready", "complete"}:
                raise Problem("Analyze the recording before exporting.")
            ids = set(options.clips)
            if len(ids) != len(options.clips) or not ids <= {clip.id for clip in job.candidates}:
                raise Problem("Choose valid clips from this job.")
            overlay_ids = {item.id for item in options.overlays}
            if len(overlay_ids) != len(options.overlays) or not overlay_ids <= ids:
                raise Problem("Provide one overlay per selected clip.")
            edited = {item.id for item in options.posting}
            if len(edited) != len(options.posting) or not edited <= ids:
                raise Problem("Provide one set of posting details per selected clip.")
            job.state, job.stage, job.progress = "exporting", "Preparing export", 0
            job.started, job.finished, job.error = time.time(), None, ""
            return self.launch(job, lambda j, c: self._export(j, c, options))

    def cancel(self, key: str) -> None:
        with self.guard:
            if not self.active or self.active[0] != key:
                raise Problem("This job is no longer running.")
            self.active[1].set()

    def stop(self) -> None:
        with self.guard:
            if self.active:
                self.active[1].set()
            worker = self.worker
        if worker:
            worker.join()

    def perform(self, job: Job, operation: Callable[[Job, Event], None], cancel: Event) -> None:
        try:
            operation(job, cancel)
        except Cancelled:
            job.state = "ready" if job.candidates else "cancelled"
            job.stage = "Cancelled"
        except Problem as exc:
            job.state = "ready" if job.candidates else "failed"
            job.stage, job.error = "Failed", str(exc)
        except Exception:
            LOG.exception("Processing error for job %s", job.id)
            job.state = "ready" if job.candidates else "failed"
            job.stage, job.error = (
                "Failed",
                "Processing stopped. Check available disk space and try again.",
            )
        finally:
            job.finished = time.time()
            with self.guard:
                try:
                    self.save(job)
                finally:
                    self.active = None

    def source(self, asset: Asset) -> Path:
        return plain(self.store.root / "inputs" / asset.id)

    def checked_source(self, asset: Asset, cancel: Event) -> Path:
        source = self.source(asset)
        if digest_file(source, cancel) != asset.digest:
            raise Problem("The workspace copy changed. Import the recording again.")
        return source

    def _analyze(self, job: Job, cancel: Event, audio_only: bool) -> None:
        job.state = "analyzing"
        self.stage(job, "Checking recording", 5)
        source = self.checked_source(job.asset, cancel)
        directory = self.store.directory(self.store.root / "jobs" / job.id, unique=True)
        segments = []
        levels = []
        if job.track is not None:
            config = job.profile.language
            size = job.options.whisper_model
            model = None if audio_only else editor.model_path(self.store.model_home, size)
            revision = "audio-only" if model is None else str((model / "model.bin").stat().st_mtime_ns)
            # Existing Base transcripts without vocabulary hints remain valid.
            if model and (size != "base" or job.profile.hotwords):
                config += ":" + json.dumps([size, job.profile.hotwords], ensure_ascii=False)
            key = hashlib.sha256(
                f"v1:{job.asset.digest}:{job.track}:{revision}:{config}".encode()
            ).hexdigest()
            cache = self.store.root / "cache" / (key + ".json")
            wav = directory / "audio.wav"
            try:
                if cache.exists():
                    with plain(cache).open("r", encoding="utf-8") as handle:
                        cached = json.load(handle)
                    segments = editor.SEGMENTS.validate_python(cached["segments"])
                    levels = cached["levels"]
                    self.stage(job, "Using cached transcript and audio signals", 65)
                else:
                    ensure_space(self.store.root, int(job.asset.media.duration * 32000))
                    self.stage(job, "Extracting selected audio track", 15)
                    media.extract(source, wav, job.track, job.asset.media.duration, cancel)
                    self.stage(job, "Measuring audio activity", 32)
                    levels = media.energy(wav, cancel)
                    if model:
                        self.stage(job, f"Transcribing locally with Whisper {size.title()}", 42)
                        segments = editor.transcribe(model, wav, job.profile, size, cancel)
                    check(cancel)
                    atomic(
                        cache,
                        json.dumps(
                            {"segments": editor.SEGMENTS.dump_python(segments), "levels": levels},
                            ensure_ascii=False,
                        ),
                    )
            finally:
                wav.unlink(missing_ok=True)
            job.transcription = "audio" if audio_only else "whisper"
        else:
            job.transcription = "no-track"
        duration = job.asset.media.duration
        region, vocabulary = visual.game_hints(job.options.game)
        activity = []
        warning = ""
        if job.options.visual:
            key = hashlib.sha256(f"visual-v1:{job.asset.digest}:{duration}".encode()).hexdigest()
            cache = self.store.root / "cache" / (key + ".json")
            self.stage(job, "Checking cached screen activity", 66)
            try:
                rows = visual.scan(
                    source,
                    duration,
                    cache,
                    cancel,
                    lambda pct: self.stage(
                        job, f"Scanning gameplay locally · {pct}%", 66 + pct * 16 // 100
                    ),
                )
                activity = visual.activity(rows, region)
                job.activity = visual.timeline(activity)
            except Cancelled:
                raise
            except (Problem, OSError):
                warning = "Visual scan unavailable. Used the remaining signals."
        self.stage(job, "Finding and scoring highlights", 83)
        if any(s.start >= duration or s.end > duration + 0.25 for s in segments):
            raise Problem("The transcript contained timestamps outside the recording.")
        segments = sorted(segments, key=lambda segment: segment.start)
        items = editor.candidates(
            duration,
            job.options.duration or job.profile.duration,
            segments,
            levels,
            job.profile,
            cancel,
            focus=job.options.focus,
            cues=job.options.cues,
            game_terms=job.options.game.replace(",", " ") + "," + vocabulary,
            activity=activity,
        )
        if job.options.semantic and segments:
            self.stage(job, "Checking local Qwen for editorial ranking", 88)
            shortlist = editor.deduplicate(items, min(4, max(2, job.options.count)))
            preferences = job.profile.model_copy(
                update={
                    "instructions": (
                        f"Game: {job.options.game}. Focus: {job.options.focus}. Recording cues: {job.options.cues}. "
                        + job.profile.instructions
                    )[:1800]
                }
            )
            revised, used = editor.rerank(preferences, shortlist, directory, cancel)
            if used:
                remaining = [
                    c
                    for c in items
                    if all(c.end <= other.start or other.end <= c.start for other in revised)
                ]
                items = revised + remaining
                job.ranking = "local Ollama + heuristic"
            else:
                job.notice = (
                    "Local Qwen was unavailable or returned invalid scores. Used the built-in ranker."
                )
        elif not segments:
            job.notice = "No transcript available. Review timing and available activity signals."
        job.notice = " ".join(filter(None, (warning, job.notice)))
        check(cancel)
        selected = editor.deduplicate(items, job.options.count)
        atomic(directory / "transcript.json", editor.SEGMENTS.dump_json(segments).decode("utf-8"))
        job.candidates = selected
        job.add_hashtags()
        job.state, job.stage, job.progress = "ready", "Ready to review", 100

    def _export(self, job: Job, cancel: Event, options: Export) -> None:
        source = self.checked_source(job.asset, cancel)
        edited = {item.id: item.model_dump(exclude={"id"}) for item in options.posting}
        overlays = {item.id: item for item in options.overlays}
        selected = []
        ids = set(options.clips)
        for clip in job.candidates:
            if clip.id not in ids:
                continue
            _, description = editor.posting_copy(clip.text, clip.start, job.profile.language)
            posting = edited.get(
                clip.id,
                {
                    "title": clip.title,
                    "description": clip.description or description,
                },
            )
            tags = merge_hashtags(HASHTAG.findall(posting["title"]), clip.hashtags)
            selected.append(
                clip.model_copy(
                    update={
                        "title": posting["title"]
                        if posting.get("exact")
                        else append_hashtags(posting["title"], tags, 100),
                        "description": append_hashtags(posting["description"], tags, 300),
                        "hashtags": tags,
                    }
                )
            )
        seconds = sum(c.end - c.start for c in selected)
        ensure_space(self.store.exports, int(seconds * 12_000_000))
        transcript = plain(self.store.root / "jobs" / job.id / "transcript.json")
        segments = editor.SEGMENTS.validate_json(transcript.read_bytes())
        key = new_id()
        root = self.store.exports
        temp = self.store.directory(root / (".pending-" + key), unique=True)
        made = []
        stems = [f"clip-{i:02d} {' '.join(clip.hashtags)}" for i, clip in enumerate(selected, 1)]
        try:
            verified = []
            for index, clip in enumerate(selected, 1):
                self.stage(
                    job,
                    f"Rendering clip {index} of {len(selected)}",
                    5 + (index - 1) * 90 // len(selected),
                )
                directory = self.store.directory(temp / f"{index:02d}", unique=True)
                made.append(directory)
                captions = (
                    media.subtitles(segments, clip, social=options.subtitles == "social")
                    if options.subtitles != "off"
                    else ""
                )
                try:
                    result = media.render(
                        source,
                        directory,
                        clip,
                        job.track,
                        options.fps,
                        captions,
                        options.subtitles,
                        job.profile.captions,
                        self.encoder,
                        cancel,
                        overlay=overlays.get(clip.id),
                    )
                except Problem as exc:
                    if isinstance(exc, Cancelled) or self.encoder != "h264_nvenc":
                        raise
                    for name in ("clip.mp4", "clip.srt"):
                        (directory / name).unlink(missing_ok=True)
                    result = media.render(
                        source,
                        directory,
                        clip,
                        job.track,
                        options.fps,
                        captions,
                        options.subtitles,
                        job.profile.captions,
                        "libx264",
                        cancel,
                        overlay=overlays.get(clip.id),
                    )
                (directory / "overlay.ass").unlink(missing_ok=True)
                verified.append(result.model_dump())
                for suffix in (".mp4", ".srt"):
                    rendered = directory / f"clip{suffix}"
                    if rendered.is_file():
                        rendered.rename(temp / f"{stems[index - 1]}{suffix}")
            self.stage(job, "Verifying files and source integrity", 97)
            self.checked_source(job.asset, cancel)
            atomic(
                temp / "report.json",
                json.dumps(
                    {
                        "job": job.id,
                        "input_sha256": job.asset.digest,
                        "personality": job.profile.model_dump(),
                        "ranking": job.ranking,
                        "game": job.options.game,
                        "visual_scan": bool(job.activity),
                        "transcription": job.transcription,
                        "whisper_model": job.options.whisper_model
                        if job.transcription == "whisper"
                        else None,
                        "clips": [
                            {
                                "selection": clip.model_dump(),
                                "media": verified[i],
                                "path": f"{stems[i]}.mp4",
                                "subtitle": (temp / f"{stems[i]}.srt").is_file(),
                            }
                            for i, clip in enumerate(selected)
                        ],
                        "settings": options.model_dump(),
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
            )
            check(cancel)
            for directory in made:
                directory.rmdir()
            temp.rename(root / key)
            job.exports.append(key)
            job.state, job.stage, job.progress = "complete", "Export verified", 100
        finally:
            if temp.exists():
                for index, directory in enumerate(made, 1):
                    (directory / "overlay.ass").unlink(missing_ok=True)
                    for name in ("clip.mp4", "clip.srt"):
                        (directory / name).unlink(missing_ok=True)
                        (temp / f"{stems[index - 1]}{Path(name).suffix}").unlink(missing_ok=True)
                    if directory.exists():
                        directory.rmdir()
                (temp / "report.json").unlink(missing_ok=True)
                temp.rmdir()
