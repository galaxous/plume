<p align="center">
  <img src="docs/public/logo.svg" width="88" height="88" alt="Plume" />
</p>

<h1 align="center">Plume</h1>

**Plume** (`plumectl`) is a fast, local development and service-orchestration utility for **macOS** and **Linux** — with a modular CLI, a **Native Desktop Control Center** (Tauri v2 + System Tray), and a **Local HTTP REST API** (`127.0.0.1:4177`) secured with scoped Bearer tokens.

Supports **native** (Homebrew / apt / dnf), **docker-lite**, and **laradock-bridge** modes for PHP/Laravel and polyglot services (Node, Go, Python, Rust, Java, .NET via reverse proxy).

---

## Quick Install

### One-Command Installer (macOS & Linux)
```bash
curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/install.sh | bash
```

### macOS (Homebrew)
```bash
brew tap galaxous/plume https://github.com/galaxous/plume
brew install plumectl             # CLI formula
brew install --cask plume         # Signed Plume.app + plumectl/plume CLI
```

### Linux (APT / RPM)
Download `.deb` or `.rpm` from [GitHub Releases](https://github.com/galaxous/plume/releases), or use the static `packages` repo — full guide in [docs/operations/install.md](docs/operations/install.md).

### Composer / From Source
```bash
composer global require galaxous/laravel-plume
# or from a local clone:
make install
```

---

## First-Run Setup

```bash
plumectl env init                 # Initialize ~/.config/plume/.env
plumectl init host                # Detect OS/Homebrew/apt profile & services.yml
plumectl trust --gui              # One-time scoped sudoers.d rule (Touch ID / pkexec) for passwordless nginx/DNS reloads
plumectl dns install --tld=test   # Optional: wildcard *.test local DNS
plumectl security cert trust-ca   # Optional: trusted local HTTPS CA
```

---

## Everyday Commands

```bash
# Sites & web serving
plumectl site add --path=/path/to/app --domain=myapp.test --server=nginx --publish
plumectl site list

# Services (@core, @db, @cache, @queue, @ecosystem)
plumectl services status
plumectl services up @core
plumectl services restart nginx
plumectl services logs nginx --tail=50

# PHP & runtimes
plumectl php list
plumectl php use 8.3

# Diagnostics
plumectl doctor check
plumectl doctor web
```

---

## Desktop App, Web UI & Local API

- **Native Desktop App** (auto-authenticated via ephemeral session token, no manual key needed):
  ```bash
  npm --prefix desktop/ui run dev &
  PLUME_CLI_BIN="$(pwd)/bin/plumectl" cargo run --manifest-path desktop/Cargo.toml --bin plume-app
  ```
- **Web UI in Browser:** Open `http://localhost:5177` (create a token with `plumectl api token create --name=web --scopes=admin` and paste it in **Settings**).
- **Local HTTP API (`http://127.0.0.1:4177`):**
  ```bash
  plumectl api token create --name=my-tool --scopes=read,services:write
  curl -H "Authorization: Bearer plm_..." http://127.0.0.1:4177/api/v1/services
  ```

Full guide: [docs/operations/desktop-and-local-api.md](docs/operations/desktop-and-local-api.md) · [docs/contracts/local-api-contract.md](docs/contracts/local-api-contract.md)

---

## Documentation & Tests

- **Docs site (VitePress):** [galaxous.github.io/plume](https://galaxous.github.io/plume/) · [Türkçe](https://galaxous.github.io/plume/tr/) (`cd docs && npm run docs:dev`)
- **Commands:** [docs/commands/](docs/commands/) · **Operations:** [docs/operations/](docs/operations/) · **Contracts:** [docs/contracts/](docs/contracts/)
- **Smoke suite:**
  ```bash
  ./tests/run_smoke_suite.sh              # Release verification
  ./tests/run_smoke_suite.sh --ci         # CI parity
  ```
