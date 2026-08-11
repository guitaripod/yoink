(() => {
  "use strict";

  const HOST_CLASS = "yoink-host";
  const BAR_FLAG = "yoinkBar";

  const CANDIDATE_SELECTOR = [
    'a[href*="watch?v="]',
    'a[href*="/shorts/"]',
    'a[href*="/embed/"]',
  ].join(",");
  const VIDEO_HREF_RE = /(?:watch\?v=|\/shorts\/|\/embed\/)([\w-]{11})/;

  const settings = {
    enabled: true,
    visibility: "hover",
    resolution: "auto",
    askLocation: true,
    ytdlp: true,
    quality: "1080",
    xReady: false,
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

  function idOf(anchor) {
    return extractVideoId(anchor.getAttribute("href") || anchor.href);
  }

  /* -------------------------------------------------------------- thumbnails */

  function isThumbnailLink(anchor) {
    const href = anchor.getAttribute("href") || anchor.href;
    if (!href || !VIDEO_HREF_RE.test(href)) return false;
    return !!anchor.querySelector("img, yt-image, .yt-core-image, ytd-thumbnail");
  }

  /** The thumbnail box that contains both the static image and the hover preview. */
  function hostFor(anchor) {
    return anchor.closest("ytd-thumbnail, yt-thumbnail-view-model") || anchor;
  }

  /**
   * True when a toolbar already covers this thumbnail's region — either inside
   * this host, or in an enclosing thumbnail. On re-hover YouTube mounts a cached
   * inline-player thumbnail *inside* the grid thumbnail; without this it would
   * get its own bar and both would reveal on hover, showing the toolbar twice.
   */
  function barNearby(host) {
    if (host.querySelector(".yoink-bar")) return true;
    const outer =
      host.parentElement &&
      host.parentElement.closest("ytd-thumbnail, yt-thumbnail-view-model");
    return !!(outer && outer.querySelector(".yoink-bar"));
  }

  function titleFor(anchor) {
    const scope =
      anchor.closest(
        "ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, ytd-playlist-video-renderer, yt-lockup-view-model, ytd-rich-grid-media"
      ) || anchor.parentElement;
    const el = scope
      ? scope.querySelector(
          "#video-title, a#video-title-link, .yt-lockup-metadata-view-model-wiz__title, h3 a"
        )
      : null;
    const raw =
      (el && (el.getAttribute("title") || el.textContent)) ||
      anchor.getAttribute("aria-label") ||
      anchor.getAttribute("title") ||
      "";
    return raw.trim();
  }

  function baseNameFor(videoId, title) {
    const clean = title
      .replace(/[\\/:*?"<>| -]+/g, " ")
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
    if (settings.resolution !== "auto") return `${base}${settings.resolution}.jpg`;
    for (const name of ["maxresdefault", "sddefault", "hqdefault"]) {
      if (await probe(`${base}${name}.jpg`)) return `${base}${name}.jpg`;
    }
    return `${base}hqdefault.jpg`;
  }

  async function resolveUrl(anchor) {
    const id = idOf(anchor);
    if (!id) throw new Error("No video id");
    return bestThumbnailUrl(id);
  }

  function base64ToBlob(base64, mime) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime || "image/jpeg" });
  }

  /** Fetch the JPEG (via the background, to dodge page CSP) and re-encode as a
   *  PNG blob — the only image type Chrome's clipboard accepts on write. */
  async function pngBlobFor(anchor) {
    const url = await resolveUrl(anchor);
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
    }
  }

  function ensureToastEl() {
    if (toastEl && toastEl.isConnected) return toastEl;
    toastEl = document.createElement("div");
    toastEl.className = "yoink-toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    (document.body || document.documentElement).appendChild(toastEl);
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

    void toastEl.offsetWidth;
    toastEl.dataset.show = "1";
  }

  function openSetup() {
    chrome.runtime.sendMessage({ type: "openSetup" });
  }

  function truncate(text, max = 140) {
    const s = String(text || "").trim();
    return s.length > max ? `${s.slice(0, max - 1)}…` : s;
  }

  /* ----------------------------------------------------------------- actions */

  async function doDownload(anchor, button) {
    setLoading(button, true);
    try {
      const id = idOf(anchor);
      if (!id) throw new Error("No video id");
      const url = await bestThumbnailUrl(id);
      const response = await chrome.runtime.sendMessage({
        type: "download",
        url,
        filename: filenameFor(id, titleFor(anchor)),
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
  function doCopyImage(anchor, button) {
    if (!window.ClipboardItem || !navigator.clipboard) {
      flash(button, "error");
      return;
    }
    setLoading(button, true);
    navigator.clipboard
      .write([new ClipboardItem({ "image/png": pngBlobFor(anchor) })])
      .then(() => flash(button, "saved"))
      .catch((e) => fail(button, "copy image", e))
      .finally(() => setLoading(button, false));
  }

  function doCopyLink(anchor, button) {
    setLoading(button, true);
    const asText = resolveUrl(anchor).then(
      (url) => new Blob([url], { type: "text/plain" })
    );
    navigator.clipboard
      .write([new ClipboardItem({ "text/plain": asText })])
      .then(() => flash(button, "saved"))
      .catch((e) => fail(button, "copy link", e))
      .finally(() => setLoading(button, false));
  }

  async function doOpen(anchor, button) {
    setLoading(button, true);
    try {
      const url = await resolveUrl(anchor);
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
    } else if (!code || /^host_/.test(code) || code === "forbidden") {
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

  function doYtDlp(anchor, button) {
    const id = idOf(anchor);
    if (!id) {
      fail(button, "yt-dlp", new Error("No video id"));
      return;
    }
    const title = titleFor(anchor);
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
          title,
          onCancel: cancel,
        });
      } else if (m.type === "done" && m.ok) {
        finish(() => {
          flash(button, "saved");
          const quality = m.audio ? "audio" : m.height ? `${m.height}p` : "";
          const badge = m.xReady ? " · X-ready" : "";
          const reveal = () => chrome.runtime.sendMessage({ type: "ytdlpReveal", path: m.path });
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
    port.postMessage({
      type: "start",
      videoId: id,
      saveAs: settings.askLocation,
      quality: settings.quality,
      xReady: settings.xReady,
      clipDir: settings.xReady ? settings.clipDir : "",
    });
  }

  const HANDLERS = {
    download: doDownload,
    copy: doCopyImage,
    link: doCopyLink,
    open: doOpen,
    ytdlp: doYtDlp,
  };

  function dispatch(key, anchor, button) {
    if (button.dataset.loading) return;
    const handler = HANDLERS[key];
    if (handler) handler(anchor, button);
  }

  /* --------------------------------------------------------------- injection */

  function makeButton(action, anchor) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = action.optional ? "yoink-act yoink-act--opt" : "yoink-act";
    button.dataset.icon = action.icon;
    button.title = action.label;
    button.setAttribute("aria-label", action.label);
    button.innerHTML = `<span class="yoink-ic">${ICONS[action.icon]}</span>`;

    ["mousedown", "mouseup", "pointerdown", "auxclick", "click"].forEach((evt) => {
      button.addEventListener(
        evt,
        (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (evt === "click") dispatch(action.key, anchor, button);
        },
        true
      );
    });
    return button;
  }

  function attachBar(anchor) {
    if (anchor[BAR_FLAG]) return;
    if (!isThumbnailLink(anchor)) return;
    anchor[BAR_FLAG] = true;

    const host = hostFor(anchor);
    if (barNearby(host)) return;
    host.classList.add(HOST_CLASS);

    const bar = document.createElement("div");
    bar.className = "yoink-bar";
    bar.setAttribute("role", "group");
    bar.setAttribute("aria-label", "Thumbnail actions");
    for (const action of ACTIONS) bar.appendChild(makeButton(action, anchor));

    host.appendChild(bar);
  }

  function scan() {
    if (!settings.enabled) return;
    document.querySelectorAll(CANDIDATE_SELECTOR).forEach(attachBar);
  }

  let scanQueued = false;
  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    window.requestAnimationFrame(() => {
      scanQueued = false;
      scan();
    });
  }

  function applySettings() {
    const root = document.documentElement;
    root.classList.toggle("yoink-enabled", settings.enabled);
    root.classList.toggle("yoink-always", settings.visibility === "always");
    root.classList.toggle("yoink-ytdlp-on", !!settings.ytdlp);
    if (settings.enabled) queueScan();
  }

  function init() {
    chrome.storage.sync.get(settings, (stored) => {
      Object.assign(settings, stored);
      applySettings();
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      for (const [key, { newValue }] of Object.entries(changes)) {
        if (key in settings) settings[key] = newValue;
      }
      applySettings();
    });

    new MutationObserver(queueScan).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
    window.addEventListener("yt-navigate-finish", queueScan, true);

    queueScan();
  }

  init();
})();
