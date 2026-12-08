# Phase 35 — Polyglot Reverse Proxy (`--upstream`)

## Objective

Enable Plume to serve non-PHP applications (Node.js, Rust, Go, Java, .NET, Python) natively behind local `.test` domains and TLS with WebSocket upgrade support:
- Add `--upstream=<http(s)://host:port>` and `--clear-upstream` to `plumectl site add/update`, `site list --json`, and `site check` (`lib/commands/site.sh`).
- Render WebSocket-ready `proxy_pass` blocks in Nginx and `reverse_proxy` blocks in Caddy without PHP-FPM (`lib/common/sites.sh`).
- Wire `upstream` and `clear_upstream` through `POST /api/v1/sites` and `PUT /api/v1/sites/{id}` in `routes.rs` and the Sites & Projects modal/inspector UI (`SitesView.tsx`).

## Status

- `done` (2026-12-08)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-166

## Gate Checklist

- [x] `tests/phase35_polyglot_proxy_smoke.sh` passes
- [x] `cargo test --manifest-path desktop/Cargo.toml -p plume-api` passes
- [x] `npm --prefix desktop/ui run build` passes
- [x] Documentation updated (`docs/commands/site.md`, `docs/contracts/local-api-contract.md`)
- [x] Decision log D-166 recorded
