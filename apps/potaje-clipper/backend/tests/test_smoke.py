import hashlib
import json
import os
import re
import time
from io import BytesIO
from pathlib import Path
from threading import Event
from zipfile import ZipFile

import pytest
from fastapi.testclient import TestClient

from potaje import media
from potaje.api import create_app
from potaje.models import GENERIC, POTAJE
from potaje.process import Problem, executable, run


def make_video(path: Path, speech: Path | None):
    audio = ["-i", str(speech)] if speech else ["-f", "lavfi", "-i", "sine=frequency=430"]
    run(
        [
            *media.ffmpeg(),
            "-f",
            "lavfi",
            "-i",
            "testsrc2=s=640x360:r=30",
            *audio,
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=190",
            "-map",
            "0:v",
            "-map",
            "1:a",
            "-map",
            "2:a",
            "-metadata:s:a:0",
            "title=Microphone",
            "-metadata:s:a:1",
            "title=Gameplay",
            "-af:a:0",
            "apad",
            "-t",
            "27",
            "-c:v",
            "libx264",
            "-preset",
            "ultrafast",
            "-c:a",
            "aac",
            str(path),
        ],
        Event(),
        "Could not generate fixture.",
        timeout=35,
    )


def wait(client, key):
    for _ in range(1100):
        job = client.get("/api/jobs/" + key).json()
        if job["state"] not in {"analyzing", "queued", "exporting"}:
            assert not job["error"], job
            return job
        time.sleep(0.2)
    pytest.fail("Job did not finish")


