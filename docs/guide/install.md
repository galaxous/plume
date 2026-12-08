# Install

Short path for users. Full maintainer and distro checklist: [operations/install](/operations/install).

## One-Command Installer (macOS & Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/install.sh | bash
```

## macOS (Signed `.dmg` or Homebrew)

Download `Plume_<version>_universal.dmg` from [GitHub Releases](https://github.com/galaxous/plume/releases) and drag **Plume.app** to `/Applications`. On first launch, Plume automatically links the `plumectl` and `plume` CLI shims and starts the Control Center + Local Web UI (`http://127.0.0.1:4177/`).

Or install via Homebrew:

```bash
brew tap galaxous/plume https://github.com/galaxous/plume
brew install plumectl             # CLI formula
brew install --cask plume         # Signed Plume.app + plumectl/plume CLI
plumectl version
```

## Linux (`.deb` / `.rpm` or Installer Script)

Download `.deb` or `.rpm` packages from [GitHub Releases](https://github.com/galaxous/plume/releases), or install user-locally (no sudo):

```bash
curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/linux/install.sh | \
  env PREFIX="$HOME/.local" bash
plumectl version
```

Or system-wide with `sudo`:

```bash
curl -fsSL https://raw.githubusercontent.com/galaxous/plume/main/packaging/linux/install.sh | \
  sudo env PREFIX=/usr/local bash
plumectl version
```

## Composer (any OS)

```bash
composer global require galaxous/laravel-plume
# ensure Composer global bin is on PATH
plumectl version
```

## Development Clone

```bash
git clone https://github.com/galaxous/plume.git
cd plume
make install
```

## After Install

Continue with [Getting started](./getting-started.md) → [First-run onboarding](./first-run.md) → [Desktop App & Local API](/operations/desktop-and-local-api).
