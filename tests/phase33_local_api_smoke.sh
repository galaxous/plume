#!/usr/bin/env bash
# Phase 33 smoke: plumectl api token create|list|revoke, SHA-256 hashing, scope validation, api status.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

TMP_ROOT="$(mktemp -d)"
cleanup() { rm -rf "${TMP_ROOT}"; }
trap cleanup EXIT

HOME_DIR="${TMP_ROOT}/home"
STATE_DIR="${TMP_ROOT}/state"
mkdir -p "${HOME_DIR}/.config/plume" "${STATE_DIR}"
: > "${HOME_DIR}/.config/plume/.env"

BASE_ENV=(
  "HOME=${HOME_DIR}"
  "PLUME_STATE_DIR=${STATE_DIR}"
  "PLUME_GLOBAL_ENV_FILE=${HOME_DIR}/.config/plume/.env"
  "PLUME_ENV_FILE=${HOME_DIR}/.config/plume/.env"
  "PLUME_SKIP_ON_FIRST_RUN_PROVISION=true"
  "PLUME_NONINTERACTIVE=1"
  "PLUME_INTERACTIVE=false"
)

# 1. Create token with explicit scopes
out_create="$(env "${BASE_ENV[@]}" bash ./bin/plumectl --json api token create --name=local-agent --scopes=read,services:write)"
grep -Fq '"name":"local-agent"' <<< "${out_create}" || { echo "create json missing name: ${out_create}" >&2; exit 1; }
grep -Fq '"scopes":"read,services:write"' <<< "${out_create}" || { echo "create json missing scopes: ${out_create}" >&2; exit 1; }
plain_tok="$(printf '%s' "${out_create}" | sed -E 's/.*"token":"([^"]+)".*/\1/')"
[[ "${plain_tok}" == plm_* ]] || { echo "token missing plm_ prefix: ${plain_tok}" >&2; exit 1; }

# Verify plaintext token is NOT stored in SQLite (only SHA-256 hash)
db_dump="$(sqlite3 "${STATE_DIR}/plume-state.db" "SELECT token_hash FROM api_tokens;")"
if grep -Fq "${plain_tok}" <<< "${db_dump}"; then
  echo "SECURITY FAIL: plaintext token stored in SQLite!" >&2
  exit 1
fi
echo "[PASS] api token create + SHA-256 hashed storage"

# 2. List tokens (active=true, no secret leaked)
out_list="$(env "${BASE_ENV[@]}" bash ./bin/plumectl --json api token list)"
grep -Fq '"name":"local-agent"' <<< "${out_list}" || { echo "list missing token" >&2; exit 1; }
grep -Fq '"active":true' <<< "${out_list}" || { echo "list should show active=true" >&2; exit 1; }
if grep -Fq "${plain_tok}" <<< "${out_list}"; then
  echo "SECURITY FAIL: api token list leaked plaintext secret!" >&2
  exit 1
fi
echo "[PASS] api token list"

# 3. Revoke token -> active=false
env "${BASE_ENV[@]}" bash ./bin/plumectl api token revoke local-agent >/dev/null
out_list2="$(env "${BASE_ENV[@]}" bash ./bin/plumectl --json api token list)"
grep -Fq '"active":false' <<< "${out_list2}" || { echo "revoked token should show active=false: ${out_list2}" >&2; exit 1; }

# 4. Invalid scope rejected with exit 2
set +e
env "${BASE_ENV[@]}" bash ./bin/plumectl api token create --name=bad --scopes=superuser >/dev/null 2>&1
rc_bad=$?
set -e
[[ "${rc_bad}" -eq 2 ]] || { echo "expected exit 2 for invalid scope, got ${rc_bad}" >&2; exit 1; }

# 5. api status --json works
out_st="$(env "${BASE_ENV[@]}" PLUME_API_PORT=49991 bash ./bin/plumectl --json api status)"
grep -Fq '"port":49991' <<< "${out_st}" || { echo "api status missing port: ${out_st}" >&2; exit 1; }
echo "[PASS] api token revoke + validation + api status"

echo "phase33-local-api-smoke:ok"
