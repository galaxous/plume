# Phase 34 — Hybrid Privilege Trust (`plumectl trust`) & CLI 10x–23x Performance Optimization

## Objective

Eliminate repeated interactive `sudo` prompts for port 80/443/53 web/DNS reloads across CLI, Desktop, and Local API, and eliminate multi-second bash subprocess bottlenecks on hot CLI paths:
- Add `plumectl trust [status] [--dry-run] [--gui]` and `plumectl untrust` (`lib/commands/trust.sh`) generating a `visudo -cf`-validated, strictly allowlisted `/etc/sudoers.d/plume` rule (macOS Touch ID / `osascript` & Linux `pkexec` GUI support; zero `NOPASSWD: ALL`, `env`, or shell wrappers).
- Integrate direct `sudo -n "$@"` allowlist execution into `lib/common/sites.sh` and `lib/services/native_host_service_drivers.sh`, plus `/api/v1/trust` endpoints and Desktop Settings UI toggle.
- Optimize CLI startup and `services status` hot paths (`lib/common/services_manifest.sh`, `lib/common/env.sh`, `lib/services/registry.sh`, `lib/services/native_supervisor.sh`), cutting `mode current` from ~11.8s to ~0.51s (23x speedup), `site list` from ~12.1s to ~0.75s (16x speedup), and `services status` from ~13.9s to ~1.32s (10.5x speedup).

## Status

- `done` (2026-12-07)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-165

## Scope & Checklist

- [x] `lib/commands/trust.sh` (`trust`, `trust status`, `untrust`, `--dry-run`, `--gui`, `--json`)
- [x] Passwordless `sudo -n` allowlist integration in `lib/common/sites.sh` and `lib/services/native_host_service_drivers.sh`
- [x] `/api/v1/trust` (`GET`, `POST`, `DELETE`) in `desktop/crates/plume-api/src/routes.rs` + Desktop UI Settings card + `.dmg` first-launch hook
- [x] Single-pass pure-bash `services.yml` cache, pre-indexed `.env` & alias lookup, single `lsof` port snapshot cache, and cached `supervisorctl status` probe
- [x] Documentation: `docs/commands/trust.md`, simplified `README.md`, VitePress sidebar updates
- [x] Hermetic smoke test `tests/phase34_trust_privilege_smoke.sh` wired into `tests/run_smoke_suite.sh`

## Gate Checklist

- [x] `tests/phase34_trust_privilege_smoke.sh` passes
- [x] Release smoke suite passes
- [x] `bash -n` passes on all modified scripts
- [x] Decision log D-165 recorded
- [x] `implementation/phase-tracker.md` marked `done`
