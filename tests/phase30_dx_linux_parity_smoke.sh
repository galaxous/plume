#!/usr/bin/env bash
# Phase 30 smoke: wildcard *.test DNS, trusted Local CA + CA-signed cert issue, native Caddy + Linux Mailpit drivers.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

TMP_ROOT="$(mktemp -d)"
cleanup() { rm -rf "${TMP_ROOT}"; }
trap cleanup EXIT

HOME_DIR="${TMP_ROOT}/home"
STATE_DIR="${TMP_ROOT}/state"
DNSMASQ_DIR="${TMP_ROOT}/dnsmasq.d"
RESOLVER_DIR="${TMP_ROOT}/resolver"
RESOLVED_DIR="${TMP_ROOT}/resolved.conf.d"
mkdir -p "${HOME_DIR}/.config/plume" "${STATE_DIR}" "${DNSMASQ_DIR}" "${RESOLVER_DIR}" "${RESOLVED_DIR}"
: > "${HOME_DIR}/.config/plume/.env"

BASE_ENV=(
  "HOME=${HOME_DIR}"
  "PLUME_STATE_DIR=${STATE_DIR}"
  "PLUME_GLOBAL_ENV_FILE=${HOME_DIR}/.config/plume/.env"
  "PLUME_ENV_FILE=${HOME_DIR}/.config/plume/.env"
  "PLUME_SKIP_ON_FIRST_RUN_PROVISION=true"
  "PLUME_NONINTERACTIVE=1"
  "PLUME_INTERACTIVE=false"
  "PLUME_NATIVE_HOST_INSTALL_DRIVER=mock"
  "PLUME_DNS_DNSMASQ_CONF_DIR=${DNSMASQ_DIR}"
  "PLUME_DNS_RESOLVER_DIR=${RESOLVER_DIR}"
  "PLUME_DNS_RESOLVED_CONF_DIR=${RESOLVED_DIR}"
  "PLUME_SECURITY_SKIP_OS_TRUST=true"
)

# 1. Wildcard DNS (macOS flow)
st0="$(env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=macos bash ./bin/plumectl --json dns status)"
grep -Fq '"configured":false' <<< "${st0}" || { echo "expected configured=false initially: ${st0}" >&2; exit 1; }

dry_out="$(env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=macos bash ./bin/plumectl dns install --tld=test --dry-run)"
grep -Fq 'dry_run=true' <<< "${dry_out}" || { echo "expected dry_run=true" >&2; exit 1; }
[[ ! -f "${DNSMASQ_DIR}/plume-test.conf" ]] || { echo "dry-run should not write dnsmasq conf" >&2; exit 1; }

env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=macos bash ./bin/plumectl dns install --tld=test >/dev/null
grep -Fq 'address=/.test/127.0.0.1' "${DNSMASQ_DIR}/plume-test.conf" || { echo "missing wildcard rule" >&2; exit 1; }
grep -Fq 'nameserver 127.0.0.1' "${RESOLVER_DIR}/test" || { echo "missing macOS resolver rule" >&2; exit 1; }

st1="$(env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=macos bash ./bin/plumectl --json dns status)"
grep -Fq '"configured":true' <<< "${st1}" || { echo "expected configured=true after install: ${st1}" >&2; exit 1; }

env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=macos bash ./bin/plumectl dns uninstall --tld=test >/dev/null
[[ ! -e "${DNSMASQ_DIR}/plume-test.conf" && ! -e "${RESOLVER_DIR}/test" ]] || { echo "uninstall did not remove files" >&2; exit 1; }

# 2. Wildcard DNS (Linux flow)
env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=linux bash ./bin/plumectl dns install --tld=local >/dev/null
grep -Fq 'address=/.local/127.0.0.1' "${DNSMASQ_DIR}/plume-local.conf" || { echo "missing Linux dnsmasq rule" >&2; exit 1; }
grep -Fq 'Domains=~local' "${RESOLVED_DIR}/plume-local.conf" || { echo "missing systemd-resolved drop-in" >&2; exit 1; }
env "${BASE_ENV[@]}" PLUME_DNS_OS_OVERRIDE=linux bash ./bin/plumectl dns uninstall --tld=local >/dev/null

