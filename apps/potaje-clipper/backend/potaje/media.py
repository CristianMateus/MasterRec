import json
import math
import re
import textwrap
import wave
from fractions import Fraction
from pathlib import Path
from threading import Event

import numpy as np

from .models import AudioTrack, Candidate, CaptionStyle, Media, Overlay, Segment
from .process import Problem, check, executable, plain, run

MAX_BYTES = 32 * 1024**3
MAX_DURATION = 8 * 3600
EXTENSIONS = {".mp4", ".mov", ".mkv", ".webm", ".avi"}
FORMATS = {"mov", "matroska", "avi"}


def inputs(path: Path) -> tuple[str, list[str]]:
    path = plain(path)
    if not path.is_file() or not 0 < path.stat().st_size <= MAX_BYTES:
        raise Problem("Use a local recording no larger than 32 GiB.")
    with path.open("rb") as handle:
        head = handle.read(16)
    if head[:4] == b"\x1a\x45\xdf\xa3":
        fmt = "matroska"
    elif head[:4] == b"RIFF" and head[8:12] == b"AVI ":
        fmt = "avi"
    elif head[4:8] in {b"ftyp", b"wide", b"free", b"mdat", b"moov", b"skip"}:
        fmt = "mov"
    else:
        raise Problem("Use an MP4, MOV, MKV, WebM or AVI recording with a valid media header.")
    opts = [
        "-protocol_whitelist",
        "file",
        "-format_whitelist",
        fmt,
        "-f",
        fmt,
        "-threads",
        "4",
        "-max_pixels",
        "16777216",
    ]
    if fmt == "mov":
        opts += ["-enable_drefs", "0", "-use_absolute_path", "0"]
    return fmt, opts


def parse_metadata(payload: dict, size: int) -> Media:
    streams = payload["streams"]
    video = next(
        s
        for s in streams
        if s["codec_type"] == "video" and not s.get("disposition", {}).get("attached_pic")
    )
    duration = float(payload["format"]["duration"])
    width, height = int(video["width"]), int(video["height"])
    rotation = next(
        (item["rotation"] for item in video.get("side_data_list", []) if "rotation" in item),
        video.get("tags", {}).get("rotate", 0),
    )
    rotation = int(float(rotation)) % 360
    fps = (
        float(Fraction(video.get("avg_frame_rate") or "0/1"))
        if video.get("avg_frame_rate") != "0/0"
        else 0
    )
    sar = video.get("sample_aspect_ratio") or "1:1"
    aspect = (
        width / height * (float(Fraction(sar.replace(":", "/"))) if sar not in {"0:1", "N/A"} else 1)
    )
    if not (
        0.25 <= duration <= MAX_DURATION
        and 0 < width <= 8192
        and 0 < height <= 8192
        and width * height <= 16777216
        and math.isfinite(fps)
        and 0 <= fps <= 300
        and 0.03 <= aspect <= 35
        and len(streams) <= 64
    ):
        raise Problem("The recording exceeds the supported duration, size or stream limits.")
    return Media(
        duration=duration,
        size=size,
        width=width,
        height=height,
        rotation=rotation,
        aspect=1 / aspect if rotation in {90, 270} else aspect,
        fps=fps,
        codec=video["codec_name"],
        audio=[
            AudioTrack(
                index=s["index"],
                codec=s["codec_name"],
                label=str(s.get("tags", {}).get("title", ""))[:80],
            )
            for s in streams
            if s["codec_type"] == "audio"
        ],
    )


def probe(path: Path, cancel: Event) -> Media:
    _, opts = inputs(path)
    raw = run(
        [
            executable("ffprobe"),
            "-v",
            "error",
            "-max_alloc",
            "268435456",
            *opts,
            "-probesize",
            "12000000",
            "-analyzeduration",
            "15000000",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
            "-i",
            str(path),
        ],
        cancel,
        "Could not read this recording. It may be damaged or use an unsupported codec.",
        timeout=45,
    )
    try:
        return parse_metadata(json.loads(raw), path.stat().st_size)
    except (ValueError, TypeError, KeyError, StopIteration, ArithmeticError, OSError):
        raise Problem(
            "The recording does not contain a supported video stream with a valid duration."
        ) from None


