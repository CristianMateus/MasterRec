import json
from threading import Event

import pytest
from pydantic import ValidationError

from potaje import editor, media
from potaje.models import GENERIC, POTAJE, PRESETS, Candidate, Profile, Segment
from potaje.pipeline import safe_name
from potaje.process import Problem, plain, run
from potaje.storage import Store


@pytest.mark.parametrize(
    "name",
    ["../demo.mp4", "a\\b.mp4", "https://test.local/a.mp4", "bad\nname.mp4", "media.png", "demo.mp4 "],
)
def test_reject_unsafe_filename(name):
    with pytest.raises(Problem):
        safe_name(name)


def test_media_requires_signature(tmp_path):
    fake = tmp_path / "source.mp4"
    fake.write_text("https://example.com/video")
    with pytest.raises(Problem):
        media.inputs(fake)
    with pytest.raises(Problem):
        plain(tmp_path / ".." / "source.mp4")


def test_metadata_and_audio():
    metadata = media.parse_metadata(
        {
            "streams": [
                {
                    "codec_type": "video",
                    "codec_name": "h264",
                    "width": 1920,
                    "height": 1080,
                    "avg_frame_rate": "30000/1001",
                    "side_data_list": [{"rotation": 90}],
                },
                {"codec_type": "audio", "codec_name": "aac", "index": 3, "tags": {"title": "Mic"}},
            ],
            "format": {"duration": "90"},
        },
        125,
    )
    assert metadata.aspect == pytest.approx(9 / 16)
    assert metadata.fps == pytest.approx(30000 / 1001)
    assert media.audio_track(metadata, None) == 3
    with pytest.raises(Problem):
        media.audio_track(metadata, 4)


def test_personality_persistence_and_immutable_defaults(tmp_path):
    first = Store(tmp_path)
    changed = PRESETS[POTAJE].model_copy(update={"name": "Edited"})
    first.save_profile(changed, POTAJE)
    saved = first.save_profile(changed)
    first.set_active_profile(saved["id"])
    second = Store(tmp_path)
    assert second.active_profile(POTAJE) == saved["id"]
    assert second.profile(POTAJE).name == "Edited"
    assert second.profile(saved["id"]).name == "Edited"
    assert second.reset_profile(POTAJE)["profile"]["name"] == "Potaje Carcelario"
    with pytest.raises(ValidationError):
        Profile.model_validate({"name": "bad", "weights": {"sarcasm": 101}, "command": "anything"})


def test_personalities_change_order_and_deduplicate():
    words = [
        Segment(start=1, end=8, text="Claro que sí, obviamente perfecto, NPC glitch, parce."),
        Segment(start=19, end=26, text="We went over the hill and saw a house."),
    ]
    levels = [0.02] * 32
    levels[24] = 0.9
    scores = {}
    for key in (POTAJE, GENERIC):
        items = editor.candidates(32, 15, words, levels, PRESETS[key], Event())
        chosen = editor.deduplicate(items, 5)
        scores[key] = chosen[0].start
        assert all(0 <= c.start < c.end <= 32 for c in chosen)
        assert all(
            a.end <= b.start or b.end <= a.start for i, a in enumerate(chosen) for b in chosen[i + 1 :]
        )
    assert scores[POTAJE] < scores[GENERIC]


def test_reaction_starts_a_window_with_context():
    words = [
        Segment(start=0, end=12, text="El carro está aquí y seguimos por la ruta."),
        Segment(start=35, end=39, text="¡No puede ser! ¿Qué acaba de pasar?"),
    ]
    levels = [0.02] * 52
    levels[35] = 0.85
    winner = editor.deduplicate(editor.candidates(52, 15, words, levels, PRESETS[POTAJE], Event()), 1)[0]
    assert winner.start == 30 and winner.end == 45
    assert "early surprise" in winner.reason


def test_timestamp_and_subtitles():
    with pytest.raises(ValidationError):
        Segment(start=4, end=3, text="bad")
    with pytest.raises(ValidationError):
        Segment(start=float("nan"), end=5, text="bad")
    clip = Candidate(id=1, start=5, end=7, text="", score=33, title="", reason="")
    captions = media.subtitles(
        [Segment(start=4, end=6, text="<b>Hello world</b>"), Segment(start=6, end=8, text="Goodbye")],
        clip,
    )
    assert "00:00:00,000 --> 00:00:01,000" in captions
    assert "00:00:01,000 --> 00:00:02,000" in captions
    assert "Goodbye" in captions
    assert "<" not in captions


