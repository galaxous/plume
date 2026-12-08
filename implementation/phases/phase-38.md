# Phase 38 — Docs & CI v1.0 Readiness

## Objective

Bring CI pipelines, man-page documentation, and VitePress configuration up to date with all Phase 33–37 features:
- Add `desktop-ci` job to `.github/workflows/smoke-tests.yml` to test `plume-api` (`cargo test -p plume-api`) and verify the Desktop/Web UI build (`npm --prefix desktop/ui run build`) on every push and PR.
- Update `packaging/man/plumectl.1` with `api`, `gui`/`open`, `trust`/`untrust`, and polyglot `site --upstream` reverse proxy entries.
- Verify `docs/.vitepress/config.mjs` syntax and documentation sidebar consistency.

## Status

- `done` (2026-12-08)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-169

## Gate Checklist

- [x] `.github/workflows/smoke-tests.yml` includes `desktop-ci`
- [x] `packaging/man/plumectl.1` updated with v0.6.0 / v1.0 command coverage
- [x] `node --check docs/.vitepress/config.mjs` passes
- [x] Decision log D-169 recorded
