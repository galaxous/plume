#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_HOME="$(mktemp -d)"
trap 'rm -rf "${TMP_HOME}"' EXIT

export HOME="${TMP_HOME}"
export PLUME_STATE_DIR="${TMP_HOME}/.config/plume/state"
export PLUME_NATIVE_NGINX_ENSURE_ON_PUBLISH=false
export PLUME_AUTO_HOST_BOOTSTRAP=false
mkdir -p "${TMP_HOME}/.config/plume"

# 1. Invalid upstream URL rejected with exit code 2
set +e
"${ROOT_DIR}/bin/plumectl" site add --domain=bad.test --upstream='ftp://127.0.0.1:3000;evil' >/dev/null 2>&1
rc=$?
set -e
if [[ "${rc}" -ne 2 ]]; then
  echo "FAIL: expected exit code 2 for invalid upstream, got ${rc}" >&2
  exit 1
fi

# 2. Add reverse-proxy site without --path
site_id="$("${ROOT_DIR}/bin/plumectl" site add --domain=node-api.test --upstream=http://127.0.0.1:3000 --server=nginx --publish 2>/dev/null | tail -n 1)"
[[ -n "${site_id}" ]]

nginx_conf="${TMP_HOME}/.config/plume/sites/nginx/${site_id}.conf"
[[ -f "${nginx_conf}" ]]
grep -q 'proxy_pass http://127.0.0.1:3000;' "${nginx_conf}"
grep -q 'Upgrade \$http_upgrade;' "${nginx_conf}"
if grep -q 'fastcgi_pass' "${nginx_conf}"; then
  echo "FAIL: proxy nginx snippet should not contain fastcgi_pass" >&2
  exit 1
fi

# 3. Verify site list --json and site check --json include upstream cleanly
list_json="$("${ROOT_DIR}/bin/plumectl" --json site list)"
printf '%s' "${list_json}" | grep -q '"upstream":"http://127.0.0.1:3000"'

check_json="$("${ROOT_DIR}/bin/plumectl" --json site check "${site_id}")"
printf '%s' "${check_json}" | grep -q '"upstream":"http://127.0.0.1:3000"'

# 4. Update upstream port and then clear upstream
"${ROOT_DIR}/bin/plumectl" site update "${site_id}" --upstream=http://127.0.0.1:8080 --publish >/dev/null 2>&1
grep -q 'proxy_pass http://127.0.0.1:8080;' "${nginx_conf}"

"${ROOT_DIR}/bin/plumectl" site update "${site_id}" --clear-upstream --publish >/dev/null 2>&1
grep -q 'fastcgi_pass' "${nginx_conf}"

echo "PASS: phase35_polyglot_proxy_smoke"
