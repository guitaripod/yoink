const statusEl = document.getElementById("status");
const statusLabel = document.getElementById("statusLabel");
const statusDetail = document.getElementById("statusDetail");
const recheckBtn = document.getElementById("recheck");

function detectOs() {
  const ua = navigator.userAgent;
  if (/Windows/i.test(ua)) return "win";
  if (/Mac/i.test(ua)) return "mac";
  return "linux";
}

function selectOs(os) {
  document.querySelectorAll(".os__tab").forEach((tab) => {
    tab.setAttribute("aria-selected", String(tab.dataset.os === os));
  });
  document.querySelectorAll(".cmd[data-os]").forEach((cmd) => {
    cmd.hidden = cmd.dataset.os !== os;
  });
}

document.querySelectorAll(".os__tab").forEach((tab) => {
  tab.addEventListener("click", () => selectOs(tab.dataset.os));
});
selectOs(detectOs());

document.querySelectorAll(".copy").forEach((button) => {
  button.addEventListener("click", async () => {
    const text = button.parentElement.querySelector("code").textContent.split("#")[0].trim();
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
      button.dataset.copied = "1";
      setTimeout(() => {
        button.textContent = "Copy";
        delete button.dataset.copied;
      }, 1600);
    } catch (_) {
      /* clipboard blocked; ignore */
    }
  });
});

function setStep(id, state, badgeLabel) {
  const li = document.getElementById(id);
  li.dataset.state = state;
  const badge = li.querySelector("[data-badge]");
  badge.dataset.state = state;
  badge.textContent = badgeLabel;
}

/**
 * Reflects the live status onto each step so nobody is told to install what
 * they already have: yt-dlp is marked Installed / Required / If-needed, and
 * registration + restart flip to Done once the helper answers.
 */
function renderSteps(status) {
  const connected = !!(status && status.connected);
  const hasYtdlp = !!(status && status.ytdlp);
  const ready = !!(status && status.ready);
  const note = document.getElementById("ytdlpNote");

  if (hasYtdlp) {
    setStep("step-ytdlp", "done", "Installed");
    note.innerHTML = `Detected on your system (yt-dlp ${status.ytdlp}) — <strong>skip this step</strong>.`;
  } else if (connected) {
    setStep("step-ytdlp", "todo", "Required");
    note.innerHTML = "Not found on your PATH — install it below, then Re-check.";
  } else {
    setStep("step-ytdlp", "optional", "If needed");
    note.innerHTML =
      "Only if you don't already have it — check with <code>command -v yt-dlp</code> (Windows: <code>where yt-dlp</code>).";
  }

  if (connected) {
    setStep("step-register", "done", "Registered");
  } else if (status && status.code === "forbidden") {
    setStep("step-register", "error", "Re-run");
  } else {
    setStep("step-register", "todo", "To do");
  }

  setStep("step-restart", connected ? "done" : "todo", connected ? "Done" : "After step 2");
  setStep("step-done", ready ? "done" : "optional", ready ? "Ready" : "Almost");
}

/**
 * Translates the shared status object into the visible state, label, and the
 * one line of guidance that best moves the user forward.
 */
function renderStatus(status) {
  let state = "error";
  let label = "Couldn't check";
  let detail = "Something went wrong — try Re-check.";

  if (status && status.ready) {
    state = "ready";
    label = "Ready to go";
    const clip = status.clipTool
      ? ` X-ready clips go through your ${status.clipTool}.`
      : " X-ready clips use the built-in ffmpeg pass.";
    detail =
      status.ffmpeg === false
        ? `yt-dlp ${status.ytdlp} is ready, but ffmpeg wasn't found — downloads cap around 720p and X-ready clips can't be made. Install ffmpeg for 1080p/4K.`
        : `yt-dlp ${status.ytdlp} detected. The Download video button is live.${clip}`;
  } else if (status && status.connected) {
    state = "partial";
    label = "Helper installed — yt-dlp not found";
    detail = "Finish step 1 to install yt-dlp, then click Re-check.";
  } else if (status && status.code === "forbidden") {
    state = "error";
    label = "Browser refused the helper";
    detail = "Re-run the installer (step 2), then fully restart your browser.";
  } else if (status && status.code === "host_missing") {
    state = "missing";
    label = "Helper not registered yet";
    detail = "Work through the steps below, then click Re-check.";
  } else if (status) {
    state = "error";
    label = "Helper error";
    detail = status.error || "The native helper returned an error.";
  }

  statusEl.dataset.state = state;
  statusLabel.textContent = label;
  statusDetail.textContent = detail;
  renderSteps(status);
}

function check() {
  statusEl.dataset.state = "checking";
  statusLabel.textContent = "Checking…";
  statusDetail.textContent = "Talking to the native helper.";
  recheckBtn.disabled = true;
  chrome.runtime.sendMessage({ type: "ytdlpPing" }, (status) => {
    recheckBtn.disabled = false;
    renderStatus(chrome.runtime.lastError ? null : status);
  });
}

recheckBtn.addEventListener("click", check);
check();
