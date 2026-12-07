# `plumectl trust` & `plumectl untrust`

## Purpose

Installs or removes a strictly scoped `/etc/sudoers.d/plume` rule so Plume CLI, Plume Desktop, and the Local HTTP API (`127.0.0.1:4177`) can reload privileged local web/DNS services (`nginx`, `caddy`, `dnsmasq`, `systemctl`) on ports 80/443/53 without prompting for a `sudo` password on every operation.

Security guarantees:
- Never grants `NOPASSWD: ALL`, shell wrappers (`sh`/`bash`), or `env`.
- Every allowlisted command uses an absolute binary path and fixed arguments.
- Always validates the generated file with `visudo -cf` before installing.

## Usage

```bash
plumectl trust [--dry-run] [--gui] [--user=<name>]
plumectl trust status [--json]
plumectl untrust [--dry-run] [--gui]
```

## Parameters

| Flag / Subcommand | Description |
| --- | --- |
| `status` | Show whether `/etc/sudoers.d/plume` is installed and passwordless reload is ready. |
| `--dry-run` | Render and validate the sudoers rule (via `visudo -cf`) without modifying `/etc/sudoers.d/plume`. |
| `--gui` | Trigger a native OS admin prompt (macOS `osascript` Touch ID / Admin dialog, Linux `pkexec`) instead of terminal `sudo`. |
| `--user=<name>` | Override the target username (defaults to current user `id -un`). |
| `--json` | Emit machine-readable JSON output for `status`, `trust`, and `untrust`. |

## Output / Exit-Code

- `0`: Sudoers rule validated/installed/removed, or status printed.
- `1`: `visudo` validation failed, privilege prompt cancelled, or missing `sudo`/`osascript`/`pkexec`.
- `2`: Invalid subcommand, flag, or username.

JSON status payload (`plumectl --json trust status`):

```json
{
  "ok": true,
  "data": {
    "os": "Darwin",
    "user": "oguzhan",
    "sudoers_file": "/etc/sudoers.d/plume",
    "installed": true,
    "passwordless_ready": true,
    "hint": "plumectl trust"
  }
}
```

## Examples

```bash
# Preview and syntax-validate the generated sudoers rule without touching /etc
plumectl trust --dry-run

# Install once from terminal
plumectl trust

# Install via native macOS Touch ID / Admin dialog (used by Desktop UI & .dmg)
plumectl trust --gui

# Check status as JSON
plumectl --json trust status

# Revoke / remove the sudoers rule
plumectl untrust
```

## Error Scenarios

- **User cancels Touch ID / Admin dialog (`--gui`)**: Exits `1` without modifying `/etc/sudoers.d/plume`.
- **`visudo -cf` fails**: Aborts before writing to `/etc/sudoers.d/plume` and exits `1`.
- **Unsupported OS**: Exits `1` with `Unsupported OS for plumectl trust`.
- **Invalid `--user` value**: Exits `2` with `Invalid username for trust`.
