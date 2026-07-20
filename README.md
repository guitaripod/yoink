# YouTube Thumbnail Saver

A Chromium (Manifest V3) extension that puts a subtle, YouTube-native action toolbar on every
thumbnail. Save, copy, or open the **highest-resolution** thumbnail for any video in one click.

<p align="center">
  <img src="assets/hero.jpg" alt="The action toolbar revealed on a YouTube thumbnail" width="760">
</p>

## Install (unpacked)

1. Download the latest [release](../../releases/latest) zip and unzip it (or clone this repo)
2. Open `chrome://extensions`
3. Toggle **Developer mode** (top-right)
4. Click **Load unpacked** and select the `youtube-thumbnail-saver/` folder
5. Open [youtube.com](https://www.youtube.com) — hover any thumbnail; a frosted toolbar fades in at the top-left

## The toolbar

A small dark, frosted pill (styled to match YouTube's own overlay chips) reveals four actions
on hover, each with hover state and a green ✓ / red ✗ result flash:

<p align="center">
  <img src="assets/actions.png" alt="The four toolbar actions: save image, copy image, copy image link, open full size" width="760">
</p>

| Action | Behaviour |
|--------|-----------|
| **Save image…** | Opens the native Save As dialog so you choose the location (toggle off for silent save to `Downloads / YouTube Thumbnails`). |
| **Copy image** | Copies the actual image bitmap to the clipboard (fetched and re-encoded to PNG) — paste straight into any editor/chat. |
| **Copy image link** | Copies the direct `i.ytimg.com` URL of the best-res thumbnail. |
| **Open full size** | Opens the full-resolution image in a new tab. |

Every action gives instant, in-place feedback:

<p align="center">
  <img src="assets/states.jpg" alt="Toolbar result states: ready, saving, saved, copied, failed" width="760">
</p>

## Works on every thumbnail

Home, search, subscriptions, channels, the watch-page sidebar, and Shorts — anywhere YouTube
shows a video.

<p align="center">
  <img src="assets/grid.jpg" alt="The toolbar on every thumbnail across a YouTube grid" width="900">
</p>

## How it works

- A content script finds every link to a video (`watch?v=` / `/shorts/` / `/embed/`) that wraps
  a thumbnail image, and attaches the toolbar to the thumbnail box (so it survives the inline
  hover-preview and can't trigger navigation).
- Each action probes `maxresdefault → sddefault → hqdefault` and uses the best variant that
  actually exists.
- Downloads go through the service worker (`chrome.downloads`); image bytes are fetched directly
  from `i.ytimg.com` (which sends `Access-Control-Allow-Origin: *`) for the clipboard copy.
- The video id is read live from the link at click time, so it stays correct even as YouTube
  recycles thumbnail nodes while scrolling.

## Settings (toolbar popup)

<p align="center">
  <img src="assets/popup.png" alt="Extension settings popup" width="330">
</p>

- **Show save buttons** — master on/off
- **Button appears** — On hover (default) or Always visible
- **Resolution** — Highest available (default), or force a fixed size
- **Ask where to save** — On (default) opens the Save As dialog; off saves silently to a subfolder

Settings sync via `chrome.storage.sync` and apply to open tabs instantly.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest — `downloads` + `storage` + `clipboardWrite`, `www.youtube.com` match |
| `content.js` | Finds thumbnails, injects the toolbar, resolves best image, runs each action |
| `content.css` | Toolbar styling + hover/loading/result animations |
| `background.js` | Service worker — downloads and opens tabs |
| `popup.html/.css/.js` | Settings UI |
| `icons/` | Toolbar/extension icons |
| `assets/` | README screenshots |

## Notes

- Works across home, search, subscriptions, channel, watch-page sidebar, and Shorts grids
  (any layout exposing a `watch?v=` / `/shorts/` link).
- Clipboard copy re-encodes the JPEG to PNG (the only image type Chrome's async clipboard
  accepts) and starts the write inside the click gesture to keep the user activation valid.
