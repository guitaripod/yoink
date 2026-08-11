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
otherwise it saves to ~/Downloads. A ``clipDir`` in the download request
overrides both and drops every clip in one folder.

With ``xReady`` set, the finished file is post-processed into something
x.com actually ingests (H.264 / yuv420p / AAC / faststart, <=4K, <=60fps) —
the same step a ``clip-to-twitter`` script performs after a yt-dlp run. An
installed ``clip-to-twitter`` on PATH is used as-is; otherwise an equivalent
built-in ffmpeg pass runs, stream-copying whatever is already compliant.

Because a native host's stderr is invisible to the browser, every run is
also appended to a size-capped log.
"""

import glob
import json
import os
import re
import struct
import subprocess
import sys
import time

HOST_VERSION = "1.2.0"
VIDEO_ID_RE = re.compile(r"[A-Za-z0-9_-]{11}")
PROGRESS_RE = re.compile(r"\[download\]\s+([\d.]+)%")
SPEED_RE = re.compile(r"\bat\s+([\d.]+\s*[KMGT]?i?B/s)")
ETA_RE = re.compile(r"\bETA\s+([\d:]+)")
SIZE_RE = re.compile(r"\bof\s+~?\s*([\d.]+\s*[KMGT]?i?B)\b")
VERSION_TIMEOUT_SECONDS = 10
DIALOG_TIMEOUT_SECONDS = 300
PROBE_TIMEOUT_SECONDS = 30
LOG_MAX_BYTES = 256 * 1024

CLIP_TOOL = "clip-to-twitter"
X_MAX_DIMENSION = 3840
X_MAX_FPS = 60
X_PROGRESS_RE = re.compile(r"^out_time_us=(\d+)")
X_TIME_RE = re.compile(r"\btime=(\d+):(\d\d):(\d\d(?:\.\d+)?)")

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


def x_ready_format(height=None):
    """Return a yt-dlp selector that prefers streams x.com already accepts.

    Asking for avc1 video and mp4a audio up front usually makes the X-ready
    pass a stream copy instead of a full re-encode; the later fallbacks keep
    a download possible when a video has no H.264 rendition at that size.
    """
    cap = f"[height<={height}]" if height else ""
    return (
        f"bv*[vcodec^=avc1]{cap}+ba[acodec^=mp4a]/"
        f"bv*[ext=mp4]{cap}+ba[ext=m4a]/"
        f"b[ext=mp4]{cap}/"
        f"b{cap}"
    )


X_QUALITY_FORMATS = {
    "best": x_ready_format(),
    **{height: x_ready_format(height) for height in ("2160", "1440", "1080", "720", "480")},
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


def find_ffprobe(env):
    """Return the ffprobe path (used to inspect finished downloads), or None."""
    from shutil import which

    return which("ffprobe", path=env["PATH"]) or which("ffprobe.exe", path=env["PATH"])


def probe_media(path, env):
    """Return ``{"video":…, "audio":…, "format":…}`` for a file via ffprobe.

    One JSON probe answers every question the X-ready check asks — codec,
    pixel format, colour range, size, frame rate, audio layout, container and
    duration — so a conversion decision costs a single subprocess.
    """
    ffprobe = find_ffprobe(env)
    if not ffprobe:
        return None
    try:
        result = subprocess.run(
            [ffprobe, "-v", "error", "-show_format", "-show_streams", "-of", "json", path],
            capture_output=True, text=True, timeout=PROBE_TIMEOUT_SECONDS, env=env,
        )
    except (OSError, subprocess.SubprocessError):
        return None
    try:
        parsed = json.loads(result.stdout or "{}")
    except json.JSONDecodeError:
        return None
    streams = parsed.get("streams") or []
    picked = {"video": None, "audio": None, "format": parsed.get("format") or {}}
    for stream in streams:
        kind = stream.get("codec_type")
        if kind in picked and picked[kind] is None:
            picked[kind] = stream
    return picked


def probe_height(path, env):
    """Return the video height of a downloaded file, or None."""
    media = probe_media(path, env)
    video = media and media.get("video")
    height = video.get("height") if video else None
    return int(height) if isinstance(height, int) else None


class ClipError(Exception):
    """A failure while making a finished download X-ready."""


def find_clip_tool(env):
    """Return an installed ``clip-to-twitter`` to defer to, or None."""
    from shutil import which

    return which(CLIP_TOOL, path=env["PATH"]) or which(f"{CLIP_TOOL}.exe", path=env["PATH"])


def source_fps(video):
    """Return the integer average frame rate of a video stream, 0 when unknown.

    ``avg_frame_rate`` is the only trustworthy rate on a variable-frame-rate
    capture: such files advertise ``r_frame_rate=1000000/1``, which would make
    any naive ``-r`` derivation explode the output.
    """
    rate = str((video or {}).get("avg_frame_rate") or "")
    if "/" not in rate:
        return 0
    numerator, _, denominator = rate.partition("/")
    try:
        numerator, denominator = int(numerator), int(denominator)
    except ValueError:
        return 0
    return numerator // denominator if denominator else 0


def target_fps(video):
    """Return the frame rate to encode at, clamped to what x.com accepts."""
    fps = source_fps(video)
    return X_MAX_FPS if fps <= 0 or fps > X_MAX_FPS else fps


def timeline_starts_clean(path, env):
    """True when the first video packets are neither discarded nor gapped.

    A file can probe as compliant yet open with a discard-flagged frame and an
    edit list jumping seconds ahead to the first real keyframe. Stream-copying
    that hands x.com a timeline it silently refuses to process, so anything
    starting dirty is sent down the re-encode path instead.
    """
    ffprobe = find_ffprobe(env)
    if not ffprobe:
        return False
    try:
        result = subprocess.run(
            [ffprobe, "-v", "error", "-select_streams", "v:0", "-show_entries",
             "packet=pts_time,flags", "-of", "csv=p=0", "-read_intervals", "%+#2", path],
            capture_output=True, text=True, timeout=PROBE_TIMEOUT_SECONDS, env=env,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    rows = [line.split(",") for line in result.stdout.splitlines() if line.strip()]
    if not rows or len(rows[0]) < 2:
        return False
    try:
        first = float(rows[0][0])
    except ValueError:
        return False
    if "D" in rows[0][1]:
        return False
    if len(rows) > 1:
        try:
            if float(rows[1][0]) - first > 0.2:
                return False
        except ValueError:
            return False
    return True


def is_mp4_container(media):
    """True when the source sits in an mp4-family container."""
    return "mp4" in str((media.get("format") or {}).get("format_name") or "")


def video_is_compliant(media, path, env):
    """True when the video track can be stream-copied straight to x.com.

    x.com ingests H.264 in yuv420p and nothing else — it accepts an AV1 upload
    and then fails to process it. Everything inside 4K/60 is preserved at its
    source resolution.
    """
    video = media.get("video")
    if not video:
        return False
    if video.get("codec_name") != "h264" or video.get("pix_fmt") != "yuv420p":
        return False
    if str(video.get("color_range") or "unknown") not in ("tv", "unknown"):
        return False
    width, height = video.get("width"), video.get("height")
    if not isinstance(width, int) or not isinstance(height, int):
        return False
    if width > X_MAX_DIMENSION or height > X_MAX_DIMENSION:
        return False
    if width % 2 or height % 2:
        return False
    if source_fps(video) > X_MAX_FPS:
        return False
    return timeline_starts_clean(path, env)


def audio_is_compliant(audio):
    """True when the audio track is AAC in mono or stereo."""
    if audio.get("codec_name") != "aac":
        return False
    channels = audio.get("channels")
    return isinstance(channels, int) and channels <= 2


def probe_duration(media):
    """Return the source duration in seconds, or None when it isn't known."""
    try:
        duration = float((media.get("format") or {}).get("duration"))
    except (TypeError, ValueError):
        return None
    return duration if duration > 0 else None