def test_ai_output_validation():
    clip = Candidate(id=1, start=5, end=7, text="", score=33, title="", reason="")
    result = {"id": 1, "score": 60, "title": "Review this", "reason": "Standalone context"}
    assert editor.validate_reviews(json.dumps({"clips": [result]}), [clip]).clips[0].id == 1
    for bad in (
        [result, result],
        [{**result, "id": 5}],
        [{**result, "score": 1000}],
        [{**result, "start": 0}],
        [{**result, "path": "outside"}],
    ):
        with pytest.raises(ValueError):
            editor.validate_reviews(json.dumps({"clips": bad}), [clip])


def test_ungrounded_model_title_falls_back_to_excerpt():
    clip = Candidate(
        id=1,
        start=5,
        end=7,
        text="El carro cayó por el piso",
        score=33,
        title="El carro cayó",
        reason="Relative audio peak",
    )
    assert editor.grounded_title("Inappropriate Content", clip) == clip.title
    assert editor.grounded_title("El carro bajo el piso", clip) == "El carro bajo el piso"


def test_spanish_posting_copy_uses_a_complete_sentence():
    title, description = editor.posting_copy(
        "Y también se nos olvidó lo de antes. El carro pasó por el piso. Porque después no", 0, "es"
    )
    assert title == "El carro pasó por el piso"
    assert "lo de antes" not in description and "Porque después" not in description
    assert "Suscríbete" in description
    assert len(title) <= 100 and len(description) <= 300


@pytest.mark.parametrize(
    ("text", "headline"),
    [
        (
            "y a BYD también tienen otros productos híbridos y se te olvidó cargarlo",
            "Híbridos de BYD: ¿qué pasa si se te olvida cargar?",
        ),
        (
            "y, por ejemplo, a ir a Melgar tiene que planearlo muy bien porque todavía no hay super cargadores",
            "¿Cómo planeas un viaje a Melgar si necesitas recargar?",
        ),
        (
            "tiene además 4x4 imagínense en 800 kilómetros es muchísimo",
            "Un 4x4 y la pregunta por su autonomía",
        ),
        (
            "El Starship mi respeto es para los ingenieros más que todo porque",
            "Starship vista desde la ingeniería",
        ),
        ("quiero, quiero escenar esto. Ah, ese no era, pero bueno.", "Clip por revisar · 8:33"),
    ],
)
def test_posting_updates_legacy_clip_copy(text, headline):
    from potaje.posting import refresh_copy

    clip = Candidate(
        id=2,
        start=513,
        end=548,
        text=text,
        score=68,
        reason="",
        title="«y algo se cortó»… ¿Qué pasó acá?",
        description="En este clip · «y algo se cortó» Suscríbete para más clips.",
    )
    refreshed = refresh_copy(clip, "es")
    assert refreshed.title == headline
    assert refreshed.description != clip.description
    assert (refreshed.id, refreshed.start, refreshed.end) == (clip.id, clip.start, clip.end)
    kept = refresh_copy(clip.model_copy(update={"title": "Un título revisado"}), "es")
    assert kept.title == "Un título revisado"


def test_hashtags_follow_the_topic_and_fit_the_title():
    from potaje.posting import append_hashtags, merge_hashtags, suggested_hashtags

    tags = suggested_hashtags("En GTA seis el NPC hizo algo inesperado", True)
    assert tags == ["#GTA6", "#PotajeCarcelario", "#Shorts"]
    assert suggested_hashtags("Esto no menciona ningún juego", True) == ["#PotajeCarcelario", "#Shorts"]
    assert suggested_hashtags("", True, "GTA_6 - directo.mp4") == tags
    assert merge_hashtags(["#shorts"], tags) == ["#shorts", "#GTA6", "#PotajeCarcelario"]
    title = append_hashtags("Una jugada inesperada " * 8 + "#shorts", tags, 100)
    assert len(title) <= 100 and title.endswith(" ".join(tags))
    assert title.casefold().count("#shorts") == 1


