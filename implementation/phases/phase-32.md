# Phase 32 — v1.0 Packaging & Release Automation (`.deb`/`.rpm`, Man Page, Homebrew SHA-256)

## Objective

Complete Plume's cross-platform distribution surface for macOS and Linux:
- Add `plumectl(1)` man page installed by Homebrew and Linux packages.
- Add `nfpm` configuration (`packaging/linux/nfpm.yaml`) and staging/build script (`packaging/linux/build-packages.sh`) for native `.deb` and `.rpm` packages (including shell completions and man page).
- Add `packaging/homebrew/update-sha256.sh` and wire post-release Homebrew `sha256` sync + `.deb`/`.rpm` GitHub Release asset uploads into `.github/workflows/manual-release.yml`.

## Status

- `done` (2026-12-02)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-163

## Scope & Checklist

- [x] `packaging/man/plumectl.1` man page + install in `Formula/plumectl.rb` and `packaging/homebrew/plumectl.rb`
- [x] `packaging/linux/nfpm.yaml` + `packaging/linux/build-packages.sh` (`--stage-only` + `.deb`/`.rpm` build)
- [x] `packaging/homebrew/update-sha256.sh` (patches `sha256` in both formula files)
- [x] `.github/workflows/manual-release.yml`: build & upload `.deb`/`.rpm` release assets + post-release Homebrew `sha256` sync
- [x] Update `docs/operations/install.md` with `.deb`/`.rpm` and `man plumectl`
- [x] Add hermetic `tests/phase32_v1_packaging_smoke.sh` + wire into `tests/run_smoke_suite.sh`

## Gate Checklist

- [x] `tests/phase32_v1_packaging_smoke.sh` passes
- [x] `tests/phase28_release_version_smoke.sh`, `phase29`, `phase30`, `phase31` pass
- [x] `bash -n` passes on all scripts
- [x] Decision log D-163 recorded
- [x] `implementation/phase-tracker.md` marked `done`
