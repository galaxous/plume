#!/usr/bin/env bash
# Build a code-signed macOS App Bundle (Plume.app) and Drag-and-Drop universal .dmg.
# Preserves macOS TCC & Keychain identity across upgrades by signing with a persistent
# certificate (CODESIGN_IDENTITY / "Plume Developer") and fixed bundle identifier.
#
# Usage:
#   ./packaging/macos/build-dmg.sh [--out-dir=dist/dmg] [--skip-dmg]
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "${ROOT_DIR}"

OUT_DIR="${ROOT_DIR}/dist/dmg"
SKIP_DMG="false"

for arg in "$@"; do
  case "${arg}" in
    --out-dir=*) OUT_DIR="${arg#*=}" ;;
    --skip-dmg) SKIP_DMG="true" ;;
    -h|--help)
      echo "Usage: $0 [--out-dir=dist/dmg] [--skip-dmg]"
      exit 0
      ;;
    *)
      echo "Unknown option: ${arg}" >&2
      exit 2
      ;;
  esac
done

APP_NAME="Plume"
BUNDLE_ID="com.galaxous.plume"

# Version resolution: APP_VERSION > GITHUB_REF_NAME (v*) > VERSION file
if [[ -n "${APP_VERSION:-}" ]]; then
  VERSION="${APP_VERSION#v}"
elif [[ -n "${GITHUB_REF_NAME:-}" && "${GITHUB_REF_NAME}" == v* ]]; then
  VERSION="${GITHUB_REF_NAME#v}"
else
  VERSION="$(tr -d '[:space:]' < "${ROOT_DIR}/VERSION")"
fi
[[ -n "${VERSION}" ]] || VERSION="0.0.0-dev"

STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "${STAGE_DIR}" 2>/dev/null || true' EXIT

APP_BUNDLE="${STAGE_DIR}/${APP_NAME}.app"
DMG_PATH="${OUT_DIR}/${APP_NAME}_${VERSION}_universal.dmg"

mkdir -p \
  "${APP_BUNDLE}/Contents/MacOS" \
  "${APP_BUNDLE}/Contents/Resources/plume" \
  "${APP_BUNDLE}/Contents/Resources/completions" \
  "${APP_BUNDLE}/Contents/Resources/man" \
  "${OUT_DIR}"

echo "==> [1/4] Staging Plume runtime payload (${VERSION})..."
for item in bin lib templates VERSION LICENSE README.md .env.example; do
  if [[ -e "${ROOT_DIR}/${item}" ]]; then
    cp -R "${ROOT_DIR}/${item}" "${APP_BUNDLE}/Contents/Resources/plume/"
  fi
done
chmod +x "${APP_BUNDLE}/Contents/Resources/plume/bin/plumectl"

HAS_DESKTOP_BIN="false"
DESKTOP_RELEASE_BIN="${PLUME_DESKTOP_BIN:-${ROOT_DIR}/desktop/target/release/plume-app}"
if [[ -f "${DESKTOP_RELEASE_BIN}" ]]; then
  cp "${DESKTOP_RELEASE_BIN}" "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app"
  chmod +x "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app"
  HAS_DESKTOP_BIN="true"
  echo "    Embedded native Tauri Desktop binary: ${DESKTOP_RELEASE_BIN}"
fi
if [[ -d "${ROOT_DIR}/desktop/ui/dist" ]]; then
  cp -R "${ROOT_DIR}/desktop/ui/dist" "${APP_BUNDLE}/Contents/Resources/plume/ui-dist"
  echo "    Embedded Web UI static bundle: desktop/ui/dist"
fi

# Generate shell completions + copy man page
bash "${ROOT_DIR}/bin/plumectl" completion bash > "${APP_BUNDLE}/Contents/Resources/completions/plumectl.bash"
bash "${ROOT_DIR}/bin/plumectl" completion zsh > "${APP_BUNDLE}/Contents/Resources/completions/_plumectl"
bash "${ROOT_DIR}/bin/plumectl" completion fish > "${APP_BUNDLE}/Contents/Resources/completions/plumectl.fish"
if [[ -f "${ROOT_DIR}/packaging/man/plumectl.1" ]]; then
  cp "${ROOT_DIR}/packaging/man/plumectl.1" "${APP_BUNDLE}/Contents/Resources/man/plumectl.1"
fi
if [[ -f "${ROOT_DIR}/desktop/crates/plume-app/icons/icon.icns" ]]; then
  cp "${ROOT_DIR}/desktop/crates/plume-app/icons/icon.icns" "${APP_BUNDLE}/Contents/Resources/Plume.icns"
fi

# Main App Bundle executable:
# When the native Tauri Mach-O binary is present, place it directly at Contents/MacOS/Plume
# so macOS Menu Bar Extras (NSStatusBar), Dock icon, and TCC bind directly to com.galaxous.plume.
if [[ "${HAS_DESKTOP_BIN}" == "true" ]]; then
  cp "${DESKTOP_RELEASE_BIN}" "${APP_BUNDLE}/Contents/MacOS/Plume"
  chmod +x "${APP_BUNDLE}/Contents/MacOS/Plume"
  rm -f "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app"
else
  # CLI-only fallback wrapper (double-click links plumectl + plume into PATH)
  cat > "${APP_BUNDLE}/Contents/MacOS/Plume" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
