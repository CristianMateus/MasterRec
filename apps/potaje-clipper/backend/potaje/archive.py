from collections.abc import Iterator
from pathlib import Path
from zipfile import ZipFile, ZipInfo


class ZipBuffer:
    """An unseekable ZIP writer with a buffer drained after each write."""

    def __init__(self) -> None:
        self.pending = bytearray()

    def write(self, data: bytes) -> int:
        self.pending.extend(data)
        return len(data)

    def flush(self) -> None:
        pass

    def drain(self) -> bytes:
        chunk = bytes(self.pending)
        self.pending.clear()
        return chunk


def mp4_archive(files: list[Path]) -> Iterator[bytes]:
    buffer = ZipBuffer()
    with ZipFile(buffer, "w") as archive:
        for index, path in enumerate(files, start=1):
            member = ZipInfo(path.name if " #" in path.stem else f"clip-{index:02d}.mp4")
            member.file_size = path.stat().st_size
            with path.open("rb") as source, archive.open(member, "w") as target:
                while block := source.read(1024 * 1024):
                    target.write(block)
                    yield buffer.drain()
            yield buffer.drain()
    yield buffer.drain()