# Invalid TLD rejected with exit 2
set +e
env "${BASE_ENV[@]}" bash ./bin/plumectl dns install --tld=bad.tld >/dev/null 2>&1
rc_bad_tld=$?
set -e
[[ "${rc_bad_tld}" -eq 2 ]] || { echo "expected exit 2 for invalid TLD, got ${rc_bad_tld}" >&2; exit 1; }
echo "[PASS] wildcard dns (macOS + Linux + validation)"

# 3. Trusted Local Root CA + CA-signed cert issue
ca_out="$(env "${BASE_ENV[@]}" PLUME_CERT_BACKEND=openssl bash ./bin/plumectl security cert trust-ca --backend=openssl)"
grep -Fq 'backend=openssl' <<< "${ca_out}" || { echo "trust-ca output mismatch: ${ca_out}" >&2; exit 1; }
ca_crt="${STATE_DIR}/certs/_ca/plume-root-ca.crt"
[[ -f "${ca_crt}" ]] || { echo "missing Plume Local Root CA cert: ${ca_crt}" >&2; exit 1; }

cert_id="$(env "${BASE_ENV[@]}" PLUME_CERT_BACKEND=openssl bash ./bin/plumectl security cert issue --domains=dx.test,www.dx.test --days=30 --name=dx-ca-test)"
[[ "${cert_id}" == "dx-ca-test" ]] || { echo "unexpected cert id: ${cert_id}" >&2; exit 1; }
grep -Fq 'ISSUER=plume-local-ca' "${STATE_DIR}/certs/${cert_id}/metadata.env" || {
  echo "expected ISSUER=plume-local-ca in metadata.env" >&2
  exit 1
}
openssl verify -CAfile "${ca_crt}" "${STATE_DIR}/certs/${cert_id}/cert.crt" >/dev/null || {
  echo "issued cert failed verification against Plume Local Root CA" >&2
  exit 1
}
echo "[PASS] security cert trust-ca + CA-signed cert verify"

# 4. Native Caddy & Linux Mailpit driver contracts
# shellcheck source=../lib/bootstrap.sh
source "${ROOT_DIR}/lib/bootstrap.sh"
[[ "$(PLUME_WEB_SERVER_DRIVER=caddy plume_native_host_resolve_service web)" == "caddy" ]] || { echo "caddy resolve failed" >&2; exit 1; }
[[ "$(plume_native_driver_brew_formula caddy)" == "caddy" ]] || { echo "caddy brew formula missing" >&2; exit 1; }
[[ "$(plume_native_driver_apt_packages caddy)" == "caddy" ]] || { echo "caddy apt pkg missing" >&2; exit 1; }
[[ "$(plume_native_driver_dnf_packages caddy)" == "caddy" ]] || { echo "caddy dnf pkg missing" >&2; exit 1; }
[[ "$(plume_native_driver_systemd_unit caddy)" == "caddy" ]] || { echo "caddy systemd unit missing" >&2; exit 1; }

# Verify Linux Mailpit install/start/stop with mock mailpit binary (overriding package manager to apt)
MOCK_MP="${TMP_ROOT}/mock-mailpit"
cat > "${MOCK_MP}" <<'EOF'
#!/usr/bin/env bash
sleep 30
EOF
chmod +x "${MOCK_MP}"

export HOME="${HOME_DIR}"
export PLUME_STATE_DIR="${STATE_DIR}"
export PLUME_MAILPIT_BIN="${MOCK_MP}"
export PLUME_NATIVE_HOST_INSTALL_DRIVER=""
plume_detect_package_manager() { echo "apt"; }
plume_detect_os() { echo "linux"; }
plume_native_driver_install_packages mailpit >/dev/null
plume_native_driver_start_service mailpit >/dev/null
mp_pid="$(cat "${STATE_DIR}/native-pids/mailpit.pid" 2>/dev/null || true)"
[[ -n "${mp_pid}" ]] && kill -0 "${mp_pid}" 2>/dev/null || { echo "Linux mailpit daemon not running" >&2; exit 1; }
plume_native_driver_stop_service mailpit >/dev/null
sleep 0.2
if kill -0 "${mp_pid}" 2>/dev/null; then
  kill -9 "${mp_pid}" 2>/dev/null || true
  echo "Linux mailpit daemon did not stop" >&2
  exit 1
fi
echo "[PASS] native caddy + Linux mailpit drivers"

echo "phase30-dx-linux-parity-smoke:ok"