def test_archive_streams_multiple_mp4s_in_numeric_order(tmp_path):
    from io import BytesIO
    from zipfile import ZipFile

    from potaje.archive import mp4_archive

    paths = [tmp_path / "one.mp4", tmp_path / "two.mp4"]
    paths[0].write_bytes(b"a" * (2 * 1024 * 1024))
    paths[1].write_bytes(b"second")
    chunks = list(mp4_archive(paths))
    assert max(map(len, chunks)) < 1100000
    with ZipFile(BytesIO(b"".join(chunks))) as archive:
        assert archive.namelist() == ["clip-01.mp4", "clip-02.mp4"]
        assert archive.testzip() is None
        assert archive.read("clip-02.mp4") == paths[1].read_bytes()


def test_subprocess_arguments_are_literal(tmp_path):
    import sys

    answer = run(
        [sys.executable, "-c", "import sys; print(sys.argv[1])", "file & echo unsafe"],
        Event(),
        "failed",
        timeout=5,
        cwd=tmp_path,
    )
    assert answer.strip() == b"file & echo unsafe"


def test_cancellation_stops_child(tmp_path):
    import sys
    from threading import Timer
    from time import monotonic

    from potaje.process import Cancelled

    flag = Event()
    timer = Timer(0.35, flag.set)
    started = monotonic()
    timer.start()
    try:
        with pytest.raises(Cancelled):
            run(
                [sys.executable, "-c", "import time; time.sleep(20)"],
                flag,
                "failed",
                timeout=5,
                cwd=tmp_path,
            )
    finally:
        timer.join()
    assert monotonic() - started < 4


def test_changed_workspace_copy_fails_safely(tmp_path):
    from hashlib import sha256
    from time import monotonic, sleep

    from potaje.models import Analysis
    from potaje.pipeline import Engine
    from potaje.storage import Asset

    store = Store(tmp_path)
    key = "a" * 32
    source = tmp_path / "inputs" / key
    source.write_bytes(b"changed")
    record = Asset(
        id=key,
        name="recording.mp4",
        digest=sha256(b"original").hexdigest(),
        media=media.Media(
            duration=15,
            size=8,
            width=640,
            height=360,
            rotation=0,
            aspect=16 / 9,
            fps=30,
            codec="h264",
            audio=[],
        ),
    )
    engine = Engine(store)
    try:
        job = engine.analyze(record, Analysis(), audio_only=True)
        deadline = monotonic() + 5
        while store.job(job.id).active and monotonic() < deadline:
            sleep(0.02)
        finished = store.job(job.id)
        assert finished.state == "failed"
        assert finished.error == "The workspace copy changed. Import the recording again."
        assert not finished.exports
        assert source.read_bytes() == b"changed"
    finally:
        engine.stop()


def test_spanish_short_story_outranks_dense_chatter():
    from potaje.posting import suggested_hashtags

    speech = [
        Segment(start=0, end=15, text="Estamos esperando que cargue la partida."),
        Segment(start=30, end=33, text="Me queda la última bala."),
        Segment(start=36, end=39, text="¡Sobreviví por poco!"),
    ]
    clips = editor.candidates(55, 15, speech, [0.01] * 55, PRESETS[POTAJE], Event())
    best = editor.deduplicate(clips, 1)[0]
    assert best.start <= 30 and best.end >= 39
    assert "setup followed by payoff" in best.reason
    assert best.title == "¡Sobreviví por poco!"
    assert best.description == "Me queda la última bala."
    assert suggested_hashtags(best.text, True, "GTA_6.mp4") == [
        "#GTA6",
        "#UltimaBala",
        "#PotajeCarcelario",
    ]


def test_social_captions_preserve_accents_and_strip_markup():
    clip = Candidate(id=0, start=2, end=6, text="", title="", reason="", score=0)
    segments = [Segment(start=2, end=6, text="¡Qué jugada! {Me} queda la última bala.")]
    captions = media.subtitles(segments, clip, social=True)
    assert media.social_groups("¡La última bala me salvó!".split()) == ["¡LA ÚLTIMA BALA ME SALVÓ!"]
    assert "¡QUÉ JUGADA!" in captions and "ÚLTIMA" in captions
    assert "{" not in captions and "00:00:04,000" in captions
    assert "¡Qué jugada!" in media.subtitles(segments, clip)


