# `plumectl gui` & `plumectl open`

## Purpose

Opens the native **Plume Desktop Control Center** (`Plume.app` on macOS, `plume-app` on Linux) or, with `--web` (or when the native desktop binary is not installed), opens the embedded browser **Web UI** served by the Local HTTP API at `http://127.0.0.1:<port>/`.

`plumectl open` is an alias for `plumectl gui`.

## Usage

```bash
plumectl gui [--web] [--port <port>] [--dry-run] [--json]
plumectl open [--web] [--port <port>] [--dry-run] [--json]
```

## Parameters

| Flag / Option | Description |
| --- | --- |
| `--web` | Open `http://127.0.0.1:<port>/` in the default OS browser even when the desktop app is installed. |
| `--port <port>` / `--port=<port>` | Override the Local API / Web UI port (default: `PLUME_API_PORT` or `4177`). |
| `--dry-run` | Print the resolved launch mode and target without spawning a GUI or browser window. |
| `--json` | Emit the standard JSON envelope (`mode`, `target`, `port`, `dry_run`). |
| `-h`, `--help` | Show command usage. |

## Output / Exit-Code

- `0`: Desktop app or browser Web UI launched (or `--dry-run` target printed).
- `1`: Unsupported OS or required OS launcher (`open` / `xdg-open`) missing.
- `2`: Invalid flag or invalid port number (must be `1..65535`).

JSON output (`plumectl gui --dry-run --json`):

```json
{
  "ok": true,
  "command": "gui",
  "data": {
    "mode": "desktop",
    "target": "/Applications/Plume.app",
    "port": 4177,
    "dry_run": true
  },
  "warnings": [],
  "errors": []
}
```

## Examples

```bash
# Open Plume Desktop Control Center (falls back to Web UI if app is not installed)
plumectl gui

# Alias
plumectl open

# Force browser Web UI on port 4177
plumectl gui --web

# Force browser Web UI on a custom port in dry-run JSON mode
plumectl open --web --port 4188 --dry-run --json
```

## Error Scenarios

- **Invalid port (e.g., `--port 99999` or `--port abc`)**: Exits `2` with `Invalid port for gui: ...`.
- **Unknown option**: Exits `2` and prints usage to stderr.
- **Missing launcher (`xdg-open` on headless Linux)**: Exits `1` with a clear message including the manual `http://127.0.0.1:<port>/` URL.
