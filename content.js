(() => {
  "use strict";

  const LAYER_ID = "yoink-layer";
  const BAR_CLASS = "yoink-bar";

  const ANCHOR_SELECTOR =
    'a[href*="watch?v="], a[href*="/shorts/"], a[href*="/embed/"]';
  const THUMB_HOSTS = "ytd-thumbnail, yt-thumbnail-view-model";
  const MEDIA_SELECTOR = "img, yt-image, .yt-core-image, video";
  const VIDEO_HREF_RE = /(?:watch\?v=|\/shorts\/|\/embed\/)([\w-]{11})/;

  const TITLE_SCOPES = [
    "ytd-rich-item-renderer",
    "ytd-video-renderer",
    "ytd-grid-video-renderer",
    "ytd-compact-video-renderer",
    "ytd-playlist-video-renderer",
    "ytd-rich-grid-media",
    "yt-lockup-view-model",
    "ytm-shorts-lockup-view-model",
    "ytd-reel-item-renderer",
  ].join(",");
  const TITLE_SELECTOR = [
    "#video-title",
    "a#video-title-link",
    ".yt-lockup-metadata-view-model-wiz__title",
    ".shortsLockupViewModelHostMetadataTitle",
    "h3 a",
  ].join(",");

  const THUMB_INSET = { x: 8, y: 8 };
  const DOCK_GAP = 8;
  const MIN_THUMB_WIDTH = 80;
  const MIN_THUMB_HEIGHT = 45;
  const MAX_ALWAYS_BARS = 80;
  const HIDE_DELAY = 140;

  const settings = {
    enabled: true,
    visibility: "hover",
    resolution: "auto",
    askLocation: true,
    ytdlp: true,
    quality: "1080",
    xReady: true,
    clipDir: "",
  };

  const ICONS = {
    download:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 3a1 1 0 0 1 1 1v8.586l2.293-2.293a1 1 0 0 1 1.414 1.414l-4 4a1 1 0 0 1-1.414 0l-4-4a1 1 0 1 1 1.414-1.414L11 12.586V4a1 1 0 0 1 1-1Z"/><path fill="currentColor" d="M5 18a1 1 0 0 1 1-1h12a1 1 0 1 1 0 2H6a1 1 0 0 1-1-1Z"/></svg>',
    copy:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M9 3a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V6a3 3 0 0 0-3-3H9Zm0 2h6a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/><path fill="currentColor" d="M4 8a1 1 0 0 1 1 1v9a1 1 0 0 0 1 1h7a1 1 0 1 1 0 2H6a3 3 0 0 1-3-3V9a1 1 0 0 1 1-1Z"/></svg>',
    link:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7a5 5 0 0 0 0 10h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1ZM8 13h8v-2H8v2Zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4a5 5 0 0 0 0-10Z"/></svg>',
    open:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M14 4a1 1 0 1 0 0 2h2.586l-6.293 6.293a1 1 0 0 0 1.414 1.414L18 7.414V10a1 1 0 1 0 2 0V5a1 1 0 0 0-1-1h-5Z"/><path fill="currentColor" d="M6 6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4a1 1 0 1 0-2 0v4H6V8h4a1 1 0 1 0 0-2H6Z"/></svg>',
    check:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M20.29 6.71a1 1 0 0 1 0 1.41l-9.2 9.3a1 1 0 0 1-1.42 0l-4.3-4.4a1 1 0 1 1 1.43-1.4l3.59 3.67 8.49-8.58a1 1 0 0 1 1.41 0Z"/></svg>',
    error:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M6.4 5A1 1 0 0 0 5 6.41L10.59 12 5 17.59A1 1 0 1 0 6.41 19L12 13.41 17.59 19A1 1 0 0 0 19 17.59L13.41 12 19 6.41A1 1 0 0 0 17.59 5L12 10.59 6.41 5Z"/></svg>',
    info:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16Z"/><path fill="currentColor" d="M12 10a1 1 0 0 1 1 1v5a1 1 0 1 1-2 0v-5a1 1 0 0 1 1-1Zm0-4.2a1.3 1.3 0 1 1 0 2.6 1.3 1.3 0 0 1 0-2.6Z"/></svg>',
    ytdlp:
      '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M10 4a1 1 0 0 1 2 0v7.586l1.793-1.793a1 1 0 0 1 1.414 1.414l-3.5 3.5a1 1 0 0 1-1.414 0l-3.5-3.5a1 1 0 1 1 1.414-1.414L10 11.586V4Z"/><path fill="currentColor" d="M5 17a1 1 0 0 1 1 1v1h10v-1a1 1 0 1 1 2 0v2a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-2a1 1 0 0 1 1-1Z"/><path fill="currentColor" d="M16.6 3.4a1 1 0 0 1 1.51-.86l2.9 1.72a1 1 0 0 1 0 1.72l-2.9 1.72A1 1 0 0 1 16.6 6.8V3.4Z"/></svg>',
  };

  const ACTIONS = [
    { key: "download", icon: "download", label: "Save image…" },
    { key: "copy", icon: "copy", label: "Copy image" },
    { key: "link", icon: "link", label: "Copy image link" },
    { key: "open", icon: "open", label: "Open full size" },
    { key: "ytdlp", icon: "ytdlp", label: "Download video (yt-dlp)", optional: true },
  ];

  const BUTTON_EVENTS = ["pointerdown", "mousedown", "mouseup", "auxclick", "click"];

  /* ---------------------------------------------------------------- video id */

  function sanitizeId(id) {
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  }

  function extractVideoId(href) {
    if (!href) return null;
    try {
      const url = new URL(href, location.origin);
      if (url.hostname === "youtu.be") return sanitizeId(url.pathname.slice(1));
      if (url.pathname === "/watch") return sanitizeId(url.searchParams.get("v"));
      const m = url.pathname.match(/^\/(?:shorts|embed)\/([\w-]{11})/);
      if (m) return m[1];
    } catch (_) {
      /* fall through */
    }
    const m = href.match(VIDEO_HREF_RE);
    return m ? m[1] : null;
  }

  function pageVideo() {
    const url = new URL(location.href);
    if (url.pathname !== "/watch") return null;
    const id = sanitizeId(url.searchParams.get("v"));
    return id ? { kind: "watch", videoId: id } : null;
  }

  /* -------------------------------------------------------------- thumbnails */

  function isThumbnail(anchor) {
    if (!anchor.querySelector(MEDIA_SELECTOR)) return false;
    const rect = anchor.getBoundingClientRect();
    return rect.width >= MIN_THUMB_WIDTH && rect.height >= MIN_THUMB_HEIGHT;
  }

  function anchorAt(x, y) {
    for (const node of document.elementsFromPoint(x, y)) {
      if (!(node instanceof Element)) continue;
      if (node.closest(`#${LAYER_ID}`) || node.closest("#video-preview")) continue;
      const anchor = node.closest(ANCHOR_SELECTOR);
      if (anchor && isThumbnail(anchor)) return anchor;
      if (node.matches(THUMB_HOSTS)) {
        const inner = node.querySelector(ANCHOR_SELECTOR);
        if (inner && isThumbnail(inner)) return inner;
      }
    }
    return null;
  }

  function titleForAnchor(anchor) {
    const scope = anchor.closest(TITLE_SCOPES) || anchor.parentElement;
    const el = scope ? scope.querySelector(TITLE_SELECTOR) : null;
    const raw =
      (el && (el.getAttribute("title") || el.textContent)) ||
      anchor.getAttribute("aria-label") ||
      anchor.getAttribute("title") ||
      "";
    return raw.replace(/\s+/g, " ").trim();
  }

  function targetFromAnchor(anchor) {
    const videoId = extractVideoId(anchor.getAttribute("href") || anchor.href);
    if (!videoId) return null;
    return { videoId, title: titleForAnchor(anchor) };
  }

  function pageTitle() {
    const el = document.querySelector("ytd-watch-metadata h1");
    if (el && el.textContent.trim()) return el.textContent.trim();
    const meta = document.querySelector('meta[property="og:title"]');
    const fallback = meta ? meta.content : document.title.replace(/\s*-\s*YouTube$/, "");
    return fallback.replace(/\s+/g, " ").trim();
  }

  function baseNameFor(videoId, title) {
    const clean = title
      .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 90);
    return clean ? `${clean} [${videoId}]` : `youtube-${videoId}`;
  }

  function filenameFor(videoId, title) {
    const base = baseNameFor(videoId, title);
    return settings.askLocation ? `${base}.jpg` : `YouTube Thumbnails/${base}.jpg`;
  }

  /* -------------------------------------------------------- resolution probe */

  function probe(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth > 120);
      img.onerror = () => resolve(false);
      img.src = url;
    });
  }

  async function bestThumbnailUrl(videoId) {
    const base = `https://i.ytimg.com/vi/${videoId}/`;
    if (settings.resolution !== "auto") {
      const forced = `${base}${settings.resolution}.jpg`;
      if (await probe(forced)) return forced;
    }
    for (const name of ["maxresdefault", "sddefault", "hqdefault"]) {
      if (await probe(`${base}${name}.jpg`)) return `${base}${name}.jpg`;
    }
    return `${base}hqdefault.jpg`;
  }

  function base64ToBlob(base64, mime) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime || "image/jpeg" });
  }

  /** Fetch the JPEG (via the background, to dodge page CSP) and re-encode as a
   *  PNG blob — the only image type Chrome's clipboard accepts on write. */
  async function pngBlobFor(target) {
    const url = await bestThumbnailUrl(target.videoId);
    const response = await chrome.runtime.sendMessage({ type: "fetchImage", url });
    if (!response || !response.ok) {
      throw new Error(response ? response.error : "fetchImage failed");
    }
    const bitmap = await createImageBitmap(base64ToBlob(response.data, response.mime));
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    if (bitmap.close) bitmap.close();
    return await new Promise((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))),
        "image/png"
      )
    );
  }

  /* ---------------------------------------------------------------- feedback */

  function setIcon(button, name) {
    button.querySelector(".yoink-ic").innerHTML = ICONS[name];
  }

  function flash(button, kind) {
    button.dataset.flash = kind;
    setIcon(button, kind === "saved" ? "check" : "error");
    window.clearTimeout(button._yoinkTimer);
    button._yoinkTimer = window.setTimeout(() => {
      delete button.dataset.flash;
      setIcon(button, button.dataset.icon);
    }, 1500);
  }

  function setLoading(button, on) {
    if (on) button.dataset.loading = "1";
    else delete button.dataset.loading;
  }

  function fail(button, where, error) {
    console.warn(`[Yoink] ${where} failed:`, error);
    flash(button, "error");
  }

  /* ------------------------------------------------------------------- toasts */

  let toastEl = null;
  let toastTimer = 0;

  function dismissToast() {
    window.clearTimeout(toastTimer);
    if (toastEl) {
      toastEl.dataset.show = "0";
      toastEl.dataset.mode = "";
      toastEl.setAttribute("aria-live", "off");
      toastEl.inert = true;
    }
  }

  function ensureToastEl() {
    const host = document.fullscreenElement || document.body || document.documentElement;
    if (toastEl && toastEl.isConnected) {
      if (toastEl.parentNode !== host) host.appendChild(toastEl);
      return toastEl;
    }
    toastEl = document.createElement("div");
    toastEl.className = "yoink-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    host.appendChild(toastEl);
    return toastEl;
  }

  function appendToastButton(className, label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", onClick, true);
    toastEl.appendChild(button);
    return button;
  }

  /**
   * Shows a single, replaceable notice near the bottom of the page. `kind`
   * selects the leading glyph and colour; an optional action renders a button.
   */
  function toast(message, options = {}) {
    const { kind = "info", actionLabel, action, duration } = options;
    ensureToastEl();
    window.clearTimeout(toastTimer);
    toastEl.inert = false;
    toastEl.setAttribute("aria-live", "polite");
    toastEl.dataset.kind = kind;
    toastEl.dataset.mode = "notice";
    delete toastEl.dataset.indeterminate;
    toastEl.replaceChildren();

    const icon = document.createElement("span");
    icon.className = "yoink-toast__ic";
    icon.innerHTML = ICONS[kind === "success" ? "check" : kind === "error" ? "error" : "info"];
    toastEl.appendChild(icon);

    const text = document.createElement("span");
    text.className = "yoink-toast__msg";
    text.textContent = message;
    toastEl.appendChild(text);

    if (actionLabel && action) {
      appendToastButton("yoink-toast__act", actionLabel, () => {
        dismissToast();
        action();
      });
    }

    const close = document.createElement("button");
    close.type = "button";
    close.className = "yoink-toast__close";
    close.setAttribute("aria-label", "Dismiss");
    close.innerHTML = ICONS.error;
    close.addEventListener("click", dismissToast, true);
    toastEl.appendChild(close);

    void toastEl.offsetWidth;
    toastEl.dataset.show = "1";
    toastTimer = window.setTimeout(dismissToast, duration || (kind === "success" ? 4200 : 8000));
  }

  /**
   * Shows (or updates in place) a sticky progress toast: the video title, a
   * live stats line (percent · size · speed · ETA), a full-width progress
   * bar, and a cancel button. Called repeatedly as yt-dlp streams progress.
   */
  function showProgress(info, options = {}) {
    const { title, onCancel } = options;
    ensureToastEl();
    window.clearTimeout(toastTimer);
    toastEl.inert = false;
    toastEl.setAttribute("aria-live", "off");

    let sub = "Starting…";
    let percent = null;
    if (info.phase === "merging") {
      sub = "Merging video + audio…";
    } else if (info.phase === "xready") {
      sub =
        info.percent != null
          ? `Making it X-ready — ${Math.round(info.percent)}%`
          : "Making it X-ready…";
      if (info.percent != null) percent = Math.max(0, Math.min(100, info.percent));
    } else if (info.percent != null) {
      percent = Math.max(0, Math.min(100, info.percent));
      const parts = [`${Math.round(percent)}%`];
      if (info.total) parts.push(`of ${info.total}`);
      if (info.speed) parts.push(info.speed);
      if (info.eta) parts.push(`ETA ${info.eta}`);
      sub = parts.join(" · ");
    }

    if (toastEl.dataset.mode !== "progress") {
      toastEl.dataset.mode = "progress";
      toastEl.dataset.kind = "info";
      toastEl.replaceChildren();

      const icon = document.createElement("span");
      icon.className = "yoink-toast__ic";
      icon.innerHTML = ICONS.ytdlp;
      toastEl.appendChild(icon);

      const col = document.createElement("span");
      col.className = "yoink-toast__col";
      const heading = document.createElement("span");
      heading.className = "yoink-toast__title";
      const stats = document.createElement("span");
      stats.className = "yoink-toast__sub";
      col.appendChild(heading);
      col.appendChild(stats);
      toastEl.appendChild(col);

      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "yoink-toast__close";
      cancel.setAttribute("aria-label", "Cancel download");
      cancel.innerHTML = ICONS.error;
      cancel.addEventListener("click", () => onCancel && onCancel(), true);
      toastEl.appendChild(cancel);

      const bar = document.createElement("span");
      bar.className = "yoink-toast__bar";
      const fill = document.createElement("span");
      fill.className = "yoink-toast__fill";
      bar.appendChild(fill);
      toastEl.appendChild(bar);
      void toastEl.offsetWidth;
    }

    toastEl.querySelector(".yoink-toast__title").textContent = title || "YouTube video";
    toastEl.querySelector(".yoink-toast__sub").textContent = sub;
    const fill = toastEl.querySelector(".yoink-toast__fill");
    if (percent == null) {
      toastEl.dataset.indeterminate = "1";
    } else {
      delete toastEl.dataset.indeterminate;
      if (fill) fill.style.width = `${percent}%`;
    }

    toastEl.dataset.show = "1";
  }

  function openSetup() {
    const sent = chrome.runtime.sendMessage({ type: "openSetup" });
    if (sent && sent.catch) sent.catch(() => {});
  }

  function truncate(text, max = 140) {
    const s = String(text || "").trim();
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }

  /* ----------------------------------------------------------------- actions */

  async function doDownload(target, button) {
    setLoading(button, true);
    try {
      const url = await bestThumbnailUrl(target.videoId);
      const response = await chrome.runtime.sendMessage({
        type: "download",
        url,
        filename: filenameFor(target.videoId, target.title),
        saveAs: settings.askLocation,
      });
      if (response && response.canceled) return;
      if (response && response.ok) flash(button, "saved");
      else fail(button, "download", response && response.error);
    } catch (e) {
      fail(button, "download", e);
    } finally {
      setLoading(button, false);
    }
  }

  /**
   * The clipboard write must begin synchronously within the click gesture, so
   * ClipboardItem is handed a pending promise rather than an awaited blob.
   */
  function doCopyImage(target, button) {
    if (!window.ClipboardItem || !navigator.clipboard) {
      flash(button, "error");
      return;
    }
    setLoading(button, true);
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": pngBlobFor(target) })])
      .then(() => flash(button, "saved"))
      .catch((e) => fail(button, "copy image", e))
      .finally(() => setLoading(button, false));
  }

  function doCopyLink(target, button) {
    if (!window.ClipboardItem || !navigator.clipboard) {
      flash(button, "error");
      return;
    }
    setLoading(button, true);
    const asText = bestThumbnailUrl(target.videoId).then(
      (url) => new Blob([url], { type: "text/plain" })
    );
    navigator.clipboard
      .write([new ClipboardItem({ "text/plain": asText })])
      .then(() => flash(button, "saved"))
      .catch((e) => fail(button, "copy link", e))
      .finally(() => setLoading(button, false));
  }

  async function doOpen(target, button) {
    setLoading(button, true);
    try {
      const url = await bestThumbnailUrl(target.videoId);
      const response = await chrome.runtime.sendMessage({ type: "open", url });
      if (response && response.ok) flash(button, "saved");
      else fail(button, "open", response && response.error);
    } catch (e) {
      fail(button, "open", e);
    } finally {
      setLoading(button, false);
    }
  }

  /**
   * Routes a failed yt-dlp download to the clearest possible recovery: a
   * setup prompt when the helper or yt-dlp is missing, a plain notice
   * otherwise.
   */
  function handleYtdlpFailure(button, response) {
    flash(button, "error");
    const code = response && response.code;
    if (code === "ytdlp_missing") {
      toast("yt-dlp isn't installed on your system.", {
        kind: "warn",
        actionLabel: "How to install",
        action: openSetup,
      });
    } else if (code === "timeout") {
      toast("yt-dlp took too long — try again.", { kind: "warn" });
    } else if (code === "clip_dir_failed") {
      toast(truncate(response.error) || "Couldn't use the clips folder.", { kind: "warn" });
    } else if (code === "forbidden") {
      toast("The yt-dlp helper refused access — re-run its installer.", {
        kind: "warn",
        actionLabel: "Set it up",
        action: openSetup,
      });
    } else if (code === "host_crashed") {
      toast("The yt-dlp helper stopped unexpectedly — try again.", { kind: "warn" });
    } else if (code === "host_error") {
      toast("The yt-dlp helper hit an error — try again.", { kind: "warn" });
    } else if (!code || /^host_/.test(code)) {
      toast("The yt-dlp helper isn't set up yet.", {
        kind: "warn",
        actionLabel: "Set it up",
        action: openSetup,
      });
    } else {
      const detail = response && response.error ? ` ${truncate(response.error)}` : "";
      toast(`Couldn't download the video.${detail}`, { kind: "warn" });
    }
  }

  function doYtDlp(target, button) {
    setLoading(button, true);

    let port;
    let settled = false;
    const finish = (done) => {
      if (settled) return;
      settled = true;
      setLoading(button, false);
      try {
        port.disconnect();
      } catch (_) {
        /* already closed */
      }
      done();
    };
    const cancel = () => finish(dismissToast);

    try {
      port = chrome.runtime.connect({ name: "ytdlpDownload" });
    } catch (e) {
      finish(() => handleYtdlpFailure(button, { code: "host_error" }));
      return;
    }

    port.onMessage.addListener((m) => {
      if (!m || settled) return;
      if (m.type === "progress" || m.type === "started") {
        showProgress(m.type === "started" ? { phase: "starting" } : m, {
          title: target.title,
          onCancel: cancel,
        });
      } else if (m.type === "done" && m.ok) {
        finish(() => {
          flash(button, "saved");
          const quality = m.audio ? "audio" : m.height ? `${m.height}p` : "";
          const badge = m.xReady ? " · X-ready" : "";
          const reveal = () => {
            const sent = chrome.runtime.sendMessage({ type: "ytdlpReveal", path: m.path });
            if (sent && sent.then) {
              sent.then((result) => {
                if (result && result.ok === false) {
                  toast("Couldn't open the file — it may have moved.", { kind: "warn" });
                }
              }, () => {});
            }
          };
          if (m.xReadyError) {
            toast(
              `Saved${quality ? ` ${quality}` : ""} — but the X-ready step failed. ${truncate(m.xReadyError)}`,
              { kind: "warn", duration: 12000, actionLabel: "Show in folder", action: reveal }
            );
            return;
          }
          toast(`Saved${quality ? ` ${quality}` : ""}${badge} — ${m.filename}`, {
            kind: "success",
            duration: 9000,
            actionLabel: "Show in folder",
            action: reveal,
          });
        });
      } else if (m.type === "canceled") {
        finish(dismissToast);
      } else if (m.type === "error") {
        finish(() => handleYtdlpFailure(button, m));
      }
    });
    port.onDisconnect.addListener(() =>
      finish(() => handleYtdlpFailure(button, { code: "host_crashed" }))
    );
    try {
      port.postMessage({
        type: "start",
        videoId: target.videoId,
        saveAs: settings.askLocation,
        quality: settings.quality,
        xReady: settings.xReady,
        clipDir: settings.xReady ? settings.clipDir : "",
      });
    } catch (e) {
      finish(() => handleYtdlpFailure(button, { code: "host_error" }));
    }
  }

  const HANDLERS = {
    download: doDownload,
    copy: doCopyImage,
    link: doCopyLink,
    open: doOpen,
    ytdlp: doYtDlp,
  };

  function dispatch(key, target, button) {
    if (button.dataset.loading) return;
    const handler = HANDLERS[key];
    if (handler) handler(target, button);
  }

  /* ------------------------------------------------------------------- layer */

  let layer = null;

  function ensureLayer() {
    if (layer && layer.isConnected) return layer;
    layer = document.createElement("div");
    layer.id = LAYER_ID;
    (document.fullscreenElement || document.documentElement).appendChild(layer);
    return layer;
  }

  function makeBar(label, tabbable) {
    const el = document.createElement("div");
    el.className = BAR_CLASS;
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", label);

    const bar = { el, target: null };
    el._yoinkBar = bar;

    for (const action of ACTIONS) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = action.optional ? "yoink-act yoink-act--opt" : "yoink-act";
      button.tabIndex = tabbable ? 0 : -1;
      button.dataset.icon = action.icon;
      button.title = action.label;
      button.setAttribute("aria-label", action.label);
      button.innerHTML = `<span class="yoink-ic">${ICONS[action.icon]}</span>`;
      for (const type of BUTTON_EVENTS) {
        button.addEventListener(
          type,
          (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (type === "click" && bar.target) dispatch(action.key, bar.target, button);
          },
          true
        );
      }
      el.appendChild(button);
    }

    return bar;
  }

  function mountBar(bar) {
    ensureLayer().appendChild(bar.el);
    return bar;
  }

  function place(bar, rect, inset, clampTop) {
    const width = bar.el.offsetWidth || 0;
    const height = bar.el.offsetHeight || 0;
    const maxLeft = document.documentElement.clientWidth - width - 8;
    const maxTop = document.documentElement.clientHeight - height - 8;
    const left = Math.max(8, Math.min(rect.left + inset.x, maxLeft));
    const top = clampTop
      ? Math.max(8, Math.min(rect.top + inset.y, maxTop))
      : rect.top + inset.y;
    bar.el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    return { left, top, width, height };
  }

  function showBar(bar, target, label, rect, inset, clampTop) {
    bar.target = target;
    bar.el.dataset.videoId = target.videoId;
    bar.el.setAttribute("aria-label", label);
    if (bar.el.parentNode !== layer) mountBar(bar);
    const box = place(bar, rect, inset, clampTop);
    bar.el.dataset.show = "1";
    return box;
  }

  function hideBar(bar) {
    if (!bar) return;
    bar.el.dataset.show = "0";
  }

  function isPointInside(bar, x, y) {
    if (!bar || bar.el.dataset.show !== "1") return false;
    const rect = bar.el.getBoundingClientRect();
    return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
  }

  /* ------------------------------------------------------------ hover bar */

  let hoverBar = null;
  let hoverAnchor = null;
  let hoverPoint = { x: -1, y: -1 };
  let hoverFrame = 0;
  let hideTimer = 0;

  function hoverTarget() {
    if (!hoverBar) hoverBar = mountBar(makeBar("Thumbnail actions", false));
    return hoverBar;
  }

  function cancelHide() {
    window.clearTimeout(hideTimer);
    hideTimer = 0;
  }

  function scheduleHide() {
    if (hideTimer) return;
    hideTimer = window.setTimeout(() => {
      hideTimer = 0;
      if (document.activeElement && document.activeElement.closest(`#${LAYER_ID}`)) return;
      if (hoverBar) hideBar(hoverBar);
      hoverAnchor = null;
    }, HIDE_DELAY);
  }

  function hideHover() {
    cancelHide();
    if (hoverBar) hideBar(hoverBar);
    hoverAnchor = null;
  }

  function showHoverFor(anchor) {
    const target = targetFromAnchor(anchor);
    if (!target) return;
    cancelHide();
    if (hoverAnchor === anchor && hoverBar && hoverBar.target) {
      hoverBar.target = target;
      hoverBar.el.dataset.videoId = target.videoId;
      place(hoverBar, anchor.getBoundingClientRect(), THUMB_INSET, true);
      hoverBar.el.dataset.show = "1";
      return;
    }
    hoverAnchor = anchor;
    showBar(
      hoverTarget(),
      target,
      "Thumbnail actions",
      anchor.getBoundingClientRect(),
      THUMB_INSET,
      true
    );
  }

  function onPointerMove(event) {
    if (event.pointerType === "touch" || !settings.enabled) return;
    hoverPoint = { x: event.clientX, y: event.clientY };
    if (hoverFrame) return;
    hoverFrame = window.requestAnimationFrame(trackPointer);
  }

  function trackPointer() {
    hoverFrame = 0;
    if (!settings.enabled || settings.visibility === "always") return;
    const { x, y } = hoverPoint;
    if (isPointInside(hoverBar, x, y) || isPointInside(watchBar, x, y)) {
      cancelHide();
      return;
    }
    const anchor = anchorAt(x, y);
    if (anchor) {
      showHoverFor(anchor);
      return;
    }
    scheduleHide();
  }

  /* -------------------------------------------------------------- always mode */

  const alwaysBars = new Map();
  let alwaysFrame = 0;

  function clearAlways() {
    for (const bar of alwaysBars.values()) bar.el.remove();
    alwaysBars.clear();
  }

  function renderAlways() {
    alwaysFrame = 0;
    if (!settings.enabled || settings.visibility !== "always" || document.fullscreenElement) {
      clearAlways();
      return;
    }
    const seen = new Set();
    const viewWidth = document.documentElement.clientWidth;
    const viewHeight = document.documentElement.clientHeight;
    let count = 0;
    for (const anchor of document.querySelectorAll(ANCHOR_SELECTOR)) {
      if (count >= MAX_ALWAYS_BARS) break;
      if (anchor.closest(`#${LAYER_ID}`) || anchor.closest("#video-preview")) continue;
      const host = anchor.closest(THUMB_HOSTS);
      if (host && host.parentElement && host.parentElement.closest(THUMB_HOSTS)) continue;
      if (!isThumbnail(anchor)) continue;
      const rect = anchor.getBoundingClientRect();
      const visible =
        rect.bottom >= 0 &&
        rect.top <= viewHeight &&
        rect.right >= 0 &&
        rect.left <= viewWidth;
      let bar = alwaysBars.get(anchor);
      if (!visible) {
        if (bar) hideBar(bar);
        continue;
      }
      const target = targetFromAnchor(anchor);
      if (!target) continue;
      if (!bar) {
        bar = mountBar(makeBar("Thumbnail actions", false));
        alwaysBars.set(anchor, bar);
      }
      showBar(bar, target, "Thumbnail actions", rect, THUMB_INSET, true);
      seen.add(anchor);
      count++;
    }
    for (const [anchor, bar] of alwaysBars) {
      if (!anchor.isConnected) {
        bar.el.remove();
        alwaysBars.delete(anchor);
      } else if (!seen.has(anchor)) {
        hideBar(bar);
      }
    }
  }

  function queueAlways() {
    if (alwaysFrame) return;
    alwaysFrame = window.requestAnimationFrame(renderAlways);
  }

  /* -------------------------------------------------------------- watch bar */

  let watchBar = null;
  let watchKey = "";
  let watchTitle = "";

  function watchTarget(context) {
    if (context.videoId !== watchKey) {
      watchKey = context.videoId;
      watchTitle = pageTitle();
    }
    return { videoId: context.videoId, title: watchTitle };
  }

  /**
   * Finds the empty stretch of the watch page's action row and returns a
   * viewport point for the pill there — beside the like/share buttons, never
   * over the player. Falls back to the right end of the title row only when
   * the title text does not reach it.
   */
  function textRight(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    let right = 0;
    for (const rect of range.getClientRects()) right = Math.max(right, rect.right);
    return right;
  }

  function watchDock() {
    const meta = document.querySelector("ytd-watch-metadata");
    if (!meta) return null;
    const metaRect = meta.getBoundingClientRect();
    const buttons = meta.querySelector("#actions #top-level-buttons-computed");
    const actions = meta.querySelector("#actions");
    const buttonsRect = buttons ? buttons.getBoundingClientRect() : null;
    const rowRect =
      buttonsRect && buttonsRect.width >= 40 && buttonsRect.height >= 20
        ? buttonsRect
        : actions
        ? actions.getBoundingClientRect()
        : null;
    if (!rowRect || rowRect.width < 40 || rowRect.height < 20) return null;
    const width = watchBar ? watchBar.el.offsetWidth || 156 : 156;
    const height = watchBar ? watchBar.el.offsetHeight || 36 : 36;
    const top = rowRect.top + (rowRect.height - height) / 2;
    const room = width + DOCK_GAP * 2;
    const masthead = document.querySelector("#masthead");
    const minTop = masthead ? masthead.getBoundingClientRect().bottom + DOCK_GAP : 64;
    const visible = (left, y) =>
      metaRect.bottom > 0 &&
      y > minTop &&
      y + height <= document.documentElement.clientHeight &&
      left >= 8 &&
      left + width <= document.documentElement.clientWidth - 8;
    const candidates = [];
    const owner = meta.querySelector("#owner");
    const ownerRect = owner ? owner.getBoundingClientRect() : null;
    const ownerInRow =
      ownerRect &&
      ownerRect.width > 0 &&
      ownerRect.bottom > rowRect.top &&
      ownerRect.top < rowRect.bottom;
    const leftBound = ownerInRow ? ownerRect.right : metaRect.left;
    if (rowRect.left - leftBound >= room) {
      const left = rowRect.left - DOCK_GAP - width;
      candidates.push({ left, top, visible: visible(left, top) });
    }
    const flexible = meta.querySelector("#actions #flexible-item-buttons");
    const menu = meta.querySelector("#actions ytd-menu-renderer #button");
    const flexibleRect = flexible ? flexible.getBoundingClientRect() : null;
    const flexibleUsed =
      flexible &&
      [...flexible.children].some((child) => {
        const r = child.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      });
    const menuRect = menu ? menu.getBoundingClientRect() : null;
    const clusterRight = Math.max(
      rowRect.right,
      flexibleUsed ? flexibleRect.right : 0,
      menuRect && menuRect.width > 0 ? menuRect.right : 0
    );
    if (metaRect.right - clusterRight >= room) {
      const left = metaRect.right - DOCK_GAP - width;
      candidates.push({ left, top, visible: visible(left, top) });
    }
    const title = meta.querySelector("#title h1");
    const titleText = title ? textRight(title) : 0;
    if (title && titleText > 0 && titleText + DOCK_GAP * 2 <= metaRect.right - width) {
      const titleRect = title.getBoundingClientRect();
      const titleTop = titleRect.top + (titleRect.height - height) / 2;
      const left = metaRect.right - DOCK_GAP - width;
      candidates.push({ left, top: titleTop, visible: visible(left, titleTop) });
    }
    return candidates.find((candidate) => candidate.visible) || candidates[0] || null;
  }

  let watchRetry = 0;
  let watchRetryCount = 0;

  function cancelWatchRetry() {
    window.clearTimeout(watchRetry);
    watchRetry = 0;
    watchRetryCount = 0;
  }

  function scheduleWatchRetry() {
    if (watchRetry || watchRetryCount >= 20) return;
    watchRetry = window.setTimeout(() => {
      watchRetry = 0;
      watchRetryCount++;
      refreshWatch();
    }, 150);
  }

  function refreshWatch() {
    const context = settings.enabled ? pageVideo() : null;
    if (!context) {
      if (watchBar) hideBar(watchBar);
      if (dockObserver) dockObserver.disconnect();
      dockEls = [];
      cancelWatchRetry();
      watchKey = "";
      return;
    }
    if (!watchBar) watchBar = mountBar(makeBar("Video actions", true));
    if (document.fullscreenElement) {
      hideBar(watchBar);
      return;
    }
    const meta = document.querySelector("ytd-watch-metadata");
    if (!meta) {
      hideBar(watchBar);
      scheduleWatchRetry();
      return;
    }
    observeDock([meta, meta.querySelector("#actions")]);
    const dock = watchDock();
    if (!dock) {
      hideBar(watchBar);
      scheduleWatchRetry();
      return;
    }
    cancelWatchRetry();
    if (!dock.visible) {
      if (!watchBar.el.contains(document.activeElement)) hideBar(watchBar);
      return;
    }
    const target = watchTarget(context);
    const box = showBar(watchBar, target, "Video actions", dock, { x: 0, y: 0 }, false);
    if (
      (box.top + box.height < 0 || box.top > document.documentElement.clientHeight) &&
      !watchBar.el.contains(document.activeElement)
    ) {
      hideBar(watchBar);
    }
  }

  let dockEls = [];
  let dockObserver = null;

  function observeDock(elements) {
    const next = elements.filter(Boolean);
    if (next.length === dockEls.length && next.every((el, i) => el === dockEls[i])) return;
    dockEls = next;
    if (!dockObserver) dockObserver = new ResizeObserver(queueLayout);
    dockObserver.disconnect();
    for (const element of next) dockObserver.observe(element);
  }

  function onNavigate() {
    hideHover();
    watchKey = "";
    cancelWatchRetry();
    refreshWatch();
    if (settings.visibility === "always") queueAlways();
  }

  /* ------------------------------------------------------------------ layout */

  let layoutFrame = 0;
  let pageObserver = null;

  function queueLayout() {
    if (layoutFrame) return;
    layoutFrame = window.requestAnimationFrame(layoutNow);
  }

  function layoutNow() {
    layoutFrame = 0;
    if (!settings.enabled) return;
    if (hoverAnchor && hoverBar && hoverBar.target) {
      if (!hoverAnchor.isConnected) {
        hideHover();
      } else {
        const rect = hoverAnchor.getBoundingClientRect();
        const offscreen =
          rect.bottom < 0 ||
          rect.top > document.documentElement.clientHeight ||
          rect.right < 0 ||
          rect.left > document.documentElement.clientWidth;
        if (offscreen) {
          hideHover();
        } else {
          const target = targetFromAnchor(hoverAnchor);
          if (target) {
            hoverBar.target = target;
            hoverBar.el.dataset.videoId = target.videoId;
          }
          place(hoverBar, rect, THUMB_INSET, true);
          hoverBar.el.dataset.show = "1";
        }
      }
    }
    refreshWatch();
    if (settings.visibility === "always") queueAlways();
  }

  function watchLayout() {
    window.addEventListener("scroll", queueLayout, { capture: true, passive: true });
    window.addEventListener("resize", queueLayout, { passive: true });
  }

  function watchElement() {
    if (pageObserver) return;
    const isOurs = (node) =>
      node.id === LAYER_ID ||
      node.classList.contains("yoink-bar") ||
      !!node.closest(`#${LAYER_ID}`);
    pageObserver = new MutationObserver((records) => {
      if (!settings.enabled || settings.visibility !== "always") return;
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && !isOurs(node)) {
            queueAlways();
            return;
          }
        }
        for (const node of record.removedNodes) {
          if (node instanceof Element && !isOurs(node)) {
            queueAlways();
            return;
          }
        }
      }
    });
  }

  function syncObserver() {
    if (settings.enabled && settings.visibility === "always") {
      if (!pageObserver) watchElement();
      pageObserver.observe(document.documentElement, { childList: true, subtree: true });
      queueAlways();
    } else if (pageObserver) {
      pageObserver.disconnect();
      clearAlways();
    }
  }

  /* --------------------------------------------------------------- settings */

  function applySettings() {
    const root = document.documentElement;
    root.classList.toggle("yoink-enabled", settings.enabled);
    root.classList.toggle("yoink-ytdlp-on", !!settings.ytdlp);
    syncObserver();
    if (!settings.enabled) {
      hideHover();
      if (watchBar) hideBar(watchBar);
      clearAlways();
      if (dockObserver) dockObserver.disconnect();
      dockEls = [];
      cancelWatchRetry();
      focusBar = null;
      focusAnchor = null;
      return;
    }
    if (settings.visibility !== "hover") hideHover();
    refreshWatch();
    if (settings.visibility === "always") renderAlways();
    queueLayout();
  }

  /* ------------------------------------------------------------------- init */

  function visibleButtons(bar) {
    return [...bar.el.querySelectorAll(".yoink-act")].filter((b) => b.offsetParent !== null);
  }

  let suppressFocusShow = false;
  let focusBar = null;
  let focusAnchor = null;

  function returnFocus(anchor) {
    suppressFocusShow = true;
    hideHover();
    focusBar = null;
    focusAnchor = null;
    if (anchor && anchor.isConnected) anchor.focus();
    window.setTimeout(() => {
      suppressFocusShow = false;
    }, 0);
  }

  function onKeyDown(event) {
    const active = document.activeElement;
    if (event.key === "Escape") {
      if (active instanceof Element && active.closest(`#${LAYER_ID}`) && focusAnchor) {
        event.preventDefault();
        event.stopPropagation();
        returnFocus(focusAnchor);
      }
      return;
    }
    if (event.key !== "Tab") return;
    if (!focusBar || focusBar.el.dataset.show !== "1") return;
    if (focusAnchor && active === focusAnchor && !event.shiftKey) {
      const first = visibleButtons(focusBar)[0];
      if (first) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (!(active instanceof Element) || !active.closest(`#${LAYER_ID}`)) return;
    const buttons = visibleButtons(focusBar);
    const index = buttons.indexOf(active);
    if (index < 0) return;
    if (!event.shiftKey && index === buttons.length - 1) {
      if (!focusAnchor) return;
      event.preventDefault();
      returnFocus(focusAnchor);
      return;
    }
    if (event.shiftKey && index === 0) {
      if (!focusAnchor) return;
      event.preventDefault();
      returnFocus(focusAnchor);
      return;
    }
    event.preventDefault();
    if (!event.shiftKey) buttons[index + 1].focus();
    else buttons[index - 1].focus();
  }

  function onFocusIn(event) {
    const el = event.target;
    if (!(el instanceof Element)) return;
    if (suppressFocusShow) {
      suppressFocusShow = false;
      return;
    }
    if (!settings.enabled) return;
    const barEl = el.closest(`#${LAYER_ID}`);
    if (barEl) {
      cancelHide();
      const owner = el.closest(".yoink-bar");
      if (owner && owner._yoinkBar) {
        focusBar = owner._yoinkBar;
        if (focusBar === watchBar) focusAnchor = null;
      }
      return;
    }
    const anchor = el.closest(ANCHOR_SELECTOR);
    if (!anchor || !isThumbnail(anchor)) return;
    if (settings.visibility === "always") {
      const bar = alwaysBars.get(anchor);
      if (bar) {
        cancelHide();
        focusBar = bar;
        focusAnchor = anchor;
        return;
      }
    }
    if (settings.visibility !== "hover") return;
    showHoverFor(anchor);
    focusBar = hoverBar;
    focusAnchor = anchor;
  }

  function onFocusOut() {
    window.setTimeout(() => {
      const active = document.activeElement;
      if (active && active.closest(`#${LAYER_ID}`)) return;
      if (active && active.closest(ANCHOR_SELECTOR) && isThumbnail(active)) return;
      focusBar = null;
      focusAnchor = null;
      scheduleHide();
    }, 0);
  }

  function init() {
    chrome.storage.sync.get(settings, (stored) => {
      Object.assign(settings, stored);
      ensureLayer();
      applySettings();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      for (const [key, { newValue }] of Object.entries(changes)) {
        if (key in settings) settings[key] = newValue;
      }
      applySettings();
    });

    document.addEventListener("pointermove", onPointerMove, { capture: true, passive: true });
    document.addEventListener("pointerdown", (event) => {
      if (!(event.target instanceof Element) || !event.target.closest(`#${LAYER_ID}`)) scheduleHide();
    }, true);
    window.addEventListener("pointerout", (event) => {
      if (!event.relatedTarget) scheduleHide();
    }, true);
    document.addEventListener("focusin", onFocusIn, true);
    document.addEventListener("focusout", onFocusOut, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("yt-navigate-finish", onNavigate, true);
    window.addEventListener("yt-player-updated", onNavigate, true);
    window.addEventListener("yt-page-data-updated", onNavigate, true);
    window.addEventListener("popstate", onNavigate, true);
    document.addEventListener("fullscreenchange", () => {
      const host = document.fullscreenElement || document.documentElement;
      if (layer && layer.parentNode !== host) host.appendChild(layer);
      if (toastEl && toastEl.parentNode !== host) host.appendChild(toastEl);
      queueLayout();
    });
    watchLayout();
    refreshWatch();
  }

  init();
})();