def audio_track(media: Media, requested: int | None) -> int | None:
    if requested is None:
        return media.audio[0].index if media.audio else None
    if requested not in {track.index for track in media.audio}:
        raise Problem("Choose an audio track from this recording.")
    return requested


def ffmpeg() -> list[str]:
    return [
        executable("ffmpeg"),
        "-hide_banner",
        "-loglevel",
        "error",
        "-nostdin",
        "-n",
        "-max_alloc",
        "536870912",
        "-filter_threads",
        "2",
    ]


def index_preview(source: Path, output: Path, original: Media, cancel: Event) -> None:
    """Make a seekable, non-fragmented MP4, without decoding or changing the source."""
    _, opts = inputs(source)
    run(
        [
            *ffmpeg(),
            *opts,
            "-i",
            str(source),
            "-map",
            "0:V:0",
            "-map",
            "0:a?",
            "-sn",
            "-dn",
            "-map_metadata",
            "-1",
            "-map_chapters",
            "-1",
            "-c",
            "copy",
            "-movflags",
            "+faststart",
            "-f",
            "mp4",
            str(output),
        ],
        cancel,
        "No se pudo preparar la vista rápida. Sigue disponible el original.",
        timeout=3600,
    )
    result = probe(output, cancel)
    if (
        result.codec != original.codec
        or len(result.audio) != len(original.audio)
        or abs(result.duration - original.duration) > 0.5
    ):
        raise Problem("La copia de vista previa no pasó la verificación.")


def extract(source: Path, output: Path, track: int, duration: float, cancel: Event) -> None:
    _, opts = inputs(source)
    run(
        [
            *ffmpeg(),
            *opts,
            "-i",
            str(source),
            "-t",
            str(duration),
            "-map",
            f"0:{track}",
            "-vn",
            "-af",
            "aresample=async=1:first_pts=0",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-c:a",
            "pcm_s16le",
            str(output),
        ],
        cancel,
        "Could not extract the selected audio track.",
        timeout=1800,
    )


def energy(path: Path, cancel: Event) -> list[float]:
    result = []
    with wave.open(str(path), "rb") as audio:
        while data := audio.readframes(16000):
            check(cancel)
            values = np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768
            result.append(float(np.sqrt(np.mean(values**2))))
    return result


def stamp(ms: int) -> str:
    seconds, milli = divmod(ms, 1000)
    minutes, sec = divmod(seconds, 60)
    hour, minute = divmod(minutes, 60)
    return f"{hour:02d}:{minute:02d}:{sec:02d},{milli:03d}"


def social_groups(words: list[str]) -> list[str]:
    groups = []
    line = ""
    for word in words:
        word = word.upper()
        if line and (len(line) + len(word) >= 26 or len(line.split()) >= 5):
            groups.append(line)
            line = ""
        line = f"{line} {word}".strip()
        if word.endswith(("!", "?", ".")):
            groups.append(line)
            line = ""
    if line:
        groups.append(line)
    return groups


def subtitles(segments: list[Segment], candidate: Candidate, social: bool = False) -> str:
    cues = []
    prev_end = 0
    for item in segments:
        start = max(prev_end, round((item.start - candidate.start) * 1000), 0)
        end = round((min(item.end, candidate.end) - candidate.start) * 1000)
        line = re.sub(r"[<>\\{}\x00-\x1f]", " ", item.text)
        words = line.split()
        # Screen-friendly groups that divide the original segment's timing.
        groups = (
            social_groups(words)
            if social
            else [" ".join(words[i : i + 7]) for i in range(0, len(words), 7)]
        )
        if end - start < 120 or not groups:
            continue
        if (end - start) / len(groups) < 240:
            groups = [line.strip().upper() if social else line.strip()]
        for index, group in enumerate(groups):
            a = start + (end - start) * index // len(groups)
            b = start + (end - start) * (index + 1) // len(groups)
            cues.append(f"{len(cues) + 1}\n{stamp(a)} --> {stamp(b)}\n{group}\n")
        prev_end = end
    return "\n".join(cues)


