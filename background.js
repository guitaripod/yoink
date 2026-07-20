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
});
