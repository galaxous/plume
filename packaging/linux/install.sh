#!/usr/bin/env bash
# Install or uninstall plumectl (Linux + macOS).
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/linux/install.sh | bash
#   PREFIX="$HOME/.local" bash packaging/linux/install.sh
#   PLUME_REF=v0.3.0 bash packaging/linux/install.sh
#   PREFIX="$HOME/.local" bash packaging/linux/install.sh --uninstall
set -euo pipefail

PREFIX="${PREFIX:-/usr/local}"
PLUME_REPO="${PLUME_REPO:-https://github.com/galaxous/plume}"
PLUME_REF="${PLUME_REF:-}" # empty = clone default branch; or tag like v0.3.0
PLUME_LOCAL_SRC="${PLUME_LOCAL_SRC:-}" # optional local checkout path (for offline/smoke installs)
ACTION="install"

usage() {
  cat <<'EOF'
Usage: install.sh [--uninstall] [--help]

Environment variables:
  PREFIX=/usr/local           Install prefix (bin/ and libexec/plume)
  PLUME_REF=vX.Y.Z            Git tag/branch to install (default: repo default branch)
  PLUME_REPO=<url>            Git repository URL
  PLUME_LOCAL_SRC=<dir>       Install from an existing local checkout (no network)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --uninstall) ACTION="uninstall" ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

LIBEXEC="${PREFIX}/libexec/plume"
BIN_DIR="${PREFIX}/bin"

if [[ "${ACTION}" == "uninstall" ]]; then
  rm -f "${BIN_DIR}/plumectl" "${BIN_DIR}/plume"
  if [[ -d "${LIBEXEC}" ]]; then
    rm -rf "${LIBEXEC}"
  fi
  echo "Uninstalled plumectl from ${PREFIX} (user config in ~/.config/plume was preserved)."
  exit 0
fi

WORK="${TMPDIR:-/tmp}/plume-install-$$"
cleanup() { rm -rf "${WORK}" 2>/dev/null || true; }
trap cleanup EXIT

need_cmd() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "missing required command: $1" >&2
    exit 1
  }
}

need_cmd bash

if [[ -n "${PLUME_LOCAL_SRC}" ]]; then
  ROOT="${PLUME_LOCAL_SRC}"
else
  need_cmd git
  mkdir -p "${WORK}"
  cd "${WORK}"
  if [[ -n "${PLUME_REF}" ]]; then
    echo "Cloning ${PLUME_REPO} @ ${PLUME_REF} ..."
    git clone --depth 1 --branch "${PLUME_REF}" "${PLUME_REPO}" src
  else
    echo "Cloning ${PLUME_REPO} (default branch) ..."
    git clone --depth 1 "${PLUME_REPO}" src
  fi
  ROOT="${WORK}/src"
fi

BIN_SRC="${ROOT}/bin/plumectl"
[[ -f "${BIN_SRC}" ]] || {
  echo "bin/plumectl missing in source: ${ROOT}" >&2
  exit 1
}

echo "Installing runtime payload → ${LIBEXEC}"
mkdir -p "${LIBEXEC}" "${BIN_DIR}"
rm -rf "${LIBEXEC:?}/"*

for item in bin lib templates VERSION LICENSE README.md .env.example; do
  if [[ -e "${ROOT}/${item}" ]]; then
    cp -R "${ROOT}/${item}" "${LIBEXEC}/"
  fi
done

chmod +x "${LIBEXEC}/bin/plumectl" 2>/dev/null || true

ln -sfn "${LIBEXEC}/bin/plumectl" "${BIN_DIR}/plumectl"
ln -sfn "${BIN_DIR}/plumectl" "${BIN_DIR}/plume"

echo "Installed:"
echo "  ${BIN_DIR}/plumectl"
echo "  ${BIN_DIR}/plume  (alias)"
echo "Ensure ${BIN_DIR} is on PATH, then: plumectl version"
echo "Shell completions: eval \"\$(plumectl completion bash)\"  # or zsh / fish"
