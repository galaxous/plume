#!/usr/bin/env bash
# Universal one-command installer / updater for Plume (macOS & Linux).
#
# Usage:
#   curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/install.sh | bash
#   curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/install.sh | bash -s -- --uninstall
#
# macOS: Downloads latest signed Plume_*_universal.dmg from GitHub Releases, strips
#        quarantine (xattr -cr), installs /Applications/Plume.app (preserving TCC &
#        Keychain signing identity across versions), and symlinks plumectl + plume.
# Linux: Downloads latest .deb/.rpm from GitHub Releases if root + apt/dnf, otherwise
#        delegates to packaging/linux/install.sh (PREFIX=/usr/local or ~/.local).
set -euo pipefail

REPO="${PLUME_GITHUB_SLUG:-galaxous/plume}"
PREFIX="${PREFIX:-/usr/local}"
ACTION="install"

for arg in "$@"; do
  case "${arg}" in
    --uninstall) ACTION="uninstall" ;;
    -h|--help)
      echo "Usage: install.sh [--uninstall]"
      exit 0
      ;;
  esac
done

OS="$(uname -s)"

if [[ "${ACTION}" == "uninstall" ]]; then
  if [[ "${OS}" == "Darwin" ]]; then
    rm -rf /Applications/Plume.app 2>/dev/null || true
    rm -f /usr/local/bin/plumectl /usr/local/bin/plume "${HOME}/.local/bin/plumectl" "${HOME}/.local/bin/plume" 2>/dev/null || true
    echo "Uninstalled Plume.app and plumectl/plume symlinks (~/.config/plume preserved)."
  else
    rm -f "${PREFIX}/bin/plumectl" "${PREFIX}/bin/plume" 2>/dev/null || true
    rm -rf "${PREFIX}/libexec/plume" 2>/dev/null || true
    echo "Uninstalled plumectl from ${PREFIX} (~/.config/plume preserved)."
  fi
  exit 0
fi

if [[ "${OS}" == "Darwin" ]]; then
  echo "==> Querying latest GitHub Release for ${REPO} (macOS)..."
  RELEASE_JSON="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" 2>/dev/null || true)"
  TAG_NAME="$(printf '%s' "${RELEASE_JSON}" | grep -m1 '"tag_name":' | sed -E 's/.*"tag_name": *"([^"]+)".*/\1/' || true)"
  DMG_URL="$(printf '%s' "${RELEASE_JSON}" | grep '"browser_download_url":' | grep '\.dmg"' | head -n1 | sed -E 's/.*"browser_download_url": *"([^"]+)".*/\1/' || true)"

  if [[ -n "${DMG_URL}" ]]; then
    TMP_DIR="$(mktemp -d)"
    MOUNT_DIR="${TMP_DIR}/mnt"
    DMG_FILE="${TMP_DIR}/Plume_latest.dmg"
    mkdir -p "${MOUNT_DIR}"
    trap 'hdiutil detach -force "${MOUNT_DIR}" >/dev/null 2>&1 || true; rm -rf "${TMP_DIR}"' EXIT

    echo "==> Downloading ${TAG_NAME} from ${DMG_URL}..."
    curl -fL --progress-bar "${DMG_URL}" -o "${DMG_FILE}"
    xattr -cr "${DMG_FILE}" 2>/dev/null || true

    echo "==> Mounting ${DMG_FILE}..."
    hdiutil attach "${DMG_FILE}" -mountpoint "${MOUNT_DIR}" -nobrowse -quiet

    echo "==> Installing /Applications/Plume.app (preserving TCC & signing identity)..."
    rm -rf /Applications/Plume.app
    cp -R "${MOUNT_DIR}/Plume.app" /Applications/Plume.app
    xattr -cr /Applications/Plume.app 2>/dev/null || true

    BIN_DIR="/usr/local/bin"
    if [[ ! -w "${BIN_DIR}" ]]; then
      BIN_DIR="${HOME}/.local/bin"
      mkdir -p "${BIN_DIR}"
    fi
    ln -sfn /Applications/Plume.app/Contents/Resources/plume/bin/plumectl "${BIN_DIR}/plumectl"
    ln -sfn /Applications/Plume.app/Contents/Resources/plume/bin/plumectl "${BIN_DIR}/plume"

    echo "✓ Installed Plume ${TAG_NAME} -> /Applications/Plume.app"
    echo "✓ CLI linked: ${BIN_DIR}/plumectl (alias: plume)"
    exit 0
  fi

  echo "==> No .dmg asset found yet; falling back to source installer..."
fi

# Linux (and macOS fallback): prefer native .deb/.rpm if root + release asset available
if [[ "${OS}" == "Linux" && "$(id -u)" -eq 0 ]]; then
  RELEASE_JSON="$(curl -fsSL "https://api.github.com/repos/${REPO}/releases/latest" 2>/dev/null || true)"
  if command -v apt-get >/dev/null 2>&1; then
    DEB_URL="$(printf '%s' "${RELEASE_JSON}" | grep '"browser_download_url":' | grep '\.deb"' | head -n1 | sed -E 's/.*"browser_download_url": *"([^"]+)".*/\1/' || true)"
    if [[ -n "${DEB_URL}" ]]; then
      TMP_DEB="$(mktemp --suffix=.deb)"
      curl -fL "${DEB_URL}" -o "${TMP_DEB}"
      apt-get install -y "${TMP_DEB}"
      rm -f "${TMP_DEB}"
      echo "✓ Installed plumectl via .deb package"
      exit 0
    fi
  elif command -v dnf >/dev/null 2>&1; then
    RPM_URL="$(printf '%s' "${RELEASE_JSON}" | grep '"browser_download_url":' | grep '\.rpm"' | head -n1 | sed -E 's/.*"browser_download_url": *"([^"]+)".*/\1/' || true)"
    if [[ -n "${RPM_URL}" ]]; then
      TMP_RPM="$(mktemp --suffix=.rpm)"
      curl -fL "${RPM_URL}" -o "${TMP_RPM}"
      dnf install -y "${TMP_RPM}"
      rm -f "${TMP_RPM}"
      echo "✓ Installed plumectl via .rpm package"
      exit 0
    fi
  fi
fi

# Distro-agnostic fallback
curl -fsSL "https://raw.githubusercontent.com/${REPO}/main/packaging/linux/install.sh" | env PREFIX="${PREFIX}" bash
