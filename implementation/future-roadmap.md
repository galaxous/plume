# Future Roadmap (single-page todo summary)

**Updated:** 2026-12-02. Phases 29–32 closed (Utility Foundation, Local DX/DNS/CA/Mailpit/Caddy, Meilisearch/MinIO/Reverb, `.deb`/`.rpm` + Man Page + Homebrew SHA-256). Ready for v1.0 release cut; P1 Docker-lite remains deferred.

| Source | Role |
|--------|------|
| [phase-tracker.md](./phase-tracker.md) | Official phase status |
| [docs/operations/install.md](../docs/operations/install.md) | brew / Linux install.sh / composer (A–H) |
| [10-herd-parity-and-beyond.md](./10-herd-parity-and-beyond.md) | Parity checkboxes |

---

## Next

| Priority | Theme | Note |
|----------|-------|------|
| **Next** | **P2 meilisearch / minio native** | D-146 toggle → driver |
| Deferred | **P1 Docker-lite unfreeze** | D-089 |
| Stretch | homebrew tap CI / post-release sha256 on main | Phase 28 / D-156 |

---

## New agent session

1. P2 meilisearch/minio → new `phase-29.md`
2. Verify: `./tests/run_smoke_suite.sh --release`
