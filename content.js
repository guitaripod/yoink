(() => {
  "use strict";

  const HOST_CLASS = "ytts-host";
  const BAR_FLAG = "yttsBar";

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
  };

  const ACTIONS = [
    { key: "download", icon: "download", label: "Save image…" },
    { key: "copy", icon: "copy", label: "Copy image" },
    { key: "link", icon: "link", label: "Copy image link" },
    { key: "open", icon: "open", label: "Open full size" },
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

  function filenameFor(videoId, title) {
    const clean = title
      .replace(/[\\/:*?"<>| -]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 90);
    const base = clean ? `${clean} [${videoId}]` : `youtube-${videoId}`;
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
    button.querySelector(".ytts-ic").innerHTML = ICONS[name];
  }

  function flash(button, kind) {
    button.dataset.flash = kind;
    setIcon(button, kind === "saved" ? "check" : "error");
    window.clearTimeout(button._yttsTimer);
    button._yttsTimer = window.setTimeout(() => {
      delete button.dataset.flash;
      setIcon(button, button.dataset.icon);
    }, 1500);
  }

  function setLoading(button, on) {
    if (on) button.dataset.loading = "1";
    else delete button.dataset.loading;
  }

  function fail(button, where, error) {
    console.warn(`[YT Thumbnail Saver] ${where} failed:`, error);
    flash(button, "error");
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

  const HANDLERS = {
    download: doDownload,
    copy: doCopyImage,
    link: doCopyLink,
    open: doOpen,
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
    button.className = "ytts-act";
    button.dataset.icon = action.icon;
    button.title = action.label;
    button.setAttribute("aria-label", action.label);
    button.innerHTML = `<span class="ytts-ic">${ICONS[action.icon]}</span>`;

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
    if (host.querySelector(":scope > .ytts-bar")) return;
    host.classList.add(HOST_CLASS);

    const bar = document.createElement("div");
    bar.className = "ytts-bar";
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
    root.classList.toggle("ytts-enabled", settings.enabled);
    root.classList.toggle("ytts-always", settings.visibility === "always");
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