@pytest.mark.media
@pytest.mark.parametrize(
    "size",
    [
        None,
        pytest.param("base", marks=pytest.mark.model),
        pytest.param("small", marks=pytest.mark.model),
    ],
)
def test_real_pipeline(tmp_path, size):
    try:
        executable("ffmpeg")
        executable("ffprobe")
    except Problem as exc:
        pytest.skip(str(exc))
    root = tmp_path / "workspace"
    exports = tmp_path / "separate clips"
    model_home = tmp_path / "software"
    model_home.mkdir()
    speech = None
    whisper = size is not None
    if whisper:
        variable = "POTAJE_SMOKE_SMALL" if size == "small" else "POTAJE_SMOKE_MODEL"
        if not (os.environ.get(variable) and os.environ.get("POTAJE_SMOKE_SPEECH")):
            pytest.skip("Install the model and generate the speech fixture first.")
        import shutil

        model = Path(os.environ[variable])
        speech = Path(os.environ["POTAJE_SMOKE_SPEECH"])
        target = model_home / "models" / f"whisper-{size}"
        target.mkdir(parents=True)
        for name in ("config.json", "tokenizer.json", "vocabulary.txt", "model.bin"):
            shutil.copyfile(model / name, target / name)
    source = tmp_path / "sample & speech.mkv"
    make_video(source, speech)
    h1 = hashlib.sha256(source.read_bytes()).hexdigest()
    origin = "http://127.0.0.1:8765"
    with TestClient(
        create_app(root, tmp_path / "ui", exports=exports, model_home=model_home), base_url=origin
    ) as client:
        session = client.get("/api/session").json()
        assert session["export_root"] == str(exports)
        assert session["whisper_models"] == ([size] if whisper else [])
        headers = {"Origin": origin, "X-Potaje-Token": session["token"]}
        resp = client.post(
            "/api/import",
            content=source.read_bytes(),
            headers={**headers, "X-Potaje-Filename": "sample%20%26%20speech.mkv"},
        )
        assert resp.status_code == 200, resp.text
        asset = resp.json()
        assert asset["digest"] == h1
        assert len(asset["media"]["audio"]) == 2
        if not whisper:
            repeat_import = client.post(
                "/api/import",
                content=source.read_bytes(),
                headers={**headers, "X-Potaje-Filename": "sample%20%26%20speech.mkv"},
            )
            assert repeat_import.json()["id"] == asset["id"]
            assert len(list((root / "inputs").iterdir())) == 1
        options = {
            "track": asset["media"]["audio"][0]["index"],
            "profile_id": POTAJE,
            "duration": 15,
            "count": 1,
            "semantic": size == "base" and os.environ.get("POTAJE_SMOKE_OLLAMA") == "1",
            "audio_only": not whisper,
            "whisper_model": size or "base",
        }
        endpoint = "/api/jobs/" + asset["id"]
        if whisper:
            profile = client.get("/api/profiles").json()[0]["profile"]
            profile["language"] = "en"
            if size == "small":
                profile["hotwords"] = "Americans, country"
            response = client.put(f"/api/profiles/{POTAJE}", headers=headers, json=profile)
            assert response.status_code == 200, response.text
        first = client.post(endpoint, headers=headers, json=options)
        assert first.status_code == 200, first.text
        job = wait(client, first.json()["id"])
        assert job["state"] == "ready"
        assert job["profile"]["weights"]["dry_humor"] == 95
        assert job["transcription"] == ("whisper" if whisper else "audio")
        assert job["candidates"]
        assert job["candidates"][0]["description"]
        if options["semantic"]:
            assert job["ranking"] == "local Ollama + heuristic", job["notice"]
        if not whisper:
            another = client.post(endpoint, headers=headers, json={**options, "profile_id": GENERIC})
            other_job = wait(client, another.json()["id"])
            assert other_job["profile"]["weights"]["reactions"] != job["profile"]["weights"]["reactions"]
            moments = "/api/jobs/" + job["id"] + "/moments"
            assert (
                client.post(
                    moments, headers=headers, json={"position": asset["media"]["duration"] + 1}
                ).status_code
                == 400
            )
            added = client.post(moments, headers=headers, json={"position": 16})
            assert added.status_code == 200, added.text
            manual = added.json()["candidates"][-1]
            assert manual["manual"] and manual["start"] == 11 and manual["end"] == 26
            assert client.get("/api/jobs/" + job["id"]).json()["candidates"][-1] == manual
            assert client.post(moments, headers=headers, json={"position": 16}).status_code == 400
            assert client.post(moments, headers=headers, json={"start": 10, "end": 2}).status_code == 422
            assert (
                client.post(
                    moments,
                    headers=headers,
                    json={"start": 10, "end": asset["media"]["duration"] + 1},
                ).status_code
                == 400
            )
            marked = client.post(moments, headers=headers, json={"start": 3.4, "end": 10.15})
            assert marked.status_code == 200, marked.text
            exact = marked.json()["candidates"][-1]
            assert exact["manual"] and (exact["start"], exact["end"]) == (3.4, 10.15)
            assert client.get("/api/jobs/" + job["id"]).json()["candidates"][-1] == exact
        endpoint = "/api/jobs/" + job["id"] + "/export"
        settings = {
            "clips": [job["candidates"][0]["id"]],
            "fps": 30,
            "subtitles": "social" if size == "small" else "burn" if whisper else "sidecar",
            "posting": [
                {
                    "id": job["candidates"][0]["id"],
                    "title": "¿Qué pasó acá? #GTA6",
                    "description": "Suscríbete para más clips. #shorts",
                }
            ],
        }
        bad = {**settings, "posting": [{**settings["posting"][0], "id": 999}]}
        assert client.post(endpoint, headers=headers, json=bad).status_code == 400
        assert client.post(endpoint, headers=headers, json=settings).status_code == 200
        done = wait(client, job["id"])
        assert done["state"] == "complete"
        first_batch = exports / done["exports"][0]
        glitch = re.search(r"\bglitch(?:es)?\b", job["candidates"][0]["text"], re.I)
        suffix = "#GTA6 #Glitch #PotajeCarcelario" if glitch else "#GTA6 #PotajeCarcelario #Shorts"
        filename = f"clip-01 {suffix}.mp4"
        clip_mp4 = first_batch / filename
        exported = media.probe(clip_mp4, Event())
        assert (exported.width, exported.height, exported.fps, exported.codec) == (
            1080,
            1920,
            30,
            "h264",
        )
        assert abs(exported.duration - 15) < 0.2
        assert exported.audio[0].codec == "aac"
        run(
            [*media.ffmpeg(), "-xerror", "-i", str(clip_mp4), "-f", "null", "-"],
            Event(),
            "Export decode failed.",
            timeout=30,
        )
        manifest = json.loads((first_batch / "report.json").read_text(encoding="utf-8"))
        assert manifest["input_sha256"] == h1
        assert manifest["whisper_model"] == size
        assert manifest["clips"][0]["path"] == filename
        expected_title = f"¿Qué pasó acá? {suffix}"
        expected_description = (
            "Suscríbete para más clips." + (" #shorts" if glitch else "") + f" {suffix}"
        )
        assert manifest["clips"][0]["selection"]["title"] == expected_title
        assert manifest["clips"][0]["selection"]["description"] == expected_description
        tags = run(
            [
                executable("ffprobe"),
                "-v",
                "error",
                "-show_entries",
                "format_tags=title,description",
                "-of",
                "json",
                str(clip_mp4),
            ],
            Event(),
            "Export tag check failed.",
            timeout=15,
        )
        assert json.loads(tags)["format"]["tags"] == {
            "title": expected_title,
            "description": expected_description,
        }
        if whisper:
            lines = clip_mp4.with_suffix(".srt").read_text(encoding="utf-8")
            assert re.search(r"00:\d\d:\d\d,\d{3} --> 00:\d\d:\d\d,\d{3}", lines)
            if size == "small":
                assert lines == lines.upper()
            assert any(word in lines.lower() for word in ("hill", "glitch", "chat", "country", "ask"))
        else:
            assert (
                client.post(
                    endpoint, headers=headers, json={"clips": [exact["id"]], "fps": 60}
                ).status_code
                == 200
            )
            repeated = wait(client, job["id"])
            assert len(set(repeated["exports"])) == 2
            assert clip_mp4.is_file()
            custom_output = exports / repeated["exports"][-1] / "clip-01 #PotajeCarcelario #Shorts.mp4"
            assert media.probe(custom_output, Event()).duration == pytest.approx(6.75, abs=0.05)
        url = f"/api/jobs/{job['id']}/exports/{done['exports'][0]}/1/clip.mp4"
        partial = client.get(url, headers={"Range": "bytes=0-63"})
        assert partial.status_code == 206 and len(partial.content) == 64
        assert "GTA6" in partial.headers["content-disposition"]
        bundle = client.get(url.rsplit("/", 2)[0] + "/mp4.zip")
        assert bundle.status_code == 200
        assert bundle.headers["content-type"] == "application/zip"
        with ZipFile(BytesIO(bundle.content)) as archive:
            assert archive.namelist() == [filename]
            assert archive.read(filename) == clip_mp4.read_bytes()
        foreign = f"/api/jobs/{job['id']}/exports/{'0' * 32}/mp4.zip"
        assert client.get(foreign).status_code == 404
    assert hashlib.sha256(source.read_bytes()).hexdigest() == h1
    print(f"Verified source SHA-256 {h1}; export {clip_mp4}")
