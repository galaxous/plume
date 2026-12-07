#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_HOME="$(mktemp -d)"
trap 'rm -rf "${TMP_HOME}"' EXIT

export HOME="${TMP_HOME}"
export PLUME_STATE_DIR="${TMP_HOME}/.config/plume/state"
export PLUME_TRUST_SUDOERS_FILE="${TMP_HOME}/etc/sudoers.d/plume"
mkdir -p "${TMP_HOME}/.config/plume" "${TMP_HOME}/etc/sudoers.d"

# 1. Status JSON when not installed
status_json="$(PLUME_TRUST_OS=Darwin PLUME_TRUST_USER=testuser "${ROOT_DIR}/bin/plumectl" --json trust status)"
printf '%s' "${status_json}" | grep -q '"ok":true'
printf '%s' "${status_json}" | grep -q '"installed":false'
printf '%s' "${status_json}" | grep -q '"user":"testuser"'

# 2. Dry-run macOS sudoers generation + security allowlist invariants
darwin_out="$(PLUME_TRUST_OS=Darwin PLUME_TRUST_USER=testuser PLUME_TRUST_BREW_PREFIX=/opt/homebrew "${ROOT_DIR}/bin/plumectl" trust --dry-run)"
printf '%s' "${darwin_out}" | grep -q 'Cmnd_Alias PLUME_CMDS ='
printf '%s' "${darwin_out}" | grep -q '/opt/homebrew/opt/nginx/bin/nginx -s reload'
printf '%s' "${darwin_out}" | grep -q '/opt/homebrew/bin/brew services restart nginx'
printf '%s' "${darwin_out}" | grep -q 'testuser ALL=(root) NOPASSWD: PLUME_CMDS'
if printf '%s' "${darwin_out}" | grep -Eq 'NOPASSWD: ALL|/usr/bin/env|/bin/sh|/bin/bash'; then
  echo "FAIL: unsafe sudoers allowlist entry detected (Darwin)" >&2
  exit 1
fi

# 3. Dry-run Linux sudoers generation + security allowlist invariants
linux_out="$(PLUME_TRUST_OS=Linux PLUME_TRUST_USER=devuser "${ROOT_DIR}/bin/plumectl" trust --dry-run)"
printf '%s' "${linux_out}" | grep -q 'Cmnd_Alias PLUME_CMDS ='
printf '%s' "${linux_out}" | grep -q 'systemctl reload nginx'
printf '%s' "${linux_out}" | grep -q 'devuser ALL=(root) NOPASSWD: PLUME_CMDS'
if printf '%s' "${linux_out}" | grep -Eq 'NOPASSWD: ALL|/usr/bin/env|/bin/sh|/bin/bash'; then
  echo "FAIL: unsafe sudoers allowlist entry detected (Linux)" >&2
  exit 1
fi

# 4. Dry-run untrust JSON
untrust_json="$("${ROOT_DIR}/bin/plumectl" --json untrust --dry-run)"
printf '%s' "${untrust_json}" | grep -q '"ok":true'
printf '%s' "${untrust_json}" | grep -q '"dry_run":true'
printf '%s' "${untrust_json}" | grep -q '"action":"untrust"'

# 5. Invalid user rejected with exit code 2
set +e
"${ROOT_DIR}/bin/plumectl" trust --dry-run --user='bad;rm -rf /' >/dev/null 2>&1
rc=$?
set -e
if [[ "${rc}" -ne 2 ]]; then
  echo "FAIL: expected exit code 2 for invalid user, got ${rc}" >&2
  exit 1
fi

echo "PASS: phase34_trust_privilege_smoke"
