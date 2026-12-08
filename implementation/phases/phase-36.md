# Phase 36 — Native Desktop UX Polish & `plumectl gui` / `plumectl open` CLI Command

## Objective

Polish the native Tauri v2 Desktop Control Center window/tray ergonomics and add a first-class CLI launcher:
- Handle macOS Dock icon click (`RunEvent::Reopen`) in `desktop/crates/plume-app/src/main.rs` to unhide and focus the Control Center window after Close-to-Tray.
- Add an **Open Web UI (`http://127.0.0.1:<port>`)** System Tray menu action.
- Add `plumectl gui` (alias `plumectl open`) in `lib/commands/gui.sh` supporting `--web`, `--port`, `--dry-run`, and `--json`, registered in `lib/bootstrap.sh` and `lib/commands/help.sh`.

## Status

- `done` (2026-12-08)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-167

## Gate Checklist

- [x] `cargo check --manifest-path desktop/Cargo.toml --bin plume-app` passes
- [x] `tests/phase36_gui_command_smoke.sh` passes
- [x] Documentation created (`docs/commands/gui.md`, `docs/.vitepress/config.mjs`, `lib/commands/help.sh`)
- [x] Decision log D-167 recorded
