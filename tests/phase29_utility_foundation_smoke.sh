#!/usr/bin/env bash
# Phase 29 smoke: fast-path (zero side effects), shell completions, install.sh runtime payload + --uninstall, formula & CI checks.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

TMP_ROOT="$(mktemp -d)"
cleanup() { rm -rf "${TMP_ROOT}"; }
trap cleanup EXIT

HOME_DIR="${TMP_ROOT}/home"
STATE_DIR="${TMP_ROOT}/state"
mkdir -p "${HOME_DIR}"

# 1. Fast-path: version, --json version, help, completion must NOT create ~/.config/plume or STATE_DIR
out_ver="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl version)"
expected_ver="$(tr -d '[:space:]' < "${ROOT_DIR}/VERSION")"
[[ "${out_ver}" == "plumectl ${expected_ver}" ]] || {
  echo "version mismatch: ${out_ver}" >&2
  exit 1
}

out_json="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl --json version)"
grep -Fq "\"version\":\"${expected_ver}\"" <<< "${out_json}" || {
  echo "json version mismatch: ${out_json}" >&2
  exit 1
}

out_help="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl --help)"
grep -Fq "completion <bash|zsh|fish>" <<< "${out_help}" || {
  echo "help missing completion entry" >&2
  exit 1
}

# 2. Completions (bash, zsh, fish) + bash syntax validation + error handling
comp_bash="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl completion bash)"
grep -Fq "complete -F _plumectl_completions plumectl" <<< "${comp_bash}" || {
  echo "bash completion missing complete registration" >&2
  exit 1
}
bash -n <<< "${comp_bash}"

comp_zsh="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl completion zsh)"
grep -Fq "#compdef plumectl plume" <<< "${comp_zsh}" || {
  echo "zsh completion missing #compdef" >&2
  exit 1
}

comp_fish="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl completion fish)"
grep -Fq "__fish_use_subcommand" <<< "${comp_fish}" || {
  echo "fish completion missing __fish_use_subcommand" >&2
  exit 1
}

set +e
HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl completion >/dev/null 2>&1
rc_missing=$?
HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" bash ./bin/plumectl completion pwsh >/dev/null 2>&1
rc_bad=$?
set -e
[[ "${rc_missing}" -eq 2 ]] || { echo "expected exit 2 for missing shell, got ${rc_missing}" >&2; exit 1; }
[[ "${rc_bad}" -eq 2 ]] || { echo "expected exit 2 for unsupported shell, got ${rc_bad}" >&2; exit 1; }

# Verify zero filesystem side effects from all fast-path invocations
[[ ! -e "${HOME_DIR}/.config/plume" ]] || { echo "fast-path unexpectedly created ~/.config/plume" >&2; exit 1; }
[[ ! -e "${STATE_DIR}" ]] || { echo "fast-path unexpectedly created PLUME_STATE_DIR" >&2; exit 1; }

# 3. packaging/linux/install.sh offline install (runtime payload only) + --uninstall
PREFIX_DIR="${TMP_ROOT}/prefix"
PREFIX="${PREFIX_DIR}" PLUME_LOCAL_SRC="${ROOT_DIR}" bash ./packaging/linux/install.sh >/dev/null
[[ -L "${PREFIX_DIR}/bin/plumectl" ]] || { echo "installed plumectl symlink missing" >&2; exit 1; }
[[ -L "${PREFIX_DIR}/bin/plume" ]] || { echo "installed plume alias missing" >&2; exit 1; }
[[ ! -e "${PREFIX_DIR}/libexec/plume/tests" ]] || { echo "install.sh should not copy tests/" >&2; exit 1; }
[[ ! -e "${PREFIX_DIR}/libexec/plume/implementation" ]] || { echo "install.sh should not copy implementation/" >&2; exit 1; }

inst_ver="$(HOME="${HOME_DIR}" PLUME_STATE_DIR="${STATE_DIR}" "${PREFIX_DIR}/bin/plume" version)"
[[ "${inst_ver}" == "plumectl ${expected_ver}" ]] || { echo "installed plume version mismatch: ${inst_ver}" >&2; exit 1; }

PREFIX="${PREFIX_DIR}" bash ./packaging/linux/install.sh --uninstall >/dev/null
[[ ! -e "${PREFIX_DIR}/bin/plumectl" ]] || { echo "uninstall left bin/plumectl" >&2; exit 1; }
[[ ! -e "${PREFIX_DIR}/bin/plume" ]] || { echo "uninstall left bin/plume" >&2; exit 1; }
[[ ! -e "${PREFIX_DIR}/libexec/plume" ]] || { echo "uninstall left libexec/plume" >&2; exit 1; }

# 4. Formula sync & runtime-only payload + CI matrix + tracker hygiene
cmp -s Formula/plumectl.rb packaging/homebrew/plumectl.rb || {
  echo "Formula/plumectl.rb and packaging/homebrew/plumectl.rb diverged" >&2
  exit 1
}
if grep -Fq 'Dir["*"]' Formula/plumectl.rb; then
  echo "Formula/plumectl.rb still installs Dir[\"*\"]" >&2
  exit 1
fi
grep -Fq "generate_completions_from_executable" Formula/plumectl.rb || {
  echo "Formula/plumectl.rb missing generate_completions_from_executable" >&2
  exit 1
}
grep -Fq "macos-latest" .github/workflows/smoke-tests.yml || {
  echo "smoke-tests.yml missing macos-latest" >&2
  exit 1
}
grep -Fq "run_smoke_suite.sh --release" .github/workflows/smoke-tests.yml || {
  echo "smoke-tests.yml should call run_smoke_suite.sh --release" >&2
  exit 1
}
if grep -Fq "/Users/" implementation/phase-tracker.md; then
  echo "implementation/phase-tracker.md still contains hardcoded /Users/ paths" >&2
  exit 1
fi

echo "phase29-utility-foundation-smoke:ok"
