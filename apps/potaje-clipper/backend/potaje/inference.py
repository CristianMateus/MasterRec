"""Small offline Whisper subprocess. Parent owns cancellation and output validation."""

import os
import sys
import wave

os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"


def main() -> None:
    import numpy as np
    from faster_whisper import WhisperModel

    from .models import Segment

    sys.stdout.reconfigure(encoding="utf-8")
    model_path, audio_path, language, size, hotwords = sys.argv[1:]
    model = WhisperModel(
        model_path, device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True
    )
    with wave.open(audio_path, "rb") as source:
        offset = 0.0
        first = True
        print("[", end="")
        while data := source.readframes(16000 * 90):
            audio = np.frombuffer(data, dtype="<i2").astype(np.float32) / 32768
            length = len(audio) / 16000
            segments, _ = model.transcribe(
                audio,
                language=None if language == "auto" else language,
                vad_filter=True,
                beam_size=5 if size == "small" else 3,
                hotwords=hotwords or None,
                condition_on_previous_text=False,
            )
            for item in segments:
                text = item.text.strip()[:2000]
                end = min(item.end, length)
                if text and 0 <= item.start < end:
                    segment = Segment(start=offset + item.start, end=offset + end, text=text)
                    print(("" if first else ",") + segment.model_dump_json(), end="")
                    first = False
            offset += length
        print("]")


if __name__ == "__main__":
    main()
