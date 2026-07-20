const DEFAULTS = {
  enabled: true,
  visibility: "hover",
  resolution: "auto",
  askLocation: true,
};

const panel = document.querySelector(".panel");
const foot = document.querySelector(".foot");
const enabledInput = document.getElementById("enabled");
const askLocationInput = document.getElementById("askLocation");
const resolutionSelect = document.getElementById("resolution");
const segmentedOpts = Array.from(document.querySelectorAll(".segmented__opt"));

function reflect(settings) {
  enabledInput.checked = settings.enabled;
  askLocationInput.checked = settings.askLocation;
  resolutionSelect.value = settings.resolution;
  panel.toggleAttribute("data-off", !settings.enabled);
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

chrome.storage.sync.get(DEFAULTS, (stored) => {
  const settings = { ...DEFAULTS, ...stored };
  reflect(settings);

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

  resolutionSelect.addEventListener("change", () => {
    settings.resolution = resolutionSelect.value;
    save({ resolution: settings.resolution });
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
