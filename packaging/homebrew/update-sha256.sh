#!/usr/bin/env bash
# Update sha256 digest in Formula/plumectl.rb and packaging/homebrew/plumectl.rb.
# Usage:
#   ./packaging/homebrew/update-sha256.sh v0.3.0                  # downloads release tarball and computes sha256
#   ./packaging/homebrew/update-sha256.sh v0.3.0 <64-hex-sha256> # writes provided sha256 without network
set -euo pipefail

ROOT_DIR="${PLUME_FORMULA_ROOT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
RELEASE_TAG="${1:-}"
GIVEN_SHA="${2:-}"

[[ -n "${RELEASE_TAG}" ]] || {
  echo "usage: $0 vX.Y.Z [sha256]" >&2
  exit 2
}
[[ "${RELEASE_TAG}" == v* ]] || {
  echo "RELEASE_TAG must start with v (got: ${RELEASE_TAG})" >&2
  exit 2
}

REPO_SLUG="${PLUME_GITHUB_SLUG:-galaxous/plume}"
ARCHIVE_URL="https://github.com/${REPO_SLUG}/archive/refs/tags/${RELEASE_TAG}.tar.gz"

SHA256="${GIVEN_SHA}"
if [[ -z "${SHA256}" ]]; then
  command -v curl >/dev/null 2>&1 || { echo "curl required" >&2; exit 2; }
  if command -v shasum >/dev/null 2>&1; then
    SHA256="$(curl -fsSL "${ARCHIVE_URL}" | shasum -a 256 | awk '{print $1}')"
  elif command -v sha256sum >/dev/null 2>&1; then
    SHA256="$(curl -fsSL "${ARCHIVE_URL}" | sha256sum | awk '{print $1}')"
  else
    echo "shasum or sha256sum required" >&2
    exit 2
  fi
fi

if [[ ! "${SHA256}" =~ ^[0-9a-fA-F]{64}$ ]]; then
  echo "invalid sha256 digest: ${SHA256}" >&2
  exit 2
fi

FORMULA_FILES=(
  "${ROOT_DIR}/Formula/plumectl.rb"
  "${ROOT_DIR}/packaging/homebrew/plumectl.rb"
)

patch_sha() {
  local file="$1"
  [[ -f "${file}" ]] || { echo "missing formula: ${file}" >&2; exit 1; }
  local tmp
  tmp="$(mktemp)"
  awk -v sha="${SHA256}" '
    /^[[:space:]]*sha256[[:space:]]+/ {
      match($0, /^[[:space:]]*/)
      printf "%ssha256 \"%s\"\n", substr($0, 1, RLENGTH), sha
      next
    }
    { print }
  ' "${file}" > "${tmp}"
  mv -f "${tmp}" "${file}"
}

for f in "${FORMULA_FILES[@]}"; do
  patch_sha "${f}"
  grep -Fq "sha256 \"${SHA256}\"" "${f}" || { echo "sha256 patch failed in ${f}" >&2; exit 1; }
  echo "Updated sha256 → ${f}"
done

echo "update-sha256:ok ${RELEASE_TAG} ${SHA256}"
