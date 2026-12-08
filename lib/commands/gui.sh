#!/usr/bin/env bash
set -euo pipefail

# Open Plume Desktop Control Center or its embedded Local Web UI (http://127.0.0.1:<port>/).

plume_gui_usage() {
  cat <<'EOF'
Usage: plumectl gui [options]
       plumectl open [options]

Open the native Plume Desktop Control Center, or open the embedded Web UI
hosted by the Local API server (default http://127.0.0.1:4177/) in your browser.

Options:
  --web             Open the browser Web UI (http://127.0.0.1:<port>/) directly
  --port <port>     Override the Local API / Web UI port (default: PLUME_API_PORT or 4177)
  --dry-run         Print the resolved launch target without opening anything
  --json            Emit machine-readable JSON output
  -h, --help        Show this help
EOF
}

plume_gui_json_escape() {
  local s="${1:-}"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/}"
  s="${s//$'\t'/\\t}"
  printf '%s' "${s}"
}

cmd_gui() {
  local force_web="false"
  local dry_run="false"
  local json_out="false"
  local port="${PLUME_API_PORT:-4177}"

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    json_out="true"
  fi

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --web)
        force_web="true"
        ;;
      --port)
        shift || true
        if [[ $# -eq 0 ]]; then
          plume_err "Missing value for --port"
          return 2
        fi
        port="$1"
        ;;
      --port=*)
        port="${1#*=}"
        ;;
      --dry-run)
        dry_run="true"
        ;;
      --json)
        json_out="true"
        ;;
      -h|--help)
        plume_gui_usage
        return 0
        ;;
      *)
        plume_err "Unknown option for gui: $1"
        plume_gui_usage >&2
        return 2
        ;;
    esac
    shift || true
  done

  if [[ ! "${port}" =~ ^[0-9]+$ ]] || [[ "${port}" -lt 1 || "${port}" -gt 65535 ]]; then
    plume_err "Invalid port for gui: ${port}"
    return 2
  fi

  local os_name="${PLUME_GUI_OS:-$(uname -s 2>/dev/null || echo unknown)}"
  local web_url="http://127.0.0.1:${port}/"
  local mode="web"
  local target="${web_url}"
  local launcher=""
  local app_bundle=""

  if [[ "${force_web}" != "true" ]]; then
    case "${os_name}" in
      Darwin|darwin|macos)
        if [[ -n "${PLUME_DESKTOP_APP_PATH:-}" && -d "${PLUME_DESKTOP_APP_PATH}" ]]; then
          app_bundle="${PLUME_DESKTOP_APP_PATH}"
        elif [[ -d "/Applications/Plume.app" ]]; then
          app_bundle="/Applications/Plume.app"
        elif [[ -n "${HOME:-}" && -d "${HOME}/Applications/Plume.app" ]]; then
          app_bundle="${HOME}/Applications/Plume.app"
        fi
        if [[ -n "${app_bundle}" ]]; then
          mode="desktop"
          target="${app_bundle}"
          launcher="open -a"
        fi
        ;;
      Linux|linux)
        local desktop_bin=""
        if [[ -n "${PLUME_DESKTOP_BIN:-}" && -x "${PLUME_DESKTOP_BIN}" ]]; then
          desktop_bin="${PLUME_DESKTOP_BIN}"
        elif command -v plume-app >/dev/null 2>&1; then
          desktop_bin="$(command -v plume-app)"
        fi
        if [[ -n "${desktop_bin}" ]]; then
          mode="desktop"
          target="${desktop_bin}"
          launcher="${desktop_bin}"
        fi
        ;;
    esac
  fi

  if [[ -z "${launcher}" ]]; then
    case "${os_name}" in
      Darwin|darwin|macos) launcher="open" ;;
      Linux|linux) launcher="xdg-open" ;;
      *)
        plume_err "Unsupported OS for plumectl gui: ${os_name}"
        return 1
        ;;
    esac
  fi

  if [[ "${dry_run}" != "true" ]]; then
    if [[ "${mode}" == "desktop" ]]; then
      case "${os_name}" in
        Darwin|darwin|macos)
          if ! command -v open >/dev/null 2>&1; then
            plume_err "macOS 'open' command not found"
            return 1
          fi
          open -a "${target}"
          ;;
        Linux|linux)
          nohup "${target}" >/dev/null 2>&1 &
          ;;
      esac
    else
      case "${os_name}" in
        Darwin|darwin|macos)
          if ! command -v open >/dev/null 2>&1; then
            plume_err "macOS 'open' command not found"
            return 1
          fi
          open "${target}"
          ;;
        Linux|linux)
          if ! command -v xdg-open >/dev/null 2>&1; then
            plume_err "Linux 'xdg-open' not found; open ${target} manually"
            return 1
          fi
          nohup xdg-open "${target}" >/dev/null 2>&1 &
          ;;
      esac
    fi
  fi

  if [[ "${json_out}" == "true" ]]; then
    local mode_esc target_esc
    mode_esc="$(plume_gui_json_escape "${mode}")"
    target_esc="$(plume_gui_json_escape "${target}")"
    printf '{"ok":true,"command":"gui","data":{"mode":"%s","target":"%s","port":%s,"dry_run":%s},"warnings":[],"errors":[]}\n' \
      "${mode_esc}" "${target_esc}" "${port}" "${dry_run}"
    return 0
  fi

  if [[ "${dry_run}" == "true" ]]; then
    printf '[dry-run] Would open Plume %s: %s\n' "${mode}" "${target}"
  else
    printf 'Opened Plume %s: %s\n' "${mode}" "${target}"
  fi
}
