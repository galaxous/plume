#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_ROOT="$(mktemp -d)"
trap 'rm -rf "${TMP_ROOT}"' EXIT

export HOME="${TMP_ROOT}/home"
export PLUME_STATE_DIR="${TMP_ROOT}/state"
export PLUME_NATIVE_DRIVER_MOCK="true"
export PLUME_SUPERVISOR_DROPIN_DIR="${TMP_ROOT}/supervisor.d"
mkdir -p "${HOME}" "${PLUME_STATE_DIR}" "${PLUME_SUPERVISOR_DROPIN_DIR}"

# Create a mock Laravel project with artisan
PROJ_DIR="${TMP_ROOT}/laravel-reverb-app"
mkdir -p "${PROJ_DIR}/public"
printf '%s\n' '#!/usr/bin/env php' > "${PROJ_DIR}/artisan"
chmod +x "${PROJ_DIR}/artisan"

# Add site with --reverb --reverb-port=8085
"${ROOT_DIR}/plume.sh" site add --mode=native --path="${PROJ_DIR}" --domain=reverb.test --server=nginx --reverb --reverb-port=8085 >/dev/null
SITE_ID="$(ls "${HOME}/.config/plume/sites/" | grep -E '^site-.*\.yml$' | head -1 | sed 's/\.yml$//' || true)"
[[ -n "${SITE_ID}" ]] || { echo "FAIL: site id not parsed"; exit 1; }

# Verify nginx site conf contains /app WebSocket proxy
"${ROOT_DIR}/plume.sh" site publish "${SITE_ID}" --mode=native >/dev/null
NGINX_CONF="${HOME}/.config/plume/sites/nginx/${SITE_ID}.conf"
grep -q "location /app" "${NGINX_CONF}" || { echo "FAIL: missing location /app in ${NGINX_CONF}"; exit 1; }
grep -q "proxy_pass http://127.0.0.1:8085;" "${NGINX_CONF}" || { echo "FAIL: missing proxy_pass 8085"; exit 1; }

# Start reverb in mock mode -> generates supervisor program .ini
"${ROOT_DIR}/plume.sh" services up reverb --mode=native >/dev/null
INI_FILE="${PLUME_SUPERVISOR_DROPIN_DIR}/plume-reverb-${SITE_ID}.ini"
[[ -f "${INI_FILE}" ]] || { echo "FAIL: missing ${INI_FILE}"; exit 1; }
grep -q "reverb:start --host=127.0.0.1 --port=8085" "${INI_FILE}" || { echo "FAIL: wrong reverb command in ${INI_FILE}"; exit 1; }

echo "phase29-native-reverb-supervisor-smoke:ok"
