#!/usr/bin/env python3
"""Native messaging host for Yoink.

Bridges the browser extension to a locally installed ``yt-dlp`` so the
"Download video" toolbar button can save a video at the highest quality
yt-dlp can produce (best video + best audio, merged to mp4). The extension
can't run a local program, so it talks to this host over stdio.

Protocol (Chrome native messaging: uint32 length prefix + UTF-8 JSON):
  {"type":"ping"}                        -> one status reply
  {"type":"download","videoId","saveAs"} -> a stream of progress messages
                                            followed by done / error / canceled

When ``saveAs`` is set, the host opens a native folder chooser
(kdialog/zenity/osascript/PowerShell) so the user picks where to save;
otherwise it saves to ~/Downloads. Because a native host's stderr is
invisible to the browser, every run is also appended to a size-capped log.
"""

import glob
import json
import os
import re
import struct
import subprocess
import sys
import time

HOST_VERSION = "1.1.0"
VIDEO_ID_RE = re.compile(r"[A-Za-z0-9_-]{11}")
PROGRESS_RE = re.compile(r"\[download\]\s+([\d.]+)%")
SPEED_RE = re.compile(r"\bat\s+([\d.]+\s*[KMGT]?i?B/s)")
ETA_RE = re.compile(r"\bETA\s+([\d:]+)")
SIZE_RE = re.compile(r"\bof\s+~?\s*([\d.]+\s*[KMGT]?i?B)\b")
VERSION_TIMEOUT_SECONDS = 10
DIALOG_TIMEOUT_SECONDS = 300
LOG_MAX_BYTES = 256 * 1024

EXTRA_PATH_DIRS = [
    os.path.expanduser("~/.local/bin"),
    os.path.expanduser("~/bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/opt/local/bin",
    "/usr/bin",
    "/bin",
    os.path.expanduser("~/.cargo/bin"),
]

STRIP_ENV_VARS = (
    "LD_LIBRARY_PATH",
    "LD_PRELOAD",
    "LD_AUDIT",
    "PYTHONPATH",
    "PYTHONHOME",
    "GTK_PATH",
    "GIO_MODULE_DIR",
    "GST_PLUGIN_PATH",
    "GST_PLUGIN_PATH_1_0",
    "GST_PLUGIN_SYSTEM_PATH",
    "GST_PLUGIN_SYSTEM_PATH_1_0",
)

QUALITY_FORMATS = {
    "best": "bv*+ba/b",
    "2160": "bv*[height<=2160]+ba/b[height<=2160]",
    "1440": "bv*[height<=1440]+ba/b[height<=1440]",
    "1080": "bv*[height<=1080]+ba/b[height<=1080]",
    "720": "bv*[height<=720]+ba/b[height<=720]",
    "480": "bv*[height<=480]+ba/b[height<=480]",
    "audio": "ba[ext=m4a]/ba/b",
}


def log_path():
    """Return the diagnostic log location, honouring XDG on Linux."""
    base = os.environ.get("XDG_STATE_HOME") or os.path.expanduser("~/.local/state")
    directory = os.path.join(base, "yoink-native-host")
    os.makedirs(directory, exist_ok=True)
    return os.path.join(directory, "host.log")


def log(message):
    """Append a timestamped line, truncating the file if it grows too large."""
    try:
        path = log_path()
        if os.path.exists(path) and os.path.getsize(path) > LOG_MAX_BYTES:
            os.remove(path)
        with open(path, "a", encoding="utf-8") as handle:
            handle.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}\n")
    except OSError:
        pass


def read_message():
    """Read one framed message from stdin, or ``None`` at end of stream."""
    raw_length = sys.stdin.buffer.read(4)
    if len(raw_length) < 4:
        return None
    length = struct.unpack("@I", raw_length)[0]
    if length == 0:
        return {}
    payload = sys.stdin.buffer.read(length)
    return json.loads(payload.decode("utf-8"))


def send_message(message):
    """Write one framed message to stdout and flush immediately."""
    encoded = json.dumps(message).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("@I", len(encoded)))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


def augmented_env():
    """Return a clean environment for spawning yt-dlp/ffmpeg.

    Two problems are handled. GUI-launched browsers hand the host a minimal
    PATH that omits Homebrew and ``~/.local/bin`` (yt-dlp "isn't found"), so
    common install dirs are appended with user-local ones first. And browsers
    — especially Snap/Flatpak builds — leak ``LD_LIBRARY_PATH``, ``PYTHONPATH``
    and GTK/GST module paths into the host, which makes ffmpeg load the
    browser's bundled libraries and crash; yt-dlp then quietly falls back to a
    360p progressive stream. Stripping those keeps subprocesses on the system
    toolchain. DISPLAY/DBUS/XDG vars are kept so the folder chooser still works.
    """
    env = {k: v for k, v in os.environ.items() if k not in STRIP_ENV_VARS}
    existing = env.get("PATH", "").split(os.pathsep)
    merged = list(dict.fromkeys([*existing, *EXTRA_PATH_DIRS]))
    env["PATH"] = os.pathsep.join(p for p in merged if p)
    return env


