const NATIVE_HOST = "com.guitaripod.yoink";

/**
 * Maps a chrome.runtime.lastError from a native-messaging call to a stable
 * code the UI can branch on. The host itself never having been registered and
 * the browser refusing the origin are the two cases worth distinguishing.
 */
function classifyNativeError(message) {
  const text = String(message || "");
  if (/not found|no such native/i.test(text)) return "host_missing";
  if (/forbidden/i.test(text)) return "forbidden";
  if (/exited|crash|closed/i.test(text)) return "host_crashed";
  return "host_error";
}

function sendNative(payload) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendNativeMessage(NATIVE_HOST, payload, (response) => {
        const error = chrome.runtime.lastError;
        if (error) {
          resolve({ connected: false, code: classifyNativeError(error.message), error: error.message });
        } else {
          resolve({ connected: true, response: response || {} });
        }
      });
    } catch (error) {
      resolve({ connected: false, code: "host_error", error: String(error) });
    }
  });
}

/**
 * Derives the shared status object (is the helper reachable, is yt-dlp
 * present) and caches it so the popup, setup page, and every content script
 * reflect the same truth via a storage.local change event.
 */
async function refreshYtdlpStatus() {
  const result = await sendNative({ type: "ping" });
  let status;
  if (!result.connected) {
    status = { ready: false, connected: false, ytdlp: null, code: result.code, error: result.error };
  } else {
    const version = result.response.ytdlp || null;
    status = {
      ready: !!version,
      connected: true,
      ytdlp: version,
      ffmpeg: result.response.ffmpeg ?? null,
      ffprobe: result.response.ffprobe ?? null,
      clipTool: result.response.clipTool || null,
      code: version ? "ok" : "ytdlp_missing",
      error: null,
      hostVersion: result.response.hostVersion || null,
    };
  }
  status.checkedAt = Date.now();
  await chrome.storage.local.set({ ytdlpStatus: status });
  return status;
}

function cacheDisconnect(code, error) {
  chrome.storage.local.set({
    ytdlpStatus: { ready: false, connected: false, ytdlp: null, code, error, checkedAt: Date.now() },
  });
}

/**
 * Relays a live video download between a content-script port and the native
 * helper's port, so yt-dlp progress streams straight through to the toolbar.
 * Disconnecting the client port aborts the download (the helper stops yt-dlp).
 */
function relayDownload(client) {
  let native = null;
  let clientClosed = false;
  const postToClient = (message) => {
    if (clientClosed) return;
    try {
      client.postMessage(message);
    } catch (_) {
      clientClosed = true;
    }
  };
  client.onMessage.addListener((request) => {
    if (native || !request || request.type !== "start") return;
    try {
      native = chrome.runtime.connectNative(NATIVE_HOST);
    } catch (error) {
      postToClient({ type: "error", code: "host_error", error: String(error) });
      return;
    }
    native.onMessage.addListener((message) => {
      postToClient(message);
      if (message.code === "ytdlp_missing") refreshYtdlpStatus();
    });
    native.onDisconnect.addListener(() => {
      const error = chrome.runtime.lastError;
      const code = error ? classifyNativeError(error.message) : "host_crashed";
      if (error) cacheDisconnect(code, error.message);
      postToClient({ type: "error", code, error: error ? error.message : "Helper disconnected" });
    });
    native.postMessage({
      type: "download",
      videoId: request.videoId,
      saveAs: request.saveAs,
      quality: request.quality,
      xReady: request.xReady,
      clipDir: request.clipDir,
    });
  });
  client.onDisconnect.addListener(() => {
    clientClosed = true;
    if (native) {
      try {
        native.disconnect();
      } catch (_) {
        /* already gone */
      }
    }
  });
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name === "ytdlpDownload") relayDownload(port);
});

function bufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Fetches an image from the service worker rather than the content script, so
 * the request is exempt from the host page's Content-Security-Policy connect-src.
 */
async function fetchImageAsBase64(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error("HTTP " + response.status);
  const buffer = await response.arrayBuffer();
  return {
    data: bufferToBase64(buffer),
    mime: response.headers.get("content-type") || "image/jpeg",
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return;

  if (message.type === "fetchImage") {
    fetchImageAsBase64(message.url)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: String(error) }));
    return true;
  }

  if (message.type === "download") {
    chrome.downloads.download(
      {
        url: message.url,
        filename: message.filename,
        saveAs: message.saveAs !== false,
      },
      (downloadId) => {
        const error = chrome.runtime.lastError;
        const canceled = !!error && /cancel/i.test(error.message || "");
        sendResponse({
          ok: !error && typeof downloadId === "number",
          id: downloadId,
          canceled,
          error: error ? error.message : undefined,
        });
      }
    );
    return true;
  }

  if (message.type === "open") {
    chrome.tabs.create({ url: message.url }, () => {
      const error = chrome.runtime.lastError;
      sendResponse({ ok: !error, error: error ? error.message : undefined });
    });
    return true;
  }

  if (message.type === "openSetup") {
    chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") }, () => {
      sendResponse({ ok: !chrome.runtime.lastError });
    });
    return true;
  }

  if (message.type === "ytdlpPing") {
    refreshYtdlpStatus().then((status) => sendResponse(status));
    return true;
  }

  if (message.type === "ytdlpReveal") {
    sendNative({ type: "reveal", path: message.path }).then((result) =>
      sendResponse(result.connected ? result.response : { ok: false, error: result.error })
    );
    return true;
  }
});
