#!/usr/bin/env bash
# Stage runtime payload + completions + man page and optionally build .deb and .rpm via nfpm.
# Usage:
#   ./packaging/linux/build-packages.sh [--stage-only] [--out-dir=dist/packages] [--stage-dir=...]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

STAGE_ONLY="false"
OUT_DIR="${ROOT_DIR}/dist/packages"
STAGE_DIR=""

for arg in "$@"; do
  case "${arg}" in
    --stage-only) STAGE_ONLY="true" ;;
    --out-dir=*) OUT_DIR="${arg#*=}" ;;
    --stage-dir=*) STAGE_DIR="${arg#*=}" ;;
    -h|--help)
      echo "Usage: $0 [--stage-only] [--out-dir=dist/packages] [--stage-dir=<dir>]"
      exit 0
      ;;
    *)
      echo "Unknown argument: ${arg}" >&2
      exit 2
      ;;
  esac
done

CLEAN_STAGE="false"
if [[ -z "${STAGE_DIR}" ]]; then
  STAGE_DIR="$(mktemp -d)"
  CLEAN_STAGE="true"
fi
cleanup() {
  if [[ "${CLEAN_STAGE}" == "true" ]]; then
    rm -rf "${STAGE_DIR}" 2>/dev/null || true
  fi
}
trap cleanup EXIT

VERSION="$(tr -d '[:space:]' < "${ROOT_DIR}/VERSION")"
[[ -n "${VERSION}" ]] || { echo "empty VERSION" >&2; exit 1; }

LIBEXEC_STAGE="${STAGE_DIR}/libexec/plume"
mkdir -p "${LIBEXEC_STAGE}" "${STAGE_DIR}/completions" "${STAGE_DIR}/man"

for item in bin lib templates VERSION LICENSE README.md .env.example; do
  if [[ -e "${ROOT_DIR}/${item}" ]]; then
    cp -R "${ROOT_DIR}/${item}" "${LIBEXEC_STAGE}/"
  fi
done
chmod +x "${LIBEXEC_STAGE}/bin/plumectl"

# Generate shell completions via fast-path (zero side effects)
bash "${ROOT_DIR}/bin/plumectl" completion bash > "${STAGE_DIR}/completions/plumectl.bash"
bash "${ROOT_DIR}/bin/plumectl" completion zsh > "${STAGE_DIR}/completions/_plumectl"
bash "${ROOT_DIR}/bin/plumectl" completion fish > "${STAGE_DIR}/completions/plumectl.fish"
cp "${ROOT_DIR}/packaging/man/plumectl.1" "${STAGE_DIR}/man/plumectl.1"

if [[ "${STAGE_ONLY}" == "true" ]]; then
  echo "build-packages:staged ${STAGE_DIR} version=${VERSION}"
  exit 0
fi

command -v nfpm >/dev/null 2>&1 || {
  echo "nfpm not found on PATH (install nfpm or pass --stage-only)" >&2
  exit 2
}

mkdir -p "${OUT_DIR}"
RENDERED_NFPM="${STAGE_DIR}/nfpm.yaml"
sed \
  -e "s|\${PLUME_PKG_VERSION}|${VERSION}|g" \
  -e "s|\${PLUME_STAGE_DIR}|${STAGE_DIR}|g" \
  "${ROOT_DIR}/packaging/linux/nfpm.yaml" > "${RENDERED_NFPM}"

nfpm package --config "${RENDERED_NFPM}" --packager deb --target "${OUT_DIR}/"
nfpm package --config "${RENDERED_NFPM}" --packager rpm --target "${OUT_DIR}/"

echo "build-packages:ok version=${VERSION} out=${OUT_DIR}"
ls -la "${OUT_DIR}"