def test_unavailable_qwen_keeps_builtin_highlights(tmp_path, monkeypatch):
    def unavailable(*args, **kwargs):
        raise Problem("Local Qwen did not finish.")

    monkeypatch.setattr(editor, "run", unavailable)
    clips = [Candidate(id=0, start=0, end=15, text="Hola", title="Hola", reason="", score=65)]
    ranked, used = editor.rerank(PRESETS[POTAJE], clips, tmp_path, Event())
    assert not used and ranked == clips
    assert not (tmp_path / "editorial.json").exists()


def test_focus_changes_winner_without_changing_profile():
    words = [
        Segment(start=1, end=9, text="Estamos en el mapa de la ciudad."),
        Segment(start=25, end=32, text="Un clutch en el mapa de Ascent."),
    ]

    def winner(**kwargs):
        items = editor.candidates(45, 15, words, [], PRESETS[GENERIC], Event(), **kwargs)
        return editor.deduplicate(items, 1)[0]

    assert winner().start < 10
    assert "gameplay focus" in winner(focus="gameplay").reason
    assert "Ascent" in winner(cues="Valorant, ASCENT").text
    assert winner(cues=".*").start < 10


def test_recording_controls_are_bounded():
    from potaje.models import Analysis

    for invalid in ({"focus": "unknown"}, {"cues": "a" * 121}, {"cues": "bad\ntext"}, {"cues": 1}):
        with pytest.raises(ValidationError):
            Analysis(**invalid)


def test_story_opening_between_grid_points_beats_loading():
    words = [
        Segment(start=0, end=15, text="Estamos buscando partida, esperando que cargue."),
        Segment(start=27, end=30, text="Last chance."),
        Segment(start=39, end=41, text="We won!"),
    ]
    items = editor.candidates(70, 15, words, [], PRESETS[GENERIC], Event(), focus="stories")
    best = editor.deduplicate(items, 1)[0]
    assert 26 <= best.start <= 27 and best.end >= 41
    assert "stories focus" in best.reason
    assert all(c.text for c in editor.deduplicate(items, 12))


def test_long_cut_trims_partial_words_at_edges():
    words = [
        Segment(start=0, end=6, text="Before"),
        Segment(start=7, end=12, text="Watch this!"),
        Segment(start=23, end=28, text="We won!"),
        Segment(start=29, end=34, text="After"),
    ]
    items = editor.candidates(34, 30, words, [], PRESETS[GENERIC], Event())
    assert any(c.start == 0 and c.end == 29 and "After" not in c.text for c in items)


def test_overlay_text_is_bounded_and_cannot_supply_ass_markup():
    from potaje.models import Overlay

    for bad in ("a" * 73, "x\nDialogue: 0", 123):
        with pytest.raises(ValidationError):
            Overlay(id=1, top=bad)
    rendered = media.overlay_ass(Overlay(id=1, top=r"Hola {\pos(0,0)}", bottom="¡Qué partida!"))
    assert "{" not in rendered and r"\pos" not in rendered
    assert "¡Qué partida!" in rendered
    assert "34D5FF" in media.overlay_ass(Overlay(id=1, bottom="Sobrevivo? 😮"))
    assert media.overlay_ass(Overlay(id=1)) == ""


def test_edge_app_launch_is_separate(tmp_path, monkeypatch):
    from potaje import process

    edge = tmp_path / "Microsoft/Edge/Application/msedge.exe"
    edge.parent.mkdir(parents=True)
    edge.touch()
    for key in ("ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"):
        monkeypatch.setenv(key, str(tmp_path))
    calls = []
    monkeypatch.setattr(process.subprocess, "Popen", lambda cmd, **kwargs: calls.append(cmd))
    process.open_edge("http://127.0.0.1:8765", tmp_path / "no-watcher")
    assert calls[0][0] == str(edge)
    assert "--app=http://127.0.0.1:8765" in calls[0]
    assert "--user-data-dir=" + str(tmp_path / "PotajeClipper/Browser") in calls[0]
