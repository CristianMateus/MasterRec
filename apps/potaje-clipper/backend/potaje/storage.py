import json
import os
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

from pydantic import Field

from .models import (
    Level,
    ID,
    POTAJE,
    PRESETS,
    Analysis,
    Candidate,
    Data,
    Media,
    Profile,
    TikTokDraft,
    new_id,
)
from .posting import refresh_copy, suggested_hashtags
from .process import Problem, plain

from typing import Literal

State = Literal["queued", "analyzing", "ready", "exporting", "complete", "cancelled", "failed"]


class Asset(Data):
    id: ID
    name: str
    digest: str
    media: Media


class Job(Data):
    id: ID
    asset: Asset
    options: Analysis
    profile: Profile
    state: State = "queued"
    stage: str = "Waiting"
    progress: int = 0
    created: float
    started: float | None = None
    finished: float | None = None
    error: str = ""
    notice: str = ""
    track: int | None = None
    tiktok: TikTokDraft | None = None
    activity: list[Level] = Field(default_factory=list, max_length=120)
    candidates: list[Candidate] = []
    exports: list[str] = []
    transcription: Literal["pending", "whisper", "audio", "no-track"] = "pending"
    ranking: Literal["heuristic", "local Ollama + heuristic"] = "heuristic"

    @property
    def active(self) -> bool:
        return self.state in {"queued", "analyzing", "exporting"}

    @classmethod
    def from_saved(cls, raw: str):
        job = cls.model_validate_json(raw)
        job.candidates = [refresh_copy(clip, job.profile.language) for clip in job.candidates]
        job.add_hashtags()
        return job

    def add_hashtags(self) -> None:
        for clip in self.candidates:
            if not clip.hashtags:
                clip.hashtags = suggested_hashtags(
                    f"{clip.title} {clip.text}",
                    self.options.profile_id == POTAJE,
                    self.asset.name,
                )


class Store:
    def __init__(self, root: Path, *, exports: Path | None = None, model_home: Path | None = None):
        self.root = root.absolute()
        if not self.root.exists():
            plain(self.root.parent)
            self.root.mkdir()
        plain(self.root)
        for name in ("inputs", "jobs", "cache"):
            self.directory(self.root / name)
        self.exports = self.directory(exports if exports is not None else self.root / "exports")
        self.model_home = model_home if model_home is not None else self.root
        self.directory(self.model_home / "models")
        self.database = self.root / "potaje.sqlite3"
        for suffix in ("", "-journal", "-wal", "-shm"):
            path = self.database.with_name(self.database.name + suffix)
            if path.exists() or path.is_symlink():
                if plain(path).stat().st_nlink != 1:
                    raise Problem("Use an application-owned workspace.")
        with self.connect() as conn:
            for table in ("assets", "jobs", "profiles", "settings"):
                conn.execute(
                    f"CREATE TABLE IF NOT EXISTS {table} (id TEXT PRIMARY KEY, data TEXT NOT NULL)"
                )

    def directory(self, path: Path, *, unique: bool = False) -> Path:
        plain(path.parent)
        if path.is_symlink():
            raise Problem("The workspace contains a linked directory.")
        path.mkdir(exist_ok=not unique)
        return plain(path)

    @contextmanager
    def lock(self):
        path = self.root / ".session"
        if path.exists() or path.is_symlink():
            if plain(path).stat().st_nlink != 1:
                raise Problem("Use an application-owned workspace.")
        with path.open("ab+") as handle:
            handle.seek(0)
            if os.name == "nt":
                import msvcrt

                try:
                    msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
                except OSError:
                    raise Problem("Potaje Clipper is already using this workspace.") from None
            else:
                import fcntl

                try:
                    fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
                except OSError:
                    raise Problem("Potaje Clipper is already using this workspace.") from None
            yield

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.database, timeout=10)) as conn, conn:
            yield conn

    def put(self, table: Literal["assets", "jobs", "profiles", "settings"], key: str, data: str) -> None:
        with self.connect() as conn:
            conn.execute(f"INSERT OR REPLACE INTO {table} (id,data) VALUES (?,?)", (key, data))

    def get(self, table: Literal["assets", "jobs", "profiles", "settings"], key: str) -> str | None:
        with self.connect() as conn:
            row = conn.execute(f"SELECT data FROM {table} WHERE id=?", (key,)).fetchone()
        return row[0] if row else None

    def asset(self, key: str) -> Asset:
        raw = self.get("assets", key)
        if raw is None:
            raise Problem("Recording not found.")
        return Asset.model_validate_json(raw)

    def matching_assets(self, digest: str, name: str) -> list[Asset]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT data FROM assets WHERE json_extract(data, '$.digest') = ? "
                "AND json_extract(data, '$.name') = ? ORDER BY rowid DESC",
                (digest, name),
            )
            return [Asset.model_validate_json(data) for (data,) in rows]

    def job(self, key: str) -> Job:
        raw = self.get("jobs", key)
        if raw is None:
            raise Problem("Job not found.")
        return Job.from_saved(raw)

    def jobs(self, *, all_jobs: bool = False) -> list[Job]:
        with self.connect() as conn:
            query = "SELECT data FROM jobs ORDER BY rowid DESC" + ("" if all_jobs else " LIMIT 30")
            return [Job.from_saved(data) for (data,) in conn.execute(query)]

    def profiles(self) -> list[dict]:
        with self.connect() as conn:
            custom = [
                self.describe_profile(key, Profile.model_validate_json(data))
                for key, data in conn.execute("SELECT id,data FROM profiles ORDER BY rowid")
            ]
        return [*(self.describe_profile(key, self.profile(key)) for key in PRESETS), *custom]

    @staticmethod
    def describe_profile(key: str, profile: Profile) -> dict:
        return {"id": key, "built_in": key in PRESETS, "profile": profile.model_dump()}

    def profile(self, key: str) -> Profile:
        raw = self.get("settings" if key in PRESETS else "profiles", key)
        if raw:
            return Profile.model_validate_json(raw)
        if key in PRESETS:
            return PRESETS[key].model_copy(deep=True)
        raise Problem("Personality not found.")

    def save_profile(self, value: Profile, key: str | None = None) -> dict:
        if key:
            self.profile(key)
        else:
            key = new_id()
        self.put("settings" if key in PRESETS else "profiles", key, value.model_dump_json())
        return self.describe_profile(key, value)

    def reset_profile(self, key: str) -> dict:
        if key not in PRESETS:
            raise Problem("Choose a built-in personality to reset.")
        with self.connect() as conn:
            conn.execute("DELETE FROM settings WHERE id=?", (key,))
        return self.describe_profile(key, PRESETS[key])

    def active_profile(self, fallback: str) -> str:
        value = self.get("settings", "active")
        return json.loads(value) if value else fallback

    def set_active_profile(self, key: str) -> None:
        self.profile(key)
        self.put("settings", "active", json.dumps(key))
