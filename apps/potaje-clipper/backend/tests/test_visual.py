from threading import Event

import numpy as np
import pytest
from pydantic import ValidationError

from potaje import editor, visual
from potaje.models import Analysis, Profile, Segment
from potaje.process import Cancelled, Problem


def rank(scores, words=None, terms=""):
    items = editor.candidates(
        90, 15, words or [], [], Profile(name="Test"), Event(), activity=scores, game_terms=terms
    )
    return editor.deduplicate(items, 1)[0]


def test_silent_action_beats_a_single_cut_and_quiet_speech():
    frames = np.zeros((180, 36, 64), dtype=np.uint8)
    frames[20:] = 80
    frames[120:128:2] = 220
    rows, _ = visual.measure(frames.tobytes(), None)
    scores = visual.activity(rows, 0)
    assert scores[60] > scores[10] > scores[0]
    picked = rank(scores, [Segment(start=1, end=4, text="Waiting for the match")])
    assert picked.start <= 60 < picked.end
    assert "screen activity" in picked.reason
    assert len(visual.timeline(scores * 20)) == 120


def test_hud_change_and_game_terms():
    frames = np.zeros((180, 36, 64), dtype=np.uint8)
    frames[100:, :9, 44:] = 100
    rows, _ = visual.measure(frames.tobytes(), None)
    region, terms = visual.game_hints("VALORANT")
    assert max(visual.activity(rows, 0)) < 20
    assert visual.activity(rows, region)[50] >= 20
    assert visual.game_hints("GTA 5") == visual.game_hints("GTA V")
    assert visual.game_hints("Unknown") == (0, "")
    words = [
        Segment(start=1, end=7, text="We are walking."),
        Segment(start=40, end=44, text="Spike planted."),
    ]
    assert rank([], words).start < 10
    assert "game vocabulary" in rank([], words, terms).reason
    assert "game vocabulary" in rank([], words, "spike planted").reason
    assert rank([], words, ".*").start < 10


def test_visual_cache_and_cancel(tmp_path, monkeypatch):
    cache = tmp_path / "data.json"
    source = tmp_path / "input"
    source.write_bytes(b"\x1a\x45\xdf\xa3")
    monkeypatch.setattr(visual.media, "ffmpeg", lambda: ["ffmpeg"])
    calls = []

    def sample(args, cancel, error, **options):
        calls.append(args)
        return bytes(options["limit"])

    monkeypatch.setattr(visual, "run", sample)
    cache.write_text("[[true,0,0,0,0]]")
    rows = visual.scan(source, 301, cache, Event(), lambda _: None)
    assert len(rows) == 301 and len(calls) == 2
    assert all("file" in args and "pipe:1" == args[-1] for args in calls)
    assert visual.scan(source, 301, cache, Event(), lambda _: None) == rows
    assert len(calls) == 2
    stop = Event()
    stop.set()
    with pytest.raises(Cancelled):
        visual.scan(source, 301, cache, stop, lambda _: None)
    with pytest.raises(Problem):
        visual.measure(b"bad", None)


def test_strict_game_controls_and_legacy_defaults():
    assert not Analysis().visual
    for values in ({"game": "x" * 81}, {"game": "one\ntwo"}, {"game": 5}, {"visual": "yes"}):
        with pytest.raises(ValidationError):
            Analysis(**values)


def test_repeated_long_transcript_removed():
    pick = rank([])
    pick.text = "this one long phrase repeats across the entire recorded session"
    other = pick.model_copy(update={"start": 60, "end": 75, "id": 100})
    assert editor.deduplicate([pick, other], 2) == [pick]
