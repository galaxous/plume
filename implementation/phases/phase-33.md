# Phase 33 — Native Desktop Control Center, Web UI & Local HTTP REST API

## Objective

Deliver a native macOS & Linux GUI control center alongside a loopback-only HTTP REST API (`127.0.0.1:4177`) so both developers and local companion services can manage Plume natively:
- `plumectl api status|token create|list|revoke` backed by SHA-256 hashed scoped Bearer tokens (`read`, `services:write`, `sites:write`, `admin`) in SQLite (`api_tokens`).
- Embedded Rust/Axum daemon (`plume-apid`) and Tauri v2 Desktop shell (`plume-app`) with System Tray and ephemeral per-session internal authentication for zero-friction desktop usage.
- React + Vite + Tailwind Minimalist Native Glass UI covering Dashboard, Services (with optimistic state, credentials inspector, Web UI launchers, DB engine switching, live 2s auto-tail logs), Sites & Projects (3-tab Project Inspector for runtime/HTTPS/Horizon, project `.env` & `plume.yml`, and Nginx vhost editing + stale site pruning), Workers & Cron, Config & Backups, Runtimes, DNS & HTTPS, API & Tokens, and Doctor/Settings.

## Status

- `done` (2026-12-07)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-164

## Scope & Checklist

- [x] SQLite `api_tokens` schema in `lib/common/state_db.sh` + `lib/commands/api.sh`
- [x] Rust workspace `desktop/` (`crates/plume-api` + `crates/plume-app`) with loopback-only Axum REST router and Tauri v2 native window + System Tray
- [x] React/Tailwind UI (`desktop/ui/`) with live service/site/worker/config/backup management
- [x] Fix `site list --json` and `site modes --json` closing brace bug in `lib/commands/site.sh` + add `horizon` and `path_exists` metadata
- [x] Command & contract documentation: `docs/commands/api.md`, `docs/contracts/local-api-contract.md`, `docs/operations/desktop-and-local-api.md`
- [x] Hermetic smoke test `tests/phase33_local_api_smoke.sh` + Rust unit tests (`cargo test`)

## Gate Checklist

- [x] `tests/phase33_local_api_smoke.sh` passes
- [x] `cargo test --manifest-path desktop/Cargo.toml` passes
- [x] `npm --prefix desktop/ui run build` passes
- [x] Live browser E2E verification on `http://localhost:5177/` against `http://127.0.0.1:4177` passes
- [x] Decision log D-164 recorded
- [x] `implementation/phase-tracker.md` marked `done`
