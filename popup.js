const DEFAULTS = {
  enabled: true,
  visibility: "hover",
  resolution: "auto",
  askLocation: true,
  ytdlp: true,
  quality: "1080",
  xReady: false,
  clipDir: "",
};

const panel = document.querySelector(".panel");
const foot = document.querySelector(".foot");
const enabledInput = document.getElementById("enabled");
const askLocationInput = document.getElementById("askLocation");
const ytdlpInput = document.getElementById("ytdlp");
const resolutionSelect = document.getElementById("resolution");
const segmentedOpts = Array.from(document.querySelectorAll(".segmented__opt"));

const ytdlpCard = document.getElementById("ytdlpCard");
const ytdlpStatus = document.getElementById("ytdlpStatus");
const ytdlpSetup = document.getElementById("ytdlpSetup");
const ytdlpQualityRow = document.getElementById("ytdlpQualityRow");
const qualitySelect = document.getElementById("quality");
const xReadyRow = document.getElementById("xReadyRow");
const xReadyInput = document.getElementById("xReady");
const xReadyNote = document.getElementById("xReadyNote");
const clipDirRow = document.getElementById("clipDirRow");
const clipDirInput = document.getElementById("clipDir");

function reflect(settings) {
  enabledInput.checked = settings.enabled;
  askLocationInput.checked = settings.askLocation;
  ytdlpInput.checked = settings.ytdlp;
  resolutionSelect.value = settings.resolution;
  qualitySelect.value = settings.quality;
  xReadyInput.checked = settings.xReady;
  clipDirInput.value = settings.clipDir;
  panel.toggleAttribute("data-off", !settings.enabled);
  ytdlpCard.hidden = !settings.ytdlp;
  ytdlpQualityRow.hidden = !settings.ytdlp;
  xReadyRow.hidden = !settings.ytdlp;
  clipDirRow.hidden = !settings.ytdlp || !settings.xReady;
  xReadyNote.textContent =
    settings.quality === "audio"
      ? "Audio-only downloads skip the X-ready pass — pick a video quality to use it."
      : "Every clip is converted to what x.com actually ingests — H.264 / AAC, faststart, up to 4K60. Already-compliant downloads are stream-copied.";
  segmentedOpts.forEach((opt) => {
    opt.setAttribute("role", "radio");
    opt.setAttribute(
      "aria-checked",
      String(opt.dataset.value === settings[opt.dataset.field])
    );
  });
  foot.innerHTML = settings.askLocation
    ? "You'll choose the location for each save"
    : 'Saved to <span class="foot__path">Downloads / YouTube Thumbnails</span>';
}

function save(patch) {
  chrome.storage.sync.set(patch);
}

/** Reflects the shared helper status into the popup's status strip. */
function renderYtdlp(status) {
  let state = "error";
  let label = "Helper not set up";
  if (status && status.ready) {
    state = "ready";
    label = status.ffmpeg === false ? `yt-dlp ready · no ffmpeg` : `yt-dlp ${status.ytdlp} ready`;
  } else if (status && status.connected) {
    state = "partial";
    label = "Install yt-dlp to finish";
  } else if (status && status.code === "forbidden") {
    label = "Helper access refused";
  } else if (!status) {
    label = "Couldn't check helper";
  }
  ytdlpCard.dataset.state = state;
  ytdlpStatus.textContent = label;
  ytdlpSetup.textContent = status && status.ready ? "Re-check" : "Set up";
}

function pingYtdlp() {
  if (ytdlpInput.checked === false) return;
  ytdlpCard.dataset.state = "checking";
  ytdlpStatus.textContent = "Checking helper…";
  chrome.runtime.sendMessage({ type: "ytdlpPing" }, (status) => {
    renderYtdlp(chrome.runtime.lastError ? null : status);
  });
}

ytdlpSetup.addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("setup.html") });
  window.close();
});

chrome.storage.local.get("ytdlpStatus", ({ ytdlpStatus }) => {
  if (ytdlpStatus) renderYtdlp(ytdlpStatus);
});

chrome.storage.sync.get(DEFAULTS, (stored) => {
  const settings = { ...DEFAULTS, ...stored };
  reflect(settings);
  pingYtdlp();

  enabledInput.addEventListener("change", () => {
    settings.enabled = enabledInput.checked;
    reflect(settings);
    save({ enabled: settings.enabled });
  });

  askLocationInput.addEventListener("change", () => {
    settings.askLocation = askLocationInput.checked;
    reflect(settings);
    save({ askLocation: settings.askLocation });
  });

  ytdlpInput.addEventListener("change", () => {
    settings.ytdlp = ytdlpInput.checked;
    reflect(settings);
    save({ ytdlp: settings.ytdlp });
    pingYtdlp();
  });

  resolutionSelect.addEventListener("change", () => {
    settings.resolution = resolutionSelect.value;
    save({ resolution: settings.resolution });
  });

  qualitySelect.addEventListener("change", () => {
    settings.quality = qualitySelect.value;
    reflect(settings);
    save({ quality: settings.quality });
  });

  xReadyInput.addEventListener("change", () => {
    settings.xReady = xReadyInput.checked;
    reflect(settings);
    save({ xReady: settings.xReady });
  });

  clipDirInput.addEventListener("change", () => {
    settings.clipDir = clipDirInput.value.trim();
    clipDirInput.value = settings.clipDir;
    save({ clipDir: settings.clipDir });
  });

  segmentedOpts.forEach((opt) => {
    opt.addEventListener("click", () => {
      const { field, value } = opt.dataset;
      settings[field] = value;
      reflect(settings);
      save({ [field]: value });
    });
  });
});
