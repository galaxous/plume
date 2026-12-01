# Phase 30 — macOS & Linux Parity + Local DX (Wildcard DNS, Trusted HTTPS, Linux Mailpit/Caddy)

## Objective

Bring Plume's local developer experience to Herd/Valet level on both macOS and Linux while closing key OS parity gaps:
- Wildcard `*.test` local DNS (`plumectl dns status|install|uninstall`) via `dnsmasq` + `/etc/resolver/<tld>` (macOS) or `/etc/dnsmasq.d/` + `systemd-resolved` (Linux).
- Trusted local HTTPS (`plumectl security cert trust-ca`) via `mkcert` or Plume Local Root CA installed into macOS Keychain / Linux trust store, with automatic CA-signed certs in `security cert issue`.
- Close Linux native stack parity gaps: native Mailpit support on Linux (binary + detached/systemd daemon) and native Caddy host provisioning (`brew`/`apt`/`dnf`).

## Status

- `done` (2026-12-02)
- Tracker: [phase-tracker.md](../phase-tracker.md)
- ADR: D-161

## Scope & Checklist

- [x] `plumectl dns status|install|uninstall [--tld=test] [--dry-run]` (`lib/commands/dns.sh`) + `docs/commands/dns.md` + `completion.sh` + `help.sh` + VitePress sidebar
- [x] `plumectl security cert trust-ca [--dry-run]` (`mkcert` or Plume Local Root CA + OS trust store) + CA-signed `security cert issue` + `docs/commands/security.md`
- [x] Native Mailpit Linux support (`lib/services/native_host_provision.sh`, `lib/services/native_host_service_drivers.sh`)
- [x] Native Caddy host provision (`brew`/`apt`/`dnf` in `native_host_provision.sh` & `native_host_service_drivers.sh`)
- [x] Update `docs/operations/native-stack-os-matrix.md` (mandatory per AGENTS.md §9)
- [x] `tests/phase30_dx_linux_parity_smoke.sh` (hermetic mock tests for DNS, CA/cert, Linux Mailpit & Caddy) + wired into `tests/run_smoke_suite.sh`

## Gate Checklist

- [x] `tests/phase30_dx_linux_parity_smoke.sh` passes
- [x] `bash -n` passes on all modified scripts
- [x] Command & OS matrix docs updated
- [x] Decision log D-161 recorded
- [x] `implementation/phase-tracker.md` marked `done`