def find_ytdlp(env):
    """Locate a runnable yt-dlp and return ``(path, version)`` or ``(None, None)``."""
    from shutil import which

    path = which("yt-dlp", path=env["PATH"]) or which("yt-dlp.exe", path=env["PATH"])
    if not path:
        return None, None
    try:
        result = subprocess.run(
            [path, "--version"],
            capture_output=True,
            text=True,
            timeout=VERSION_TIMEOUT_SECONDS,
            env=env,
        )
        version = result.stdout.strip() or None
    except (subprocess.SubprocessError, OSError):
        version = None
    return path, version


def find_ffmpeg(env):
    """Return the ffmpeg path (needed to merge >720p streams), or None."""
    from shutil import which

    return which("ffmpeg", path=env["PATH"]) or which("ffmpeg.exe", path=env["PATH"])


def probe_height(path, env):
    """Return the video height of a downloaded file via ffprobe, or None."""
    from shutil import which

    ffprobe = which("ffprobe", path=env["PATH"]) or which("ffprobe.exe", path=env["PATH"])
    if not ffprobe:
        return None
    try:
        result = subprocess.run(
            [ffprobe, "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=height", "-of", "csv=p=0", path],
            capture_output=True, text=True, timeout=20, env=env,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    value = result.stdout.strip().splitlines()
    return int(value[0]) if value and value[0].isdigit() else None


def handle_ping():
    """Report host version, whether yt-dlp is available, and if ffmpeg is present."""
    env = augmented_env()
    path, version = find_ytdlp(env)
    return {
        "ok": True,
        "type": "ping",
        "hostVersion": HOST_VERSION,
        "ytdlp": version,
        "ytdlpPath": path,
        "ffmpeg": bool(find_ffmpeg(env)),
    }


def default_download_dir():
    """Return the fallback destination folder, creating it on demand."""
    root = os.path.join(os.path.expanduser("~"), "Downloads")
    try:
        os.makedirs(root, exist_ok=True)
    except OSError:
        return os.path.expanduser("~")
    return root


def _run_dialog(command):
    """Run a folder-chooser command; return the chosen path, or None if cancelled."""
    try:
        result = subprocess.run(
            command, capture_output=True, text=True, timeout=DIALOG_TIMEOUT_SECONDS
        )
    except (OSError, subprocess.SubprocessError):
        return None
    if result.returncode != 0:
        return None
    return result.stdout.strip() or None


def choose_directory(default_dir):
    """Open a native folder chooser. Returns a path, None if cancelled, or the
    default when no chooser is installed."""
    from shutil import which

    if sys.platform == "darwin":
        script = (
            'POSIX path of (choose folder with prompt "Save the YouTube video to…" '
            f'default location (POSIX file "{default_dir}"))'
        )
        return _run_dialog(["osascript", "-e", script])
    if sys.platform == "win32":
        ps = (
            "Add-Type -AssemblyName System.Windows.Forms;"
            "$d=New-Object System.Windows.Forms.FolderBrowserDialog;"
            f"$d.SelectedPath='{default_dir}';"
            "if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK)"
            "{[Console]::Out.Write($d.SelectedPath)}else{exit 1}"
        )
        return _run_dialog(["powershell", "-NoProfile", "-STA", "-Command", ps])
    if which("kdialog"):
        return _run_dialog(["kdialog", "--getexistingdirectory", default_dir])
    if which("zenity"):
        return _run_dialog(
            [
                "zenity",
                "--file-selection",
                "--directory",
                "--title",
                "Save the YouTube video to…",
                "--filename",
                default_dir + os.sep,
            ]
        )
    return default_dir


def newest_output(directory, video_id):
    """Return the finished file yt-dlp wrote for ``video_id`` (ignores .fNNN parts)."""
    token = f"[{video_id}]"
    finished = []
    try:
        names = os.listdir(directory)
    except OSError:
        return None
    for name in names:
        stem = name.rpartition(".")[0] or name
        if stem.endswith(token):
            finished.append(os.path.join(directory, name))
    return max(finished, key=os.path.getmtime) if finished else None


def last_error_line(lines):
    """Pick the most informative trailing line for an error message."""
    for line in reversed(lines):
        if "ERROR" in line or "error" in line.lower():
            return line.strip()
    return lines[-1].strip() if lines else None


def stream_progress(proc, send):
    """Forward yt-dlp progress to the extension; stop early if it disconnects.

    Returns the tail of output lines for diagnostics, or None if the pipe to
    the browser broke (user cancelled) and the process was terminated.
    """
    tail = []
    last_percent = -1
    merging = False
    for line in proc.stdout:
        line = line.rstrip("\r\n")
        if not line:
            continue
        tail.append(line)
        if len(tail) > 16:
            tail.pop(0)

        message = None
        if "[Merger]" in line or "Merging formats" in line or line.startswith("[ffmpeg]"):
            if not merging:
                merging = True
                message = {"type": "progress", "phase": "merging"}
        else:
            match = PROGRESS_RE.search(line)
            if match and int(float(match.group(1))) != last_percent:
                last_percent = int(float(match.group(1)))
                message = {"type": "progress", "phase": "downloading", "percent": float(match.group(1))}
                speed = SPEED_RE.search(line)
                eta = ETA_RE.search(line)
                total = SIZE_RE.search(line)
                if speed:
                    message["speed"] = speed.group(1).replace(" ", "")
                if eta:
                    message["eta"] = eta.group(1)
                if total:
                    message["total"] = total.group(1).replace(" ", "")

        if message is not None:
            try:
                send(message)
            except (BrokenPipeError, OSError):
                _terminate(proc)
                return None
    return tail


def _terminate(proc):
    """Best-effort stop of a running yt-dlp when the user cancels."""
    try:
        proc.terminate()
    except OSError:
        pass


def handle_download(message, send):
    """Download the best-quality video for a video id, streaming progress."""
    video_id = str(message.get("videoId", ""))
    if not VIDEO_ID_RE.fullmatch(video_id):
        send({"type": "error", "code": "bad_request", "error": "Invalid video id"})
        return

    env = augmented_env()
    ytdlp_path, version = find_ytdlp(env)
    if not ytdlp_path:
        send({"type": "error", "code": "ytdlp_missing", "error": "yt-dlp was not found on PATH"})
        return

    default_dir = default_download_dir()
    dest = choose_directory(default_dir) if message.get("saveAs") else default_dir
    if not dest:
        send({"type": "canceled"})
        return
    if not os.path.isdir(dest):
        send({"type": "error", "code": "download_failed", "error": "Destination folder is missing"})
        return

    send({"type": "started", "dir": dest})
    quality = str(message.get("quality") or "best")
    audio_only = quality == "audio"
    outtmpl = os.path.join(dest, "%(title).150B [%(id)s].%(ext)s")
    command = [
        ytdlp_path,
        "--no-playlist",
        "--newline",
        "--no-color",
        "-f",
        QUALITY_FORMATS.get(quality, QUALITY_FORMATS["best"]),
    ]
    if not audio_only:
        command += ["--merge-output-format", "mp4"]
    ffmpeg_path = find_ffmpeg(env)
    if ffmpeg_path:
        command += ["--ffmpeg-location", ffmpeg_path]
    command += ["-o", outtmpl, f"https://www.youtube.com/watch?v={video_id}"]
    log(f"download {video_id} q={quality} ytdlp={ytdlp_path} ffmpeg={ffmpeg_path}")

    try:
        proc = subprocess.Popen(
            command,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            env=env,
        )
    except OSError as error:
        send({"type": "error", "code": "download_failed", "error": str(error)})
        return

    tail = stream_progress(proc, send)
    if tail is None:
        log(f"download {video_id} cancelled by client")
        return
    proc.stdout.close()
    code = proc.wait()

    saved = newest_output(dest, video_id)
    if code != 0 or not saved:
        send(
            {
                "type": "error",
                "code": "download_failed",
                "error": last_error_line(tail) or f"yt-dlp exited {code}",
            }
        )
        return
    height = None if audio_only else probe_height(saved, env)
    log(f"done {video_id} -> {os.path.basename(saved)} height={height}")
    send(
        {
            "type": "done",
            "ok": True,
            "path": saved,
            "filename": os.path.basename(saved),
            "dir": dest,
            "height": height,
            "audio": audio_only,
            "ytdlp": version,
        }
    )


def handle_reveal(message):
    """Open the system file manager at a just-downloaded file."""
    from shutil import which

    path = str(message.get("path", ""))
    if not path or not os.path.exists(path):
        return {"ok": False, "error": "File not found"}
    try:
        if sys.platform == "darwin":
            subprocess.Popen(["open", "-R", path])
        elif sys.platform == "win32":
            subprocess.Popen(["explorer", "/select,", os.path.normpath(path)])
        else:
            directory = path if os.path.isdir(path) else os.path.dirname(path)
            opener = which("xdg-open") or which("gio")
            if not opener:
                return {"ok": False, "error": "No file manager opener found"}
            command = [opener, "open", directory] if opener.endswith("gio") else [opener, directory]
            subprocess.Popen(command)
    except OSError as error:
        return {"ok": False, "error": str(error)}
    return {"ok": True}


def main():
    """Serve native-messaging requests until stdin closes."""
    if sys.platform == "win32":
        import msvcrt

        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)

    log(f"host {HOST_VERSION} started")
    while True:
        try:
            message = read_message()
        except (struct.error, json.JSONDecodeError, ValueError) as error:
            log(f"read error: {error}")
            return
        if message is None:
            return

        kind = message.get("type") if isinstance(message, dict) else None
        try:
            if kind == "ping":
                send_message(handle_ping())
            elif kind == "download":
                handle_download(message, send_message)
            elif kind == "reveal":
                send_message(handle_reveal(message))
            else:
                send_message({"ok": False, "code": "bad_request", "error": f"Unknown type: {kind!r}"})
        except (BrokenPipeError, OSError) as error:
            log(f"io error: {error}")
            return
        except Exception as error:  # noqa: BLE001
            log(f"dispatch error: {error}")
            try:
                send_message({"type": "error", "code": "host_error", "error": str(error)})
            except OSError:
                return


if __name__ == "__main__":
    main()
