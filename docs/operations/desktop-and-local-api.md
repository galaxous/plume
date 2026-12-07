# Desktop App, Web UI & Local HTTP API

Plume ships with a native desktop control center (Tauri v2 + React/Tailwind) and an embedded loopback-only HTTP REST API (`http://127.0.0.1:4177`).

## 1. Native Desktop App (macOS & Linux)

The native desktop app embeds the local HTTP API (`127.0.0.1:4177`), adds a System Tray icon, and authenticates its own WebView automatically using an ephemeral per-session token — **no manual API key setup is required inside the desktop app**.

```bash
# Build UI assets once
npm --prefix desktop/ui install
npm --prefix desktop/ui run build

# Run UI dev server + Native Tauri Desktop App
npm --prefix desktop/ui run dev &
PLUME_CLI_BIN="$(pwd)/bin/plumectl" cargo run --manifest-path desktop/Cargo.toml --bin plume-app
```

## 2. Web UI Access (Browser)

You can also open the same Control Center from any local browser:

1. Start the local API daemon (if the Desktop App is not already running):
   ```bash
   PLUME_CLI_BIN="$(pwd)/bin/plumectl" cargo run --manifest-path desktop/Cargo.toml --bin plume-apid
   ```
2. Start the UI server:
   ```bash
   npm --prefix desktop/ui run dev
   ```
3. Create a scoped Bearer token:
   ```bash
   plumectl api token create --name=web-ui --scopes=admin
   ```
4. Open **`http://localhost:5177`** in your browser and paste the token in **Settings → Bearer Token** (or click the top-right **API Status** pill).

## 3. Local HTTP API (`127.0.0.1:4177`)

Any local tool, script, or service on the same machine can control Plume via REST using a scoped Bearer token:

```bash
# Public health check
curl http://127.0.0.1:4177/api/v1/health

# Create a scoped token
plumectl api token create --name=ci-local --scopes=read,services:write

# Query services or restart nginx
curl -H "Authorization: Bearer plm_..." http://127.0.0.1:4177/api/v1/services
curl -X POST -H "Authorization: Bearer plm_..." http://127.0.0.1:4177/api/v1/services/nginx/restart
```

See [Local API Contract](../contracts/local-api-contract.md) and [`plumectl api`](../commands/api.md) for the full endpoint list.

## 4. Passwordless Web/DNS Reloads (`plumectl trust`)

Ports `80`, `443`, and `53` require `root` privileges on macOS and Linux. Run once to install a strictly scoped `/etc/sudoers.d/plume` rule (validated via `visudo -cf`):

```bash
plumectl trust          # Terminal sudo
plumectl trust --gui    # macOS Touch ID / Admin prompt or Linux pkexec
```

You can also toggle this directly inside **Desktop App → Settings → Sistem Yetkileri**. See [`plumectl trust`](../commands/trust.md).