def x_convert_command(ffmpeg, source, output, media, compliant):
    """Build the ffmpeg call that lands a file inside x.com's envelope."""
    command = [ffmpeg, "-y", "-hide_banner", "-loglevel", "warning", "-nostats",
               "-progress", "pipe:1"]

    if compliant:
        command += ["-i", source, "-c:v", "copy"]
    else:
        if is_mp4_container(media):
            command += ["-ignore_editlist", "1"]
        command += [
            "-i", source,
            "-vf",
            (f"scale=w='min(iw,{X_MAX_DIMENSION})':h='min(ih,{X_MAX_DIMENSION})'"
             ":force_original_aspect_ratio=decrease:force_divisible_by=2"
             ":flags=lanczos:in_range=auto:out_range=tv"),
            "-fps_mode", "cfr", "-r", str(target_fps(media.get("video"))),
            "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "20",
            "-maxrate", "40M", "-bufsize", "80M", "-pix_fmt", "yuv420p",
            "-color_range", "tv", "-colorspace", "bt709",
            "-color_primaries", "bt709", "-color_trc", "bt709",
        ]

    audio = media.get("audio")
    if not audio:
        command += ["-an"]
    elif audio_is_compliant(audio):
        command += ["-c:a", "copy"]
    else:
        command += ["-c:a", "aac", "-profile:a", "aac_low", "-ar", "48000", "-ac", "2",
                    "-b:a", "160k"]

    return command + ["-movflags", "+faststart", output]


