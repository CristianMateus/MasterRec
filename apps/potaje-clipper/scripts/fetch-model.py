"""Explicit setup step for pinned multilingual Whisper models."""

import argparse
from pathlib import Path

from huggingface_hub import snapshot_download

REVISIONS = {
    "base": "ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66",
    "small": "536b0662742c02347bc0e980a01041f333bce120",
}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", nargs="?", choices=REVISIONS, default="base")
    model = parser.parse_args().model
    workspace = Path(__file__).resolve().parents[1] / "workspace"
    snapshot_download(
        f"Systran/faster-whisper-{model}",
        revision=REVISIONS[model],
        local_dir=workspace / "models" / f"whisper-{model}",
        allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"],
    )
