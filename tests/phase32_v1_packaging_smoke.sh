#!/usr/bin/env bash
# Phase 32 smoke: plumectl(1) man page, nfpm staging (runtime-only + completions + man), Homebrew sha256 updater, release workflow wiring.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

TMP_ROOT="$(mktemp -d)"
cleanup() { rm -rf "${TMP_ROOT}"; }
trap cleanup EXIT

# 1. Man page present and valid header
[[ -f "${ROOT_DIR}/packaging/man/plumectl.1" ]] || { echo "missing packaging/man/plumectl.1" >&2; exit 1; }
grep -Fq '.TH PLUMECTL 1' "${ROOT_DIR}/packaging/man/plumectl.1" || { echo "invalid man page header" >&2; exit 1; }
echo "[PASS] plumectl(1) man page"

# 2. nfpm staging (--stage-only): runtime payload + completions + man page, NO tests/ or implementation/
STAGE_DIR="${TMP_ROOT}/stage"
bash ./packaging/linux/build-packages.sh --stage-only --stage-dir="${STAGE_DIR}" >/dev/null
[[ -x "${STAGE_DIR}/libexec/plume/bin/plumectl" ]] || { echo "staged bin/plumectl missing" >&2; exit 1; }
[[ ! -e "${STAGE_DIR}/libexec/plume/tests" ]] || { echo "staged payload must not include tests/" >&2; exit 1; }
[[ ! -e "${STAGE_DIR}/libexec/plume/implementation" ]] || { echo "staged payload must not include implementation/" >&2; exit 1; }
[[ -s "${STAGE_DIR}/completions/plumectl.bash" ]] || { echo "staged bash completion missing" >&2; exit 1; }
[[ -s "${STAGE_DIR}/completions/_plumectl" ]] || { echo "staged zsh completion missing" >&2; exit 1; }
[[ -s "${STAGE_DIR}/completions/plumectl.fish" ]] || { echo "staged fish completion missing" >&2; exit 1; }
[[ -s "${STAGE_DIR}/man/plumectl.1" ]] || { echo "staged man page missing" >&2; exit 1; }
echo "[PASS] build-packages.sh --stage-only"

# 3. nfpm.yaml structure
grep -Fq 'name: "plumectl"' "${ROOT_DIR}/packaging/linux/nfpm.yaml" || { echo "nfpm.yaml missing name" >&2; exit 1; }
grep -Fq '/usr/share/man/man1/plumectl.1' "${ROOT_DIR}/packaging/linux/nfpm.yaml" || { echo "nfpm.yaml missing man page" >&2; exit 1; }
grep -Fq '/usr/share/zsh/site-functions/_plumectl' "${ROOT_DIR}/packaging/linux/nfpm.yaml" || { echo "nfpm.yaml missing zsh completion" >&2; exit 1; }
echo "[PASS] nfpm.yaml contract"

# 4. update-sha256.sh on temp copy of formulas
FAKE_ROOT="${TMP_ROOT}/repo"
mkdir -p "${FAKE_ROOT}/Formula" "${FAKE_ROOT}/packaging/homebrew"
cp "${ROOT_DIR}/Formula/plumectl.rb" "${FAKE_ROOT}/Formula/plumectl.rb"
cp "${ROOT_DIR}/packaging/homebrew/plumectl.rb" "${FAKE_ROOT}/packaging/homebrew/plumectl.rb"

TEST_SHA="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
PLUME_FORMULA_ROOT_DIR="${FAKE_ROOT}" bash ./packaging/homebrew/update-sha256.sh v0.3.0 "${TEST_SHA}" >/dev/null
grep -Fq "sha256 \"${TEST_SHA}\"" "${FAKE_ROOT}/Formula/plumectl.rb" || { echo "Formula sha256 not updated" >&2; exit 1; }
grep -Fq "sha256 \"${TEST_SHA}\"" "${FAKE_ROOT}/packaging/homebrew/plumectl.rb" || { echo "packaging Formula sha256 not updated" >&2; exit 1; }

set +e
PLUME_FORMULA_ROOT_DIR="${FAKE_ROOT}" bash ./packaging/homebrew/update-sha256.sh v0.3.0 "not-a-sha" >/dev/null 2>&1
rc_bad_sha=$?
set -e
[[ "${rc_bad_sha}" -eq 2 ]] || { echo "expected exit 2 for invalid sha256, got ${rc_bad_sha}" >&2; exit 1; }
echo "[PASS] update-sha256.sh"

# 5. Formula man1 + manual-release.yml wiring
grep -Fq 'man1.install' "${ROOT_DIR}/Formula/plumectl.rb" || { echo "Formula missing man1.install" >&2; exit 1; }
cmp -s "${ROOT_DIR}/Formula/plumectl.rb" "${ROOT_DIR}/packaging/homebrew/plumectl.rb" || { echo "Formula files diverged" >&2; exit 1; }
grep -Fq 'build-packages.sh' "${ROOT_DIR}/.github/workflows/manual-release.yml" || { echo "manual-release.yml missing build-packages.sh" >&2; exit 1; }
grep -Fq 'update-sha256.sh' "${ROOT_DIR}/.github/workflows/manual-release.yml" || { echo "manual-release.yml missing update-sha256.sh" >&2; exit 1; }
grep -Fq 'build-dmg.sh' "${ROOT_DIR}/.github/workflows/manual-release.yml" || { echo "manual-release.yml missing build-dmg.sh" >&2; exit 1; }
echo "[PASS] Formula man1 + manual-release.yml wiring"

# 6. macOS App Bundle staging + Cask + universal install.sh
DMG_OUT="${TMP_ROOT}/dmg-out"
bash ./packaging/macos/build-dmg.sh --skip-dmg --out-dir="${DMG_OUT}" >/dev/null
[[ -x "${DMG_OUT}/Plume.app/Contents/MacOS/Plume" ]] || { echo "Plume.app missing Plume launcher" >&2; exit 1; }
[[ -x "${DMG_OUT}/Plume.app/Contents/Resources/plume/bin/plumectl" ]] || { echo "Plume.app missing plumectl" >&2; exit 1; }
[[ -f "${DMG_OUT}/Plume.app/Contents/Info.plist" ]] || { echo "Plume.app missing Info.plist" >&2; exit 1; }
grep -Fq 'com.galaxous.plume' "${DMG_OUT}/Plume.app/Contents/Info.plist" || { echo "Plume.app missing CFBundleIdentifier" >&2; exit 1; }
[[ -f "${ROOT_DIR}/Casks/plume.rb" ]] || { echo "missing Casks/plume.rb" >&2; exit 1; }
[[ -f "${ROOT_DIR}/packaging/install.sh" ]] || { echo "missing packaging/install.sh" >&2; exit 1; }
bash -n "${ROOT_DIR}/packaging/install.sh"
bash -n "${ROOT_DIR}/packaging/macos/build-dmg.sh"
echo "[PASS] macOS App Bundle + Cask + universal install.sh"

echo "phase32-v1-packaging-smoke:ok"