def x_step_percent(line, duration):
    """Read a conversion percentage from one ffmpeg output line, or None.

    Handles both shapes this host sees: the ``out_time_us=`` stream from its
    own ``-progress pipe:1``, and the ``time=`` stats an installed
    clip-to-twitter's ffmpeg prints.
    """
    if not duration:
        return None
    match = X_PROGRESS_RE.match(line)
    if match:
        return min(100.0, int(match.group(1)) / 1_000_000 / duration * 100)
    match = X_TIME_RE.search(line)
    if not match:
        return None
    hours, minutes, seconds = match.groups()
    elapsed = int(hours) * 3600 + int(minutes) * 60 + float(seconds)
    return min(100.0, elapsed / duration * 100)


def run_x_step(command, duration, env, send):
    """Run one conversion command, streaming its progress to the extension.

    Returns ``(exit code, tail of output lines)``, or None when the pipe to
    the browser broke — the user cancelled — and the process was terminated.
    """
    try:
        proc = subprocess.Popen(
            command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
            text=True, bufsize=1, env=env,
        )
    except OSError as error:
        raise ClipError(str(error)) from error

    tail = []
    last_percent = -1
    for line in proc.stdout:
        line = line.rstrip("\r\n")
        if not line:
            continue
        if not line.startswith(("out_time", "frame=", "fps=", "bitrate=", "total_size=",
                                "speed=", "progress=", "stream_", "dup_frames=",
                                "drop_frames=", "out_time_ms=")):
            tail.append(line)
            if len(tail) > 16:
                tail.pop(0)

        percent = x_step_percent(line, duration)
        if percent is None or int(percent) == last_percent:
            continue
        last_percent = int(percent)
        try:
            send({"type": "progress", "phase": "xready", "percent": percent})
        except (BrokenPipeError, OSError):
            _terminate(proc)
            _reap(proc)
            proc.stdout.close()
            return None

    proc.stdout.close()
    return proc.wait(), tail


def discard(path):
    """Delete an intermediate file, ignoring a missing one."""
    try:
        os.remove(path)
    except OSError:
        pass


def run_clip_tool(tool, source, dest_dir, env, send, duration):
    """Hand the download to an installed clip-to-twitter and follow its output.

    The script owns the whole policy — its clip folder comes from
    ``CLIP_TWITTER_DIR`` and it reports the file it wrote as a ``→ path``
    line, which is read back so the toast can point at the real result.
    """
    tool_env = dict(env)
    tool_env["CLIP_TWITTER_DIR"] = dest_dir
    stem = os.path.splitext(os.path.basename(source))[0]
    result = run_x_step([tool, source], duration, tool_env, send)
    if result is None:
        partial = os.path.join(dest_dir, f"{stem}.mp4")
        if os.path.realpath(partial) != os.path.realpath(source):
            discard(partial)
        discard(os.path.join(dest_dir, f".{stem}.twitter.mp4"))
        return None
    code, tail = result
    if code != 0:
        raise ClipError(last_error_line(tail) or f"{CLIP_TOOL} exited {code}")

    written = None
    for line in reversed(tail):
        if line.startswith("→"):
            written = line[1:].strip()
            break
    if not written or not os.path.exists(written):
        written = os.path.join(dest_dir, f"{stem}.mp4")
    if not os.path.exists(written):
        raise ClipError(f"{CLIP_TOOL} produced no file")
    if os.path.realpath(written) != os.path.realpath(source):
        discard(source)
    return {"path": written, "filename": os.path.basename(written), "tool": CLIP_TOOL}


def convert_for_x(source, dest_dir, env, send, media):
    """Re-wrap or re-encode the download into an X-ingestible mp4 in ``dest_dir``.

    An already-compliant file is stream-copied (fast, lossless) and only gains
    ``+faststart``; anything else is encoded with the same settings a
    clip-to-twitter run would use. When the conversion would land on its own
    input it writes a sibling and swaps, so a failed run leaves the download
    intact.
    """
    ffmpeg = find_ffmpeg(env)
    if not ffmpeg:
        raise ClipError("ffmpeg is required to make an X-ready clip")

    stem = os.path.splitext(os.path.basename(source))[0]
    target = os.path.join(dest_dir, f"{stem}.mp4")
    in_place = os.path.realpath(target) == os.path.realpath(source)
    output = os.path.join(dest_dir, f".{stem}.xready.mp4") if in_place else target

    compliant = video_is_compliant(media, source, env)
    command = x_convert_command(ffmpeg, source, output, media, compliant)
    result = run_x_step(command, probe_duration(media), env, send)
    if result is None:
        discard(output)
        return None
    code, tail = result
    if code != 0 or not os.path.exists(output):
        discard(output)
        raise ClipError(last_error_line(tail) or f"ffmpeg exited {code}")

    if in_place:
        os.replace(output, target)
    elif os.path.realpath(source) != os.path.realpath(target):
        discard(source)
    return {
        "path": target,
        "filename": os.path.basename(target),
        "tool": "built-in",
        "reencoded": not compliant,
    }


