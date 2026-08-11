# Native helper (yt-dlp bridge)

The **Download video** toolbar button saves the whole video at the highest
quality [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) can produce. A browser
extension cannot run a local program directly, so it talks to this tiny
[native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)
host over stdio. **Everything else in the extension works without it** — this is
purely for the fifth button.

## What it needs

- **Python 3** (already present on macOS/Linux; on Windows install from python.org)
- **yt-dlp** on your `PATH` — `pipx install yt-dlp`, `brew install yt-dlp`,
  `pip install -U yt-dlp`, or `winget install yt-dlp.yt-dlp`
- **ffmpeg** (with `ffprobe`) to merge 1080p/4K video + audio and to make
  X-ready clips — without it, downloads cap ~720p — `brew install ffmpeg`, your
  package manager, or `winget install ffmpeg`

## Install

**macOS / Linux**

```sh
./install.sh            # register for every Chromium browser found
./install.sh --uninstall
```

**Windows (PowerShell)**

```powershell
powershell -ExecutionPolicy Bypass -File install.ps1
powershell -ExecutionPolicy Bypass -File install.ps1 -Uninstall
```

Then **fully quit and reopen your browser**. The extension popup shows a live
status and a re-check button.

## How it works

- `yoink_host.py` speaks the native-messaging framing (uint32 length + JSON).
  - `{"type":"ping"}` → reports the host version and whether yt-dlp and ffmpeg
    are found.
  - `{"type":"download","videoId":"…","saveAs":bool,"quality":"1080",
    "xReady":bool,"clipDir":"…"}` → runs `yt-dlp -f <quality>
    --merge-output-format mp4`, **streams** `progress` messages, then a final
    `done` (with the saved `height`) / `error` / `canceled`. Closing the
    connection stops yt-dlp. `quality` is one of
    `best · 2160 · 1440 · 1080 · 720 · 480 · audio`.
  - `{"type":"reveal","path":"…"}` → opens the file manager at the saved file.
- With `saveAs`, the host opens a native folder chooser (kdialog / zenity /
  osascript / PowerShell); otherwise it saves to `~/Downloads`. A `clipDir`
  overrides both and is created if missing. The saved file is
  `<title> [<id>].mp4` (or `.m4a` for audio-only).
- **`xReady`** asks yt-dlp for an avc1 + mp4a rendition, then post-processes the
  finished file into something x.com ingests (H.264 / yuv420p / AAC /
  `+faststart`, ≤ 3840 px, ≤ 60 fps): a compliant file is stream-copied, anything
  else is re-encoded (x264 high, CRF 20, ≤ 40 Mb/s, bt709, AAC-LC 48 kHz stereo).
  Compliance also requires a clean opening timeline — a discard-flagged first
  packet or an edit-list jump probes fine but breaks on x.com, so it re-encodes.
  Progress streams as `{"phase":"xready","percent":…}`; the final `done` carries
  `xReady`, `xReadyTool` and, if the step failed, `xReadyError` (the download
  itself still succeeds). Audio-only downloads skip the pass.
- If a **`clip-to-twitter`** executable is on the `PATH`, the file is handed to
  it (`CLIP_TWITTER_DIR` = the destination folder) instead of the built-in pass,
  and the `→ path` it prints is read back. The built-in pass is a port of that
  same flow.
- Before spawning yt-dlp it **strips leaked `LD_LIBRARY_PATH` / `PYTHONPATH` /
  GTK-GST module paths** from the browser's environment and pins
  `--ffmpeg-location`, so ffmpeg can't load the browser's bundled libraries and
  crash (which otherwise makes yt-dlp fall back to a silent 360p download).
- The install script fills the manifest's `path` with the absolute location of
  `yoink_host.py` and registers it only for the extension ID
  `djfggkejbffpeeifmnoimljbkfkahlhb` (pinned by the `key` in `manifest.json`).
- PATH is augmented with common install dirs (Homebrew, `~/.local/bin`, …) so a
  GUI-launched browser can still find yt-dlp and ffmpeg.
- Diagnostics are appended to `~/.local/state/yoink-native-host/host.log`.

## Security

- The video id is validated against `^[A-Za-z0-9_-]{11}$` and yt-dlp is invoked
  with an argument list (no shell), so page input cannot inject a command.
- The output filename comes from yt-dlp's own template, and downloads only land
  in the folder you chose (or `~/Downloads`).
- The host only accepts connections from this extension's origin.
