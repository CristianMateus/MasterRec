import os
import shutil
import stat
import subprocess
import tempfile
import time
from pathlib import Path
from threading import Event


class Problem(Exception):
    """Public processing error with no sensitive filenames."""


class Cancelled(Problem):
    pass


def check(cancel: Event) -> None:
    if cancel.is_set():
        raise Cancelled("Processing cancelled.")


def plain(path: Path) -> Path:
    """Validate both the leaf and ancestors before accessing local data."""
    if not path.is_absolute() or str(path).startswith(("\\\\", "//")):
        raise Problem("Use a file on a local drive.")
    if any(part in {"..", "."} for part in path.parts) or any(":" in part for part in path.parts[1:]):
        raise Problem("Invalid local path.")
    for part in (*reversed(path.parents), path):
        info = part.lstat()
        attributes = getattr(info, "st_file_attributes", 0)
        if part.is_symlink() or attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT:
            raise Problem("Linked files and directories are unsupported.")
    return path


def ensure_space(path: Path, wanted: int) -> None:
    if shutil.disk_usage(path).free < wanted + 256 * 1024**2:
        raise Problem("Free more disk space and try again.")


def atomic(path: Path, data: str) -> None:
    with tempfile.NamedTemporaryFile(
        dir=path.parent, mode="w", encoding="utf-8", delete=False
    ) as handle:
        temp = Path(handle.name)
        try:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
            handle.close()
            temp.replace(path)
        finally:
            temp.unlink(missing_ok=True)


def executable(name: str) -> str:
    configured = os.environ.get(f"POTAJE_{name.upper()}")
    located = configured or shutil.which(
        name,
        path=os.defpath
        if not os.environ.get("PATH")
        else os.pathsep.join(p for p in os.environ["PATH"].split(os.pathsep) if Path(p).is_absolute()),
    )
    if not located:
        raise Problem(f"Install {name} and make it available on PATH.")
    try:
        path = plain(Path(located))
        if path.is_file() and (os.name != "nt" or path.suffix.lower() == ".exe"):
            return str(path)
    except OSError:
        pass
    raise Problem(f"Could not validate the {name} executable.")


def run(
    args: list[str],
    cancel: Event,
    error: str,
    *,
    timeout: float,
    cwd: Path | None = None,
    limit: int = 2_000_000,
) -> bytes:
    check(cancel)
    try:
        with (
            tempfile.TemporaryFile(dir=cwd) as out,
            subprocess.Popen(
                args,
                stdin=subprocess.DEVNULL,
                stdout=out,
                stderr=subprocess.DEVNULL,
                cwd=cwd,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            ) as child,
        ):
            deadline = time.monotonic() + timeout
            try:
                while child.poll() is None:
                    check(cancel)
                    if time.monotonic() >= deadline:
                        raise Problem(error)
                    if out.tell() > limit:
                        raise Problem(error)
                    cancel.wait(0.12)
                check(cancel)
                if child.returncode or out.tell() > limit:
                    raise Problem(error)
                out.seek(0)
                return out.read(limit)
            finally:
                if child.poll() is None:
                    child.kill()
                    child.wait()
    except OSError:
        raise Problem(error) from None


def open_edge(url: str, watcher: Path) -> None:
    """Launch the interactive workbench and MasterRec's optional icon watcher."""
    roots = ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")
    paths = [
        Path(os.environ[key]) / "Microsoft/Edge/Application/msedge.exe"
        for key in roots
        if os.environ.get(key)
    ]
    edge = next((p for p in paths if p.is_absolute() and p.is_file()), None)
    if edge is None or not os.environ.get("LOCALAPPDATA"):
        raise Problem("No se encontró Microsoft Edge.")
    profile = Path(os.environ["LOCALAPPDATA"]) / "PotajeClipper/Browser"
    subprocess.Popen(
        [
            str(edge),
            "--app=" + url,
            "--user-data-dir=" + str(profile),
            "--no-first-run",
            "--disable-background-mode",
        ],
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    shell = (
        Path(os.environ.get("SystemRoot", r"C:\Windows"))
        / "System32/WindowsPowerShell/v1.0/powershell.exe"
    )
    if watcher.is_file() and shell.is_file():
        subprocess.Popen(
            [
                str(shell),
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(watcher),
            ],
            creationflags=subprocess.CREATE_NO_WINDOW,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