MACOS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLI="${MACOS_DIR}/../Resources/plume/bin/plumectl"
TARGET_DIR="/usr/local/bin"
if [[ ! -w "${TARGET_DIR}" ]]; then
  TARGET_DIR="${HOME}/.local/bin"
  mkdir -p "${TARGET_DIR}"
fi
ln -sfn "${CLI}" "${TARGET_DIR}/plumectl"
ln -sfn "${CLI}" "${TARGET_DIR}/plume"
if [[ ! -f "/etc/sudoers.d/plume" ]]; then
  "${CLI}" trust --gui >/dev/null 2>&1 || true
fi
if command -v osascript >/dev/null 2>&1; then
  osascript -e "display notification \"plumectl linked to ${TARGET_DIR}/plumectl\" with title \"Plume\"" >/dev/null 2>&1 || true
fi
EOF
  chmod +x "${APP_BUNDLE}/Contents/MacOS/Plume"
fi

cat > "${APP_BUNDLE}/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>en</string>
    <key>CFBundleDisplayName</key>
    <string>${APP_NAME}</string>
    <key>CFBundleExecutable</key>
    <string>Plume</string>
    <key>CFBundleIconFile</key>
    <string>Plume</string>
    <key>CFBundleIdentifier</key>
    <string>${BUNDLE_ID}</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>${APP_NAME}</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>${VERSION}</string>
    <key>CFBundleVersion</key>
    <string>${VERSION}</string>
    <key>LSMinimumSystemVersion</key>
    <string>13.0</string>
    <key>LSUIElement</key>
    <$(if [[ "${HAS_DESKTOP_BIN}" == "true" ]]; then echo "false"; else echo "true"; fi)/>
</dict>
</plist>
EOF

echo "==> [2/4] Code Signing (${APP_NAME}.app)..."
if [[ "$(uname -s)" == "Darwin" ]] && command -v codesign >/dev/null 2>&1; then
  if [[ -n "${CODESIGN_IDENTITY:-}" ]]; then
    SIGN_IDENTITY="${CODESIGN_IDENTITY}"
  elif security find-identity -v -p codesigning 2>/dev/null | grep -q '"Plume Developer"'; then
    SIGN_IDENTITY="Plume Developer"
  elif security find-identity -v -p codesigning 2>/dev/null | grep -q '"Developer ID Application:'; then
    SIGN_IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null | grep '"Developer ID Application:' | head -n1 | sed -E 's/.*"([^"]+)".*/\1/')"
  else
    SIGN_IDENTITY="-"
  fi
  echo "    Using signing identity: ${SIGN_IDENTITY}"
  xattr -cr "${APP_BUNDLE}" 2>/dev/null || true

  if [[ "${SIGN_IDENTITY}" == "-" ]]; then
    if [[ -f "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app" ]]; then
      codesign --force --sign - "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app"
    fi
    codesign --force --deep --identifier "${BUNDLE_ID}" --sign - "${APP_BUNDLE}"
  else
    if [[ -f "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app" ]]; then
      codesign --force --options runtime --sign "${SIGN_IDENTITY}" "${APP_BUNDLE}/Contents/Resources/plume/bin/plume-app"
    fi
    codesign --force --deep --options runtime --identifier "${BUNDLE_ID}" --sign "${SIGN_IDENTITY}" "${APP_BUNDLE}"
  fi
  codesign --verify --deep --strict --verbose=2 "${APP_BUNDLE}"
else
  SIGN_IDENTITY="-"
  echo "    Non-macOS host detected; skipping codesign."
fi

if [[ "${SKIP_DMG}" == "true" ]]; then
  cp -R "${APP_BUNDLE}" "${OUT_DIR}/${APP_NAME}.app"
  echo "✓ Staged App Bundle: ${OUT_DIR}/${APP_NAME}.app"
  exit 0
fi

echo "==> [3/4] Creating Drag-and-Drop .dmg Installer (${DMG_PATH})..."
DMG_STAGING="${STAGE_DIR}/dmg-root"
mkdir -p "${DMG_STAGING}"
cp -R "${APP_BUNDLE}" "${DMG_STAGING}/"
ln -s /Applications "${DMG_STAGING}/Applications"

rm -f "${DMG_PATH}"
hdiutil create \
  -volname "${APP_NAME}" \
  -srcfolder "${DMG_STAGING}" \
  -ov \
  -format UDZO \
  "${DMG_PATH}"

if [[ "$(uname -s)" == "Darwin" ]] && command -v codesign >/dev/null 2>&1; then
  codesign --force --sign "${SIGN_IDENTITY}" "${DMG_PATH}"
fi

if [[ -n "${APPLE_ID:-}" && -n "${APPLE_APP_SPECIFIC_PASSWORD:-}" && -n "${APPLE_TEAM_ID:-}" ]]; then
  echo "==> [4/4] Submitting DMG to Apple Notary Service (Notarization & Stapling)..."
  xcrun notarytool submit "${DMG_PATH}" \
    --apple-id "${APPLE_ID}" \
    --password "${APPLE_APP_SPECIFIC_PASSWORD}" \
    --team-id "${APPLE_TEAM_ID}" \
    --wait
  xcrun stapler staple "${DMG_PATH}"
  xcrun stapler validate "${DMG_PATH}"
  echo "✓ Apple Notarization & Stapling complete!"
else
  echo "==> [4/4] Notarization skipped (APPLE_ID / APPLE_APP_SPECIFIC_PASSWORD / APPLE_TEAM_ID not set)."
fi

echo "✓ Built Drag-and-Drop DMG: ${DMG_PATH}"
