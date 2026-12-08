# Phase Tracker (Single Source of Truth)

This file tracks the progress status of all phases in one place.
After every PR/commit, update the relevant row and phase file.

## Status Legend

- `not-started`
- `in-progress`
- `blocked`
- `done`
- `beta-frozen`

## Master Board

| Phase | Name | Status | Owner | Started | Target | Completed | Checklist |
|---|---|---|---|---|---|---|---|
| 1 | Foundation & Repo Standards | done | @team | 2026-03-06 | 2026-03-06 | 2026-03-06 | [phase-01](./phases/phase-01.md) |
| 2 | CLI Core & Router | done | @team | 2026-03-06 | 2026-03-06 | 2026-03-06 | [phase-02](./phases/phase-02.md) |
| 3 | OS Detection & Core Prereq Guard | done | @team | 2026-03-06 | 2026-03-06 | 2026-03-06 | [phase-03](./phases/phase-03.md) |
| 4 | Site Registry & Onboarding | done | @team | 2026-03-06 | 2026-03-07 | 2026-03-07 | [phase-04](./phases/phase-04.md) |
| 5 | Multi-Webserver Parity | done | @team | 2026-03-07 | 2026-03-07 | 2026-03-07 | [phase-05](./phases/phase-05.md) |
| 6 | Native Service Orchestration | done | @team | 2026-03-07 | 2026-03-07 | 2026-03-07 | [phase-06](./phases/phase-06.md) |
| 7 | Docker-Lite Mode | beta-frozen | @team | 2026-03-07 | 2026-03-10 | 2026-03-10 | [phase-07](./phases/phase-07.md) |
| 8 | Laradock Bridge Mode | done | @team | 2026-03-10 | 2026-03-11 | 2026-04-03 | [phase-08](./phases/phase-08.md) |
| 9 | Observability, Ops, Production | done | @team | 2026-04-03 | 2026-04-03 | 2026-04-03 | [phase-09](./phases/phase-09.md) |
| 10 | Stabilization, Release, Adapter-Readiness | done | @team | 2026-04-03 | 2026-04-04 | 2026-04-03 | [phase-10](./phases/phase-10.md) |
| 11 | Native Adapter Contract Parity | done | @team | 2026-04-03 | 2026-04-05 | 2026-07-25 | [phase-11](./phases/phase-11.md) |
| 12 | Native Host Service Provisioning | done | @team | 2026-07-25 | 2026-07-26 | 2026-07-25 | [phase-12](./phases/phase-12.md) |
| 13 | Deploy Apply + Operate Journey | done | @team | 2026-07-25 | 2026-07-26 | 2026-07-25 | [phase-13](./phases/phase-13.md) |
| 14 | CI, Golden Contract, Release Packaging | done | @team | 2026-07-25 | 2026-07-26 | 2026-07-25 | [phase-14](./phases/phase-14.md) |
| 15 | Scheduler, Queue Ops & Manifest Alignment | done | @team | 2026-07-28 | 2026-07-28 | 2026-07-28 | [phase-15](./phases/phase-15.md) |
| 16 | Project plume.yml v2 (MVP) | done | @team | 2026-07-28 | TBD | 2026-07-29 | [phase-16](./phases/phase-16.md) |
| 17 | Native Stack Host Parity | done | @team | 2026-08-04 | TBD | 2026-08-04 | [phase-17](./phases/phase-17.md) |
| 18 | Native pgAdmin (PostgreSQL UI) | done | @team | 2026-08-07 | 2026-08-07 | 2026-08-07 | [phase-18](./phases/phase-18.md) |
| 19 | Native service contract (Laradock-container UX) | done | @team | 2026-08-12 | 2026-08-12 | 2026-08-12 | [phase-19](./phases/phase-19.md) |
| 20 | Native cache/broker (memcached + webuis) | done | @team | 2026-08-12 | 2026-08-12 | 2026-08-12 | [phase-20](./phases/phase-20.md) |
| 21 | Queue honesty + ecosystem backlog | done | @team | 2026-08-12 | 2026-08-12 | 2026-08-12 | [phase-21](./phases/phase-21.md) |
| 22 | Native supervisor + Horizon worker | done | @team | 2026-08-18 | 2026-08-18 | 2026-08-18 | [phase-22](./phases/phase-22.md) |
| 23 | Supervisor doctor + upgrade --force + program conf | done | @team | 2026-08-30 | 2026-08-30 | 2026-08-30 | [phase-23](./phases/phase-23.md) |
| 27 | Composer + Node workspace CLI (Herd P4) | done | @team | 2026-09-27 | 2026-09-29 | 2026-09-29 | [phase-27](./phases/phase-27.md) |
| 28 | Release packaging (Herd P3) | done | @team | 2026-09-29 | 2026-09-29 | 2026-09-29 | [phase-28](./phases/phase-28.md) |
| 29 | Utility Foundation, Fast-Path, Completions & CI Hardening | done | @team | 2026-12-01 | 2026-12-01 | 2026-12-01 | [phase-29](./phases/phase-29.md) |
| 30 | macOS & Linux Parity + Local DX (DNS, Trusted CA, Mailpit/Caddy) | done | @team | 2026-12-02 | 2026-12-02 | 2026-12-02 | [phase-30](./phases/phase-30.md) |
| 31 | Ecosystem Services (Meilisearch, MinIO, Reverb Native Drivers) | done | @team | 2026-12-02 | 2026-12-02 | 2026-12-02 | [phase-31](./phases/phase-31.md) |
| 32 | v1.0 Packaging & Release Automation (.deb/.rpm, Man Page, SHA-256) | done | @team | 2026-12-02 | 2026-12-02 | 2026-12-02 | [phase-32](./phases/phase-32.md) |
| 33 | Native Desktop Control Center, Web UI & Local HTTP REST API | done | @team | 2026-12-03 | 2026-12-07 | 2026-12-07 | [phase-33](./phases/phase-33.md) |
| 34 | Hybrid Privilege Trust (`plumectl trust`) & CLI 10x-23x Performance Optimization | done | @team | 2026-12-04 | 2026-12-07 | 2026-12-07 | [phase-34](./phases/phase-34.md) |
| 35 | Polyglot Reverse Proxy (`--upstream`) & WebSocket Support | done | @team | 2026-12-08 | 2026-12-08 | 2026-12-08 | [phase-35](./phases/phase-35.md) |
| 36 | Native Desktop UX Polish & `plumectl gui` / `plumectl open` | done | @team | 2026-12-08 | 2026-12-08 | 2026-12-08 | [phase-36](./phases/phase-36.md) |
| 37 | Interactive PHP & Runtime Management | done | @team | 2026-12-08 | 2026-12-08 | 2026-12-08 | [phase-37](./phases/phase-37.md) |
| 38 | Docs & CI v1.0 Readiness | done | @team | 2026-12-08 | 2026-12-08 | 2026-12-08 | [phase-38](./phases/phase-38.md) |

## Update Rules

1. Mark the related checklist items in the phase file that the code change belongs to.
2. Do not set `status=done` before the phase is complete.
3. On phase closure, every gate item must be complete.
4. Every phase closure requires an entry in `implementation/05-decision-log.md`.
5. Related command docs and operations docs must stay up to date in every phase.
