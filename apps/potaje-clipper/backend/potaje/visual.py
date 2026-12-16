"""Bounded local video sampling. Cached values contain no images or text."""

import math
import re
from collections.abc import Callable
from pathlib import Path
from threading import Event
from typing import Annotated

import numpy as np
from pydantic import Field, TypeAdapter, ValidationError

from . import media
from .process import Problem, atomic, check, plain, run

WIDTH, HEIGHT, CHUNK = 64, 36, 300
PIXELS = WIDTH * HEIGHT
Byte = Annotated[int, Field(strict=True, ge=0, le=255)]
Row = tuple[Byte, Byte, Byte, Byte, Byte]
ROWS = TypeAdapter(Annotated[list[Row], Field(max_length=media.MAX_DURATION)])
# Column 0 is full frame. Other columns are hints for common HUD layouts.
GAMES = {
    "valorant": (1, "spike,defuse,desactivar,plantaron,ace,último jugador"),
    "cs2": (1, "defuse,plantada,desactivar,bomba,ace,clutch"),
    "apex legends": (1, "squad wipe,knocked,campeón,escuadrón,revivir,respawn"),
    "fortnite": (2, "victoria magistral,victory royale,tormenta,último círculo,top uno"),
    "rocket league": (2, "gol,goal,atajada,salvada,overtime,prórroga"),
    "league of legends": (1, "barón,baron,dragón,dragon,pentakill,robaron,nexo"),
    "gta v": (3, "persecución,policía,estrellas,choqué,atropelló,wasted,busted"),
    "minecraft": (4, "creeper,diamante,diamonds,lava,enderman,nether"),
    "elden ring": (4, "boss,jefe,segunda fase,última poción,you died"),
    "warzone": (1, "gulag,último círculo,team wipe,escuadrón,reanimar"),
}
ALIASES = {
    "gta 5": "gta v",
    "gta5": "gta v",
    "gtav": "gta v",
    "gta": "gta v",
    "grand theft auto v": "gta v",
    "grand theft auto 5": "gta v",
    "gta online": "gta v",
    "lol": "league of legends",
    "apex": "apex legends",
    "counter strike 2": "cs2",
    "cs 2": "cs2",
    "call of duty warzone": "warzone",
    "cod warzone": "warzone",
}


def game_hints(name: str) -> tuple[int, str]:
    key = " ".join(re.findall(r"\w+", name.casefold()))
    return GAMES.get(ALIASES.get(key, key), (0, ""))


def measure(raw: bytes, previous: np.ndarray | None) -> tuple[list[Row], np.ndarray]:
    if not raw or len(raw) % PIXELS:
        raise Problem("Incomplete visual samples.")
    frames = np.frombuffer(raw, dtype=np.uint8).reshape(-1, HEIGHT, WIDTH).astype(np.int16)
    delta = np.abs(np.diff(frames, axis=0, prepend=frames[:1] if previous is None else previous))
    regions = (delta, delta[:, :9, 44:], delta[:, :7, 22:42], delta[:, 26:, :18], delta[:, 29:, 16:48])
    values = np.stack([region.mean(axis=(1, 2)) for region in regions], axis=1)
    # One row per second, retaining short bursts in either half.
    rows = np.maximum.reduceat(values, np.arange(0, len(frames), 2), axis=0)
    return [tuple(row) for row in rows.round().astype(int).tolist()], frames[-1:].copy()


def scan(
    source: Path, duration: float, cache: Path, cancel: Event, progress: Callable[[int], None]
) -> list[Row]:
    check(cancel)
    seconds = math.ceil(duration)
    plain(cache.parent)
    if cache.exists() or cache.is_symlink():
        plain(cache)
        try:
            with cache.open("rb") as handle:
                data = handle.read(seconds * 24 + 1)
            if len(data) <= seconds * 24:
                rows = ROWS.validate_json(data)
                if len(rows) == seconds:
                    return rows
        except ValidationError:
            pass  # Recompute invalid measurements from the checked input.
    _, opts = media.inputs(source)
    rows = []
    previous = None
    for offset in range(0, seconds, CHUNK):
        check(cancel)
        progress(offset * 100 // seconds)
        span = min(CHUNK, seconds - offset)
        count = 2 * span
        raw = run(
            [
                *media.ffmpeg(),
                *opts,
                "-ss",
                str(offset),
                "-i",
                str(source),
                "-map",
                "0:V:0",
                "-an",
                "-sn",
                "-dn",
                "-t",
                str(span),
                "-vf",
                f"fps=2:start_time=0:round=up,scale={WIDTH}:{HEIGHT}:flags=bilinear,format=gray",
                "-frames:v",
                str(count),
                "-threads",
                "1",
                "-f",
                "rawvideo",
                "pipe:1",
            ],
            cancel,
            "Could not scan video frames.",
            timeout=max(60, span * 2),
            limit=count * PIXELS,
        )
        block, previous = measure(raw, previous)
        if len(block) < span - 1:
            raise Problem("Visual scan ended early.")
        rows.extend(block)
        if len(block) < span:
            rows.append((0, 0, 0, 0, 0))
    check(cancel)
    atomic(cache, ROWS.dump_json(rows).decode("ascii"))
    return rows


def activity(rows: list[Row], region: int) -> list[int]:
    """Contrast changes with nearby play so continuous movement doesn't dominate."""
    if not rows:
        return []
    values = np.asarray(rows, dtype=float)
    motion = values[:, 0]
    nearby = np.lib.stride_tricks.sliding_window_view(np.pad(motion, 15, mode="edge"), 31)
    baseline = np.median(nearby, axis=1)
    burst = np.clip((motion - baseline - 3) / (baseline + 30), 0, 1)
    adjacent = np.maximum(np.r_[0, burst[:-1]], np.r_[burst[1:], 0])
    # A single hard cut is weaker evidence than sustained activity.
    score = burst * 0.48 + np.minimum(burst, adjacent) * 0.42
    if region:
        score += 0.5 * np.clip((values[:, region] - motion - 5) / 30, 0, 1)
    return np.rint(np.minimum(1, score) * 100).astype(int).tolist()


def timeline(scores: list[int]) -> list[int]:
    if not scores:
        return []
    bins = min(120, len(scores))
    starts = np.arange(bins) * len(scores) // bins
    return np.maximum.reduceat(scores, starts).tolist()