def make_x_ready(source, dest_dir, env, send):
    """Post-process a finished download so x.com will ingest it.

    Defers to an installed clip-to-twitter when there is one, so a system that
    already has a clip pipeline keeps using exactly that; otherwise runs the
    equivalent built-in pass. Returns the result description, or None if the
    extension disconnected mid-convert.
    """
    try:
        send({"type": "progress", "phase": "xready"})
    except (BrokenPipeError, OSError):
        return None

    media = probe_media(source, env)
    if not media or not media.get("video"):
        raise ClipError("Couldn't inspect the downloaded video (is ffprobe installed?)")
    duration = probe_duration(media)

    tool = find_clip_tool(env)
    if tool:
        return run_clip_tool(tool, source, dest_dir, env, send, duration)
    return convert_for_x(source, dest_dir, env, send, media)


def handle_ping():
    """Report host version, whether yt-dlp is available, and if ffmpeg is present."""
    env = augmented_env()
    path, version = find_ytdlp(env)
    tool = find_clip_tool(env)
    return {
        "ok": True,
        "type": "ping",
        "hostVersion": HOST_VERSION,
        "ytdlp": version,
        "ytdlpPath": path,
        "ffmpeg": bool(find_ffmpeg(env)),
        "ffprobe": bool(find_ffprobe(env)),
        "clipTool": CLIP_TOOL if tool else None,
    }


def default_download_dir():
    """Return the fallback destination folder, creating it on demand."""
    root = os.path.join(os.path.expanduser("~"), "Downloads")
    try:
        os.makedirs(root, exist_ok=True)
    except OSError:
        return os.path.expanduser("~")
    return root


def ensure_directory(path):
    """Expand and create a user-supplied folder, returning it or None."""
    resolved = os.path.abspath(os.path.expanduser(os.path.expandvars(path)))
    try:
        os.makedirs(resolved, exist_ok=True)
    except OSError:
        return None
    return resolved if os.path.isdir(resolved) else None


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


def _reap(proc):
    """Wait for a terminated process to actually exit, killing it if it lingers.

    A cancelled conversion deletes its half-written output, which only works
    once the encoder has let go of the file — on Windows an open handle makes
    the delete fail outright and strands a partial clip.
    """
    try:
        proc.wait(timeout=10)
    except subprocess.TimeoutExpired:
        try:
            proc.kill()
            proc.wait(timeout=5)
        except (OSError, subprocess.SubprocessError):
            pass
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

    quality = str(message.get("quality") or "best")
    audio_only = quality == "audio"
    x_ready = bool(message.get("xReady")) and not audio_only

    clip_dir = str(message.get("clipDir") or "").strip()
    default_dir = default_download_dir()
    if clip_dir:
        dest = ensure_directory(clip_dir)
        if not dest:
            send({"type": "error", "code": "clip_dir_failed",
                  "error": f"Couldn't use the clips folder: {clip_dir}"})
            return
    else:
        dest = choose_directory(default_dir) if message.get("saveAs") else default_dir
    if not dest:
        send({"type": "canceled"})
        return
    if not os.path.isdir(dest):
        send({"type": "error", "code": "download_failed", "error": "Destination folder is missing"})
        return

    send({"type": "started", "dir": dest, "xReady": x_ready})
    formats = X_QUALITY_FORMATS if x_ready else QUALITY_FORMATS
    outtmpl = os.path.join(dest, "%(title).150B [%(id)s].%(ext)s")
    command = [
        ytdlp_path,
        "--no-playlist",
        "--newline",
        "--no-color",
        "-f",
        formats.get(quality, formats["best"]),
    ]
    if not audio_only:
        command += ["--merge-output-format", "mp4"]
    ffmpeg_path = find_ffmpeg(env)
    if ffmpeg_path:
        command += ["--ffmpeg-location", ffmpeg_path]
    command += ["-o", outtmpl, f"https://www.youtube.com/watch?v={video_id}"]
    log(f"download {video_id} q={quality} x={x_ready} ytdlp={ytdlp_path} ffmpeg={ffmpeg_path}")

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
    clip = None
    clip_error = None
    if x_ready:
        try:
            clip = make_x_ready(saved, dest, env, send)
        except ClipError as error:
            clip_error = str(error)
            log(f"xready {video_id} failed: {clip_error}")
        if clip is None and clip_error is None:
            log(f"xready {video_id} cancelled by client")
            return
        if clip:
            saved = clip["path"]

    height = None if audio_only else probe_height(saved, env)
    log(f"done {video_id} -> {os.path.basename(saved)} height={height} x={bool(clip)}")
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
            "xReady": bool(clip),
            "xReadyTool": clip["tool"] if clip else None,
            "xReadyError": clip_error,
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
