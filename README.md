# Yoink

A Chromium (Manifest V3) extension that puts a subtle, YouTube-native action toolbar on every
thumbnail and a matching pill on the video page. Save, copy, or open the **highest-resolution**
thumbnail for any video in one click — plus an optional fifth **Download video** button that grabs
the whole video at the quality you pick through a local [yt-dlp](https://github.com/yt-dlp/yt-dlp),
with a live progress bar — and can finish every clip **[X-ready](#x-ready-clips)** for posting to x.com.

<p align="center">
  <img src="assets/toolbar.png" alt="The frosted action toolbar on a YouTube thumbnail — five one-click actions" width="640">
</p>

## Install (unpacked)

1. Download the latest [release](../../releases/latest) zip and unzip it (or clone this repo)
2. Open `chrome://extensions`
3. Toggle **Developer mode** (top-right)
4. Click **Load unpacked** and select the `yoink/` folder
5. Open [youtube.com](https://www.youtube.com) — hover any thumbnail; a frosted toolbar appears at the top-left

## The toolbar

A small dark, frosted pill (styled to match YouTube's own overlay chips) reveals its actions
on hover — the five icons above, each with a hover state and a green ✓ / red ✗ result flash:

| Action | Behaviour |
|--------|-----------|
| **Save image…** | Opens the native Save As dialog so you choose the location (toggle off for silent save to `Downloads / YouTube Thumbnails`). |
| **Copy image** | Copies the actual image bitmap to the clipboard (fetched and re-encoded to PNG) — paste straight into any editor/chat. |
| **Copy image link** | Copies the direct `i.ytimg.com` URL of the best-res thumbnail. |
| **Open full size** | Opens the full-resolution image in a new tab. |
| **Download video (yt-dlp)** _(optional)_ | Downloads the whole video at the quality you pick (best video + audio, merged to mp4) via a local `yt-dlp`, with a live progress bar you can cancel and a **Show in folder** on completion. **Ask where to save** on → a native folder chooser; off → your Downloads folder. Finishes every clip [X-ready](#x-ready-clips) unless you turn that off. Shown when enabled; the first click raises a one-time [helper setup](#download-video-via-yt-dlp-optional) prompt. |

Every action gives instant, in-place feedback:

<p align="center">
  <img src="assets/states.png" alt="Toolbar button states: ready, working, saved, failed" width="600">
</p>

**On the video page** the same pill docks in the action row under the video, beside the like,
share and save buttons — never over the picture. When that row is full it moves to the right end of
the title row, and on a window too narrow for either it stays out of the way rather than covering
anything. It scrolls with the metadata row (and hides when that leaves view), hides in fullscreen,
and every action is aimed at the video you're playing: save its thumbnail, copy it, copy its image
link, open it full size, or download the video itself.

<p align="center">
  <img src="assets/watch.png" alt="The Yoink pill docked beside the like and share buttons under the video" width="640">
</p>

## Download video via yt-dlp (optional)

The four core actions need nothing extra. The fifth **Download video** button hands the video to a
locally installed [yt-dlp](https://github.com/yt-dlp/yt-dlp), which downloads the best video +
best audio for the quality you pick — **1080p** by default, up to **4K**, or **audio-only** — and
merges them to an mp4. A browser can't run a local program directly, so a tiny
[native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)
helper bridges the two, streaming live progress back to the toolbar.

While it runs you get a **progress toast** — the video title, percent, size, speed and ETA, a
progress bar, and a **cancel** button. When it finishes, the toast shows the resolution you
actually got (e.g. _Saved 1080p_) and a **Show in folder** action opens your file manager at the
file. With **Ask where to save** on, a native folder chooser (kdialog / zenity / Finder / Explorer)
lets you pick the destination; off, it saves to your Downloads folder.

<p align="center">
  <img src="assets/progress.png" alt="Live progress toasts — the download with percent, size, speed and ETA, and the X-ready conversion pass" width="720">
</p>

**Setup is a one-time affair** — and the extension guides you through it:

1. Install yt-dlp + ffmpeg — **skip if they're already on your PATH** (`command -v yt-dlp`).
   Otherwise: `brew install yt-dlp ffmpeg` · `pipx install yt-dlp` (+ ffmpeg from your package
   manager) · `winget install yt-dlp.yt-dlp ffmpeg`. ffmpeg merges 1080p/4K streams — without it,
   downloads fall back to ~720p.
2. Register the helper — from the unpacked extension folder (this only registers the bridge; it
   does **not** install yt-dlp, it just detects your existing one):
   - **macOS / Linux:** `cd native-host && ./install.sh`
   - **Windows:** `powershell -ExecutionPolicy Bypass -File native-host\install.ps1`
3. Fully restart your browser

Then click **Download video** on any thumbnail. The extension popup shows a live status dot, and a
built-in **setup page** (opened from the popup or the toast's **Set it up** action) walks through the same steps
with copy buttons and a re-check — and adapts each step to what you already have installed. See
[`native-host/README.md`](native-host/README.md) for details.

<p align="center">
  <img src="assets/setup.png" alt="The built-in setup page — live helper status, per-OS commands, and steps that adapt to what's installed" width="600">
</p>

**Graceful when it's missing.** If the helper or yt-dlp isn't there, clicking the button never
errors silently — it surfaces a toast ("The yt-dlp helper isn't set up yet" / "yt-dlp isn't
installed") with a **Set it up** action. Don't want the button at all? Turn it off in the popup.

<p align="center">
  <img src="assets/toasts.png" alt="Result toasts — a green Saved 1080p with Show in folder, and an amber setup prompt" width="680">
</p>

## X-ready clips

Downloading a clip to post on X and having x.com quietly refuse to process it is a codec problem:
it ingests **H.264 in yuv420p with AAC audio** and nothing else — hand it AV1 or Opus and the
upload is accepted, then fails. **X-ready clips** is on by default, so every video download ends
as a file x.com will take:

- yt-dlp is asked for an **avc1 + mp4a** rendition first, so the usual case needs no re-encode
- the finished file is checked (codec, pixel format, colour range, even dimensions, ≤ 3840 px,
  ≤ 60 fps, and a clean opening timeline) and **stream-copied** with `+faststart` when it already
  complies — seconds, and lossless
- anything else is re-encoded once: lanczos downscale inside 4K, CFR at the source rate, x264
  high/CRF 20 capped at 40 Mb/s, `yuv420p` + bt709, AAC-LC 48 kHz stereo
- the X-ready pass gets its own percent in the same progress toast, and cancelling kills it and
  leaves the download untouched

Set a **Clips folder** and every clip lands there instead of Downloads (no folder chooser), so a
capture, a download and a manual conversion all end up somewhere predictable.

**Already have a clip pipeline?** If a `clip-to-twitter` executable is on your PATH, Yoink hands
the downloaded file to it (with `CLIP_TWITTER_DIR` set to your clips folder) and reads back the
path it reports, instead of running its own pass — the extension inherits whatever your script
already does. The built-in pass is a port of exactly that flow, for machines without it.

## Works on every thumbnail — and on the video page

Home, search, subscriptions, channels, the watch-page sidebar, and Shorts — anywhere YouTube
shows a video, hover a thumbnail and the toolbar is there. Open a watch page and the same pill
docks in the action row under the video, beside the like and share buttons, tracking the current
video as you navigate. Shorts keeps the thumbnail toolbar but no player pill — nothing is drawn
over a full-bleed video.

<p align="center">
  <img src="assets/grid.png" alt="The toolbar on every thumbnail across a YouTube grid" width="900">
</p>

## How it works

- Nothing is injected into YouTube's components. A single fixed overlay layer renders the
  toolbar, and the content script finds the thumbnail under the pointer by geometry
  (`elementsFromPoint`), so YouTube's hover preview, recycled grid nodes and DOM rewrites can't
  land the toolbar on top of — or underneath — the wrong element. The overlay never covers a
  thumbnail outside its own pill, so clicks always reach the video. (The one exception is
  fullscreen, where our own overlay layer moves into the fullscreen host so download progress and
  its cancel button stay visible; YouTube's own contents are untouched, and the video-page pill
  is hidden in fullscreen.)
- The video-page pill is positioned from the watch page's action row on every scroll, resize and
  SPA navigation, beside the like/share buttons — or at the right of the title row when that row is
  full — and never over the picture.
- Each action probes `maxresdefault → sddefault → hqdefault` and uses the best variant that
  actually exists; a forced size falls back to that chain when the size is missing.
- Downloads go through the service worker (`chrome.downloads`); image bytes are fetched by the
  service worker too, under its `i.ytimg.com` host permission, for the clipboard copy.
- The video id is read from the link (or the page URL) each time the bar is placed, so it stays
  correct even as YouTube recycles thumbnail nodes while scrolling.
- The optional **Download video** action talks to a native-messaging helper (`nativeMessaging`
  permission). A content-script port connects through the service worker to `com.guitaripod.yoink`,
  which runs `yt-dlp -f <quality> --merge-output-format mp4` and streams parsed progress back;
  disconnecting the port aborts yt-dlp. The helper picks a destination (your clips folder, a native
  folder chooser, or `~/Downloads`) and can `reveal` the finished file in your file manager.
- With **X-ready clips** on, the helper probes the finished file once with `ffprobe -show_format
  -show_streams` (plus the first two video packets, to catch a discard-flagged/edit-list opening
  that probes fine but breaks on x.com), then either stream-copies or re-encodes it — or delegates
  to an installed `clip-to-twitter`. Progress is parsed from ffmpeg's own `-progress pipe:1`
  stream, and a cancelled pass reaps the encoder before deleting its half-written output.
- Before spawning yt-dlp, the helper **strips leaked `LD_LIBRARY_PATH` / `PYTHONPATH` / GTK-GST
  module paths** from the browser's environment (and pins `--ffmpeg-location`). Snap/Flatpak
  browsers inject these, which otherwise make ffmpeg load the browser's bundled libraries and
  crash — the usual cause of a silent fall back to a 360p progressive stream.
- The helper's registration is pinned to this extension's ID via the `key` in `manifest.json`, and
  the id is validated (`^[\w-]{11}$`) before it reaches a subprocess (argv list — no shell).

## Settings (toolbar popup)

<p align="center">
  <img src="assets/popup.png" alt="Extension settings popup — toggles, resolution, yt-dlp helper status and video quality" width="300">
</p>

- **Show save buttons** — master on/off
- **Button appears** — On hover (default) or Always visible
- **Resolution** — Highest available (default), or force a fixed size
- **Ask where to save** — On (default) opens the Save As dialog; off saves silently to a subfolder
- **Download-video button (yt-dlp)** — On (default) shows the fifth action, with a live helper
  status dot and a **Set up / Re-check** shortcut; off hides it entirely
- **Video quality** — the target for the Download video button: **1080p** (default), 720p, 480p,
  up to **Best available (4K)**, or **Audio only (m4a)**
- **X-ready clips** — on by default: every video download is finished as an mp4 x.com ingests
  (see [X-ready clips](#x-ready-clips)). Audio-only downloads skip it
- **Clips folder** — with X-ready on, the one folder every clip lands in (blank keeps the normal
  Ask-where-to-save / Downloads behaviour)

Settings sync via `chrome.storage.sync` and apply to open tabs instantly.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest — `downloads` + `storage` + `clipboardWrite` + `nativeMessaging`, pinned `key`, `www.youtube.com` match |
| `content.js` | Finds thumbnails by geometry, renders the overlay layer and watch-page pill, runs each action, toasts + download progress |
| `content.css` | Toolbar + toast/progress styling and loading/result animations |
| `background.js` | Service worker — downloads, opens tabs, relays the streaming yt-dlp download |
| `popup.html/.css/.js` | Settings UI + live yt-dlp helper status |
| `setup.html/.css/.js` | Onboarding page for the yt-dlp helper (live status, per-OS commands, re-check) |
| `native-host/` | Native messaging helper: `yoink_host.py`, host manifest, `install.sh` / `install.ps1` |
| `icons/` | Toolbar/extension icons |
| `assets/` | README screenshots (`render.py` regenerates them from the real CSS) |

## Notes

- Works across home, search, subscriptions, channel, watch-page sidebar, and Shorts grids
  (any layout exposing a `watch?v=` / `/shorts/` link that wraps a thumbnail image or video).
- Clipboard copy re-encodes the JPEG to PNG (the only image type Chrome's async clipboard
  accepts) and starts the write inside the click gesture to keep the user activation valid.
- The yt-dlp helper needs **Python 3** (preinstalled on macOS/Linux), plus **ffmpeg** for
  1080p/4K merges. It works with Chrome, Chromium, Edge, Brave, and Vivaldi, and logs to
  `~/.local/state/yoink-native-host/host.log`.
- The extension ID is pinned by the manifest `key` so the helper's `allowed_origins` matches an
  unpacked install. If you ever publish to the Chrome Web Store the store reassigns the ID —
  update `native-host/com.guitaripod.yoink.json` to the store ID and re-run the installer.
