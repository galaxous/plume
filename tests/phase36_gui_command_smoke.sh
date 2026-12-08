#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_HOME="$(mktemp -d)"
trap 'rm -rf "${TMP_HOME}"' EXIT

export HOME="${TMP_HOME}"
export PLUME_STATE_DIR="${TMP_HOME}/.config/plume/state"
mkdir -p "${TMP_HOME}/.config/plume" "${TMP_HOME}/Applications/Plume.app"

# 1. macOS desktop app mode (dry-run JSON)
desktop_json="$(PLUME_GUI_OS=Darwin PLUME_DESKTOP_APP_PATH="${TMP_HOME}/Applications/Plume.app" \
  "${ROOT_DIR}/bin/plumectl" gui --dry-run --json)"
printf '%s' "${desktop_json}" | grep -q '"ok":true'
printf '%s' "${desktop_json}" | grep -q '"command":"gui"'
printf '%s' "${desktop_json}" | grep -q '"mode":"desktop"'
printf '%s' "${desktop_json}" | grep -q '"dry_run":true'
printf '%s' "${desktop_json}" | grep -q "Plume.app"

# 2. Alias `open --web` (dry-run JSON)
web_json="$(PLUME_GUI_OS=Darwin "${ROOT_DIR}/bin/plumectl" open --web --dry-run --json)"
printf '%s' "${web_json}" | grep -q '"ok":true'
printf '%s' "${web_json}" | grep -q '"mode":"web"'
printf '%s' "${web_json}" | grep -q '"port":4177'
printf '%s' "${web_json}" | grep -q '"target":"http://127.0.0.1:4177/"'

# 3. Custom port on Linux web mode
linux_web_json="$(PLUME_GUI_OS=Linux "${ROOT_DIR}/bin/plumectl" gui --web --port 4188 --dry-run --json)"
printf '%s' "${linux_web_json}" | grep -q '"ok":true'
printf '%s' "${linux_web_json}" | grep -q '"mode":"web"'
printf '%s' "${linux_web_json}" | grep -q '"port":4188'
printf '%s' "${linux_web_json}" | grep -q '"target":"http://127.0.0.1:4188/"'

# 4. Linux desktop binary resolution
cat >"${TMP_HOME}/plume-app" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "${TMP_HOME}/plume-app"
linux_desktop_json="$(PLUME_GUI_OS=Linux PLUME_DESKTOP_BIN="${TMP_HOME}/plume-app" \
  "${ROOT_DIR}/bin/plumectl" gui --dry-run --json)"
printf '%s' "${linux_desktop_json}" | grep -q '"mode":"desktop"'

# 5. Invalid flag and invalid port return exit 2
set +e
"${ROOT_DIR}/bin/plumectl" gui --unknown-flag >/dev/null 2>&1
rc_flag=$?
"${ROOT_DIR}/bin/plumectl" gui --port 99999 --dry-run >/dev/null 2>&1
rc_port=$?
set -e

if [[ "${rc_flag}" -ne 2 || "${rc_port}" -ne 2 ]]; then
  echo "FAIL: expected exit code 2 for invalid flag/port (got rc_flag=${rc_flag}, rc_port=${rc_port})" >&2
  exit 1
fi

echo "phase36-gui-command:ok"
