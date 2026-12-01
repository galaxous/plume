# Phase 29 — Utility Foundation, Fast-Path, Completions & CI Hardening

## Objective

Harden `plumectl` as a responsive, reliable macOS/Linux CLI utility:
- Eliminate heavy bootstrap side effects and startup latency for `version`, `help`, and `completion`.
- Add native shell completions (`bash`, `zsh`, `fish`).
- Clean up Homebrew formula runtime payload and Linux `install.sh` (`--uninstall`, preflight checks).
- Align GitHub Actions CI with `./tests/run_smoke_suite.sh --release`, add `macos-latest` + `ubuntu-latest` matrix and `bash -n` syntax checks.
- Clean up hardcoded local paths in `implementation/phase-tracker.md`.

## Status

- `done` (2026-12-01)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-160

## Scope & Checklist

- [x] `bin/plumectl` / `lib/bootstrap.sh` fast-path for `version`, `help`, and `completion` (no `.env`/`host.env`/SQLite side effects; ~9ms)
- [x] `plumectl completion bash|zsh|fish` command (`lib/commands/completion.sh`) + `docs/commands/completion.md` + VitePress sidebar + `help.sh`
- [x] `Formula/plumectl.rb` & `packaging/homebrew/plumectl.rb`: install only runtime files (`bin`, `lib`, `templates`, `VERSION`, `LICENSE`, `README.md`, `.env.example`) + install generated shell completions
- [x] `packaging/linux/install.sh`: `--uninstall` support, `PLUME_LOCAL_SRC` offline/smoke support, clean runtime-only copy
- [x] `.github/workflows/smoke-tests.yml`: run `./tests/run_smoke_suite.sh --release` on `ubuntu-latest` + `macos-latest` matrix + `bash -n` syntax check
- [x] `implementation/phase-tracker.md`: replace hardcoded `/Users/oguzhan/...` links with relative `./phases/phase-NN.md` paths
- [x] `tests/phase29_utility_foundation_smoke.sh` (hermetic) + wired into `tests/run_smoke_suite.sh`
- [x] macOS hermetic safety: `registry.sh` php-fpm mock driver fallback, `mv -f` + `cp` guards in `native_redis_config.sh` and `native_stack_config_common.sh`

## Gate Checklist

- [x] Smoke tests verified (`phase29_utility_foundation_smoke.sh`, `phase10_e2e_matrix`, `phase11_e2e_matrix`, `phase13`–`phase29`)
- [x] `docs/commands/completion.md` and `docs/operations/install.md` updated
- [x] Decision log D-160 recorded
- [x] `implementation/phase-tracker.md` marked `done`
