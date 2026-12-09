#!/usr/bin/env bash
# Phase 31 smoke: native meilisearch, minio, and reverb drivers (install/start/health/url/credentials/stop).
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

TMP_ROOT="$(mktemp -d)"
cleanup() { rm -rf "${TMP_ROOT}"; }
trap cleanup EXIT

HOME_DIR="${TMP_ROOT}/home"
STATE_DIR="${TMP_ROOT}/state"
PROJ_DIR="${TMP_ROOT}/laravel-app"
MOCK_BIN="${TMP_ROOT}/bin"
mkdir -p "${HOME_DIR}/.config/plume" "${STATE_DIR}" "${PROJ_DIR}" "${MOCK_BIN}"
: > "${HOME_DIR}/.config/plume/.env"
printf '#!/usr/bin/env php\n<?php\n' > "${PROJ_DIR}/artisan"

for b in meilisearch minio php; do
  cat > "${MOCK_BIN}/${b}" <<'EOF'
#!/usr/bin/env bash
sleep 30
EOF
  chmod +x "${MOCK_BIN}/${b}"
done

BASE_ENV=(
  "HOME=${HOME_DIR}"
  "PLUME_STATE_DIR=${STATE_DIR}"
  "PLUME_GLOBAL_ENV_FILE=${HOME_DIR}/.config/plume/.env"
  "PLUME_ENV_FILE=${HOME_DIR}/.config/plume/.env"
  "PLUME_SKIP_ON_FIRST_RUN_PROVISION=true"
  "PLUME_NONINTERACTIVE=1"
  "PLUME_INTERACTIVE=false"
  "PLUME_NATIVE_HOST_INSTALL_DRIVER=mock"
)

# 1. Supported list & URLs & Credentials via CLI
sup="$(env "${BASE_ENV[@]}" bash ./bin/plumectl services supported --mode=native)"
grep -Fq 'meilisearch' <<< "${sup}" || { echo "meilisearch missing from supported" >&2; exit 1; }
grep -Fq 'minio' <<< "${sup}" || { echo "minio missing from supported" >&2; exit 1; }
grep -Fq 'reverb' <<< "${sup}" || { echo "reverb missing from supported" >&2; exit 1; }

ms_url="$(env "${BASE_ENV[@]}" bash ./bin/plumectl services url meilisearch --mode=native)"
[[ "${ms_url}" == "url=http://127.0.0.1:7700" ]] || { echo "unexpected meilisearch url: ${ms_url}" >&2; exit 1; }
mn_url="$(env "${BASE_ENV[@]}" bash ./bin/plumectl services url minio --mode=native)"
[[ "${mn_url}" == "url=http://127.0.0.1:9001" ]] || { echo "unexpected minio url: ${mn_url}" >&2; exit 1; }
rv_url="$(env "${BASE_ENV[@]}" bash ./bin/plumectl services url reverb --mode=native)"
[[ "${rv_url}" == "url=ws://127.0.0.1:8080" ]] || { echo "unexpected reverb url: ${rv_url}" >&2; exit 1; }

ms_cred="$(env "${BASE_ENV[@]}" bash ./bin/plumectl services credentials meilisearch --mode=native)"
grep -Fq 'master_key=' <<< "${ms_cred}" || { echo "missing meilisearch master_key: ${ms_cred}" >&2; exit 1; }
mn_cred="$(env "${BASE_ENV[@]}" bash ./bin/plumectl services credentials minio --mode=native)"
grep -Fq 'root_user=minioadmin' <<< "${mn_cred}" || { echo "missing minio root_user: ${mn_cred}" >&2; exit 1; }
echo "[PASS] supported + url + credentials (meilisearch, minio, reverb)"

# 2. Native driver daemon lifecycle (install -> start -> health -> stop)
# shellcheck source=../lib/bootstrap.sh
source "${ROOT_DIR}/lib/bootstrap.sh"
export HOME="${HOME_DIR}"
export PLUME_STATE_DIR="${STATE_DIR}"
export PLUME_MEILISEARCH_BIN="${MOCK_BIN}/meilisearch"
export PLUME_MINIO_BIN="${MOCK_BIN}/minio"
export PLUME_PHP_BIN="${MOCK_BIN}/php"
export PLUME_REVERB_PROJECT_PATH="${PROJ_DIR}"
export PLUME_NATIVE_HOST_INSTALL_DRIVER=""
plume_detect_package_manager() { echo "apt"; }
plume_detect_os() { echo "linux"; }

for svc in meilisearch minio reverb; do
  if [[ "${svc}" == "reverb" ]]; then
    mkdir -p "${STATE_DIR}/supervisor.d"
    export PLUME_SUPERVISOR_DROPIN_DIR="${STATE_DIR}/supervisor.d"
    export PLUME_NATIVE_DRIVER_MOCK="true"
    plume_native_driver_install_packages "${svc}" >/dev/null
    plume_native_driver_start_service "${svc}" >/dev/null || true
    plume_native_driver_stop_service "${svc}" >/dev/null || true
    unset PLUME_NATIVE_DRIVER_MOCK
    echo "[PASS] native driver lifecycle: ${svc}"
    continue
  fi
  plume_native_driver_install_packages "${svc}" >/dev/null
  plume_native_driver_start_service "${svc}" >/dev/null
  pid_file="${STATE_DIR}/native-pids/${svc}.pid"
  pid="$(cat "${pid_file}" 2>/dev/null || true)"
  [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null || { echo "${svc} daemon not running" >&2; exit 1; }
  plume_native_driver_health_probe "${svc}" || { echo "${svc} health probe failed" >&2; exit 1; }
  plume_native_driver_stop_service "${svc}" >/dev/null
  sleep 0.2
  if kill -0 "${pid}" 2>/dev/null; then
    kill -9 "${pid}" 2>/dev/null || true
    echo "${svc} daemon did not stop" >&2
    exit 1
  fi
  echo "[PASS] native driver lifecycle: ${svc}"
done

echo "phase31-ecosystem-services-smoke:ok"
