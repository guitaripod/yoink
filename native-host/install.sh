#!/usr/bin/env bash
#
# Registers the Yoink native messaging host with every
# Chromium-based browser found on this machine (Linux + macOS). Re-runnable
# and idempotent. Pass --uninstall to remove it again.
#
set -euo pipefail

HOST_NAME="com.guitaripod.yoink"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd -P)"
HOST_SCRIPT="$SCRIPT_DIR/yoink_host.py"
TEMPLATE="$SCRIPT_DIR/$HOST_NAME.json"

info()  { printf '  %s\n' "$*"; }
ok()    { printf '  \033[32m✓\033[0m %s\n' "$*"; }
warn()  { printf '  \033[33m!\033[0m %s\n' "$*"; }

target_dirs() {
  if [[ "$(uname -s)" == "Darwin" ]]; then
    local base="$HOME/Library/Application Support"
    cat <<EOF
$base/Google/Chrome/NativeMessagingHosts
$base/Google/Chrome Beta/NativeMessagingHosts
$base/Google/Chrome Canary/NativeMessagingHosts
$base/Chromium/NativeMessagingHosts
$base/Microsoft Edge/NativeMessagingHosts
$base/BraveSoftware/Brave-Browser/NativeMessagingHosts
$base/Vivaldi/NativeMessagingHosts
EOF
  else
    local base="$HOME/.config"
    cat <<EOF
$base/google-chrome/NativeMessagingHosts
$base/google-chrome-beta/NativeMessagingHosts
$base/chromium/NativeMessagingHosts
$base/microsoft-edge/NativeMessagingHosts
$base/BraveSoftware/Brave-Browser/NativeMessagingHosts
$base/vivaldi/NativeMessagingHosts
EOF
  fi
}

uninstall() {
  echo "Removing Yoink native host…"
  local removed=0
  while IFS= read -r dir; do
    local manifest="$dir/$HOST_NAME.json"
    if [[ -f "$manifest" ]]; then
      rm -f "$manifest"
      ok "removed from ${dir%/NativeMessagingHosts}"
      removed=1
    fi
  done < <(target_dirs)
  [[ "$removed" == 1 ]] || warn "nothing was installed"
  echo "Done."
}

install() {
  echo "Installing Yoink native host…"

  if ! command -v python3 >/dev/null 2>&1; then
    warn "python3 is required but was not found on PATH."
    exit 1
  fi
  chmod +x "$HOST_SCRIPT"

  if command -v yt-dlp >/dev/null 2>&1; then
    ok "yt-dlp found: $(yt-dlp --version 2>/dev/null || echo '?')"
  else
    warn "yt-dlp is NOT on PATH yet — install it, e.g.:"
    info "pipx install yt-dlp   (or)   brew install yt-dlp   (or)   pip install -U yt-dlp"
  fi

  local escaped manifest_body
  escaped="$(printf '%s' "$HOST_SCRIPT" | sed -e 's/[&|\\]/\\&/g')"
  manifest_body="$(sed "s|__HOST_PATH__|$escaped|" "$TEMPLATE")"

  local installed=0
  while IFS= read -r dir; do
    local parent="${dir%/NativeMessagingHosts}"
    [[ -d "$parent" ]] || continue
    mkdir -p "$dir"
    printf '%s\n' "$manifest_body" > "$dir/$HOST_NAME.json"
    ok "registered for ${parent##*/}"
    installed=1
  done < <(target_dirs)

  if [[ "$installed" == 0 ]]; then
    warn "No Chromium-based browser profile directory was found."
    info "Registering for Chrome anyway; adjust the path if you use another browser."
    local fallback
    if [[ "$(uname -s)" == "Darwin" ]]; then
      fallback="$HOME/Library/Application Support/Google/Chrome/NativeMessagingHosts"
    else
      fallback="$HOME/.config/google-chrome/NativeMessagingHosts"
    fi
    mkdir -p "$fallback"
    printf '%s\n' "$manifest_body" > "$fallback/$HOST_NAME.json"
    ok "registered at $fallback"
  fi

  echo
  ok "Native host installed. Fully quit and reopen your browser, then click the"
  info "\"Best quality\" button on any thumbnail (or re-check from the extension popup)."
}

if [[ "${1:-}" == "--uninstall" || "${1:-}" == "-u" ]]; then
  uninstall
else
  install
fi
