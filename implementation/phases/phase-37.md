# Phase 37 — Interactive PHP & Runtime Management

## Objective

Upgrade the Desktop/Web Runtimes view from a read-only runtime scanner to an interactive PHP version and extension control panel backed by the Local HTTP API:
- Update `GET /api/v1/php` (`--json` output) and add `POST /api/v1/php/install`, `GET /api/v1/php/ext`, and `POST /api/v1/php/ext/sync` with strict `X.Y` version validation and `read`/`admin` scope checks in `desktop/crates/plume-api/src/routes.rs`.
- Add `listPhp`, `setPhpDefault`, `installPhp`, `phpExtResolve`, and `phpExtSync` typed API helpers in `desktop/ui/src/lib/api.ts`.
- Add an interactive **PHP Sürümleri & Eklentiler** panel in `desktop/ui/src/components/RuntimesView.tsx` (wired via `apiConnected` in `App.tsx`) alongside the polyglot runtime inventory.

## Status

- `done` (2026-12-08)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-168

## Gate Checklist

- [x] `cargo test --manifest-path desktop/Cargo.toml -p plume-api` passes (3/3)
- [x] `npm --prefix desktop/ui run build` passes (`tsc -b && vite build`)
- [x] API contract updated (`docs/contracts/local-api-contract.md`)
- [x] Decision log D-168 recorded