def overlay_ass(overlay: Overlay) -> str:
    """Only fixed styles and sanitized text enter the local libass file."""
    lines = [
        "[Script Info]",
        "ScriptType: v4.00+",
        "PlayResX: 1080",
        "PlayResY: 1920",
        "WrapStyle: 2",
        "ScaledBorderAndShadow: yes",
        "[V4+ Styles]",
        "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,"
        "Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,"
        "Alignment,MarginL,MarginR,MarginV,Encoding",
    ]
    events = []
    for name, text, align, margin in (("Top", overlay.top, 8, 334), ("Bottom", overlay.bottom, 2, 390)):
        clean = " ".join(re.sub(r"[\\{}]", " ", text).split())
        if not clean:
            continue
        parts = textwrap.wrap(clean, width=22)
        size = 78 if len(parts) <= 2 else 60
        margin -= (len(parts) - 1) * size // 2
        lines.append(
            f"Style: {name},Segoe UI Semibold,{size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,"
            f"0,0,0,0,100,100,0,0,1,2,0,{align},70,70,{margin},1"
        )
        # libass uses monochrome glyphs. Only the renderer supplies style overrides.
        display = re.sub(
            r"[\U0001F600-\U0001F64F\U0001F910-\U0001F92F]",
            lambda m: r"{\1c&H34D5FF&}" + m.group() + r"{\1c&HFFFFFF&}",
            r"\N".join(parts),
        )
        events.append(f"Dialogue: 0,0:00:00.00,0:03:01.00,{name},,0,0,0,," + display)
    if not events:
        return ""
    return "\n".join(
        [
            *lines,
            "[Events]",
            "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
            *events,
            "",
        ]
    )


def render(
    source: Path,
    directory: Path,
    candidate: Candidate,
    track: int | None,
    fps: int,
    captions: str,
    mode: str,
    style: CaptionStyle,
    encoder: str,
    cancel: Event,
    overlay: Overlay | None = None,
) -> Media:
    _, opts = inputs(source)
    # Work with fixed local basenames. Neither a profile nor a transcript can supply filter syntax.
    filters = (
        "scale=w=1080:h=1920:force_original_aspect_ratio=decrease:"
        "force_divisible_by=2:reset_sar=1,pad=1080:1920:(ow-iw)/2:(oh-ih)/2"
    )
    if captions:
        (directory / "clip.srt").write_text(captions, encoding="utf-8")
    if captions and mode == "social":
        filters += (
            ",subtitles=clip.srt:force_style='Fontname=Impact,Fontsize=15,Alignment=10,"
            "PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,Outline=1.6,"
            "Shadow=0,MarginL=18,MarginR=18'"
        )
    elif captions and mode == "burn":
        color = "&H0000FFFF" if style.color == "yellow" else "&H00FFFFFF"
        filters += (
            f",subtitles=clip.srt:force_style='Fontname=Arial,Fontsize={style.size * 288 / 1920:.1f},"
            f"Bold=1,PrimaryColour={color},OutlineColour=&H00000000,Outline=1.3,MarginV=30,MarginL=14,MarginR=14'"
        )
    if overlay and (ass := overlay_ass(overlay)):
        (directory / "overlay.ass").write_text(ass, encoding="utf-8")
        filters += ",ass=overlay.ass"
    audio = ["-map", f"0:{track}", "-c:a", "aac", "-b:a", "160k"] if track is not None else ["-an"]
    encoding = (
        ["-preset", "p4", "-cq", "23"]
        if encoder == "h264_nvenc"
        else ["-preset", "veryfast", "-crf", "21", "-threads:v", "4"]
    )
    duration = candidate.end - candidate.start
    run(
        [
            *ffmpeg(),
            *opts,
            "-ss",
            str(candidate.start),
            "-i",
            str(source),
            "-t",
            str(duration),
            "-map",
            "0:V:0",
            *audio,
            "-sn",
            "-dn",
            "-map_metadata",
            "-1",
            "-metadata",
            "title=" + candidate.title,
            "-metadata",
            "description=" + candidate.description,
            "-map_chapters",
            "-1",
            "-vf",
            filters,
            "-r",
            str(fps),
            "-c:v",
            encoder,
            *encoding,
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "clip.mp4",
        ],
        cancel,
        "Could not render this clip.",
        timeout=900,
        cwd=directory,
    )
    result = probe(directory / "clip.mp4", cancel)
    if (result.width, result.height, result.codec) != (1080, 1920, "h264") or (
        abs(result.duration - duration) > 0.25
        or abs(result.fps - fps) > 0.05
        or (track is not None and (not result.audio or result.audio[0].codec != "aac"))
    ):
        raise Problem("The exported clip did not pass verification.")
    return result
