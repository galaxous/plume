# Phase 31 — Ecosystem Services (`meilisearch`, `minio`, `reverb` Native Drivers)

## Objective

Promote `meilisearch` and `minio` from registry-only toggles (D-146) to full native host drivers (macOS Homebrew + Linux binary/detached daemon + HTTP health probes + credentials/URLs), and add native Laravel `reverb` WebSocket runtime management.

## Status

- `done` (2026-12-02)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-162

## Scope & Checklist

- [x] Remove `meilisearch` and `minio` from `plume_native_host_registry_only_service` in `lib/services/native_host_provision.sh`
- [x] Add `meilisearch`, `minio`, and `reverb` to `lib/services/native_host_service_drivers.sh`
- [x] Register `reverb` in `lib/services/registry.sh`, `services url` / `services credentials`
- [x] Update `docs/operations/native-stack-os-matrix.md`, `implementation/10-herd-parity-and-beyond.md`
- [x] Add hermetic `tests/phase31_ecosystem_services_smoke.sh` + update `tests/phase21_queue_honesty_smoke.sh` + wire into `tests/run_smoke_suite.sh`

## Gate Checklist

- [x] `tests/phase31_ecosystem_services_smoke.sh` passes
- [x] `phase21_queue_honesty_smoke.sh`, `phase29`, `phase30` pass
- [x] Docs & OS matrix updated
- [x] Decision log D-162 recorded
- [x] `implementation/phase-tracker.md` marked `done`
