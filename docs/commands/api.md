# `api` Command

## Purpose

Manages Plume's Local HTTP REST API (`http://127.0.0.1:${PLUME_API_PORT:-4177}`) and multi-scoped Bearer tokens stored SHA-256 hashed in SQLite (`api_tokens`), allowing both the Plume Desktop GUI and other local services on the same machine to control Plume securely.

## Usage

```bash
plumectl api status [--json]
plumectl api token create --name=<name> [--scopes=read,services:write,sites:write,admin] [--json]
plumectl api token list [--json]
plumectl api token revoke <id|name> [--json]
```

## Parameters

- `status`: Checks whether `http://127.0.0.1:${PLUME_API_PORT:-4177}/api/v1/health` is reachable.
- `token create`:
  - `--name=<name>`: Alphanumeric identifier for the client/service (e.g. `desktop-ui`, `my-local-agent`).
  - `--scopes=<csv>`: Comma-separated scopes (`read`, `services:write`, `sites:write`, `admin`). Default: `read,services:write,sites:write`.
- `token list`: Lists all tokens (ID, name, scopes, created/revoked timestamps — never prints secrets).
- `token revoke <id|name>`: Immediately revokes matching active token(s).

## Output / Exit Codes

- `0`: success
- `1`: runtime error
- `2`: validation error (invalid name/scope, missing sqlite3, token not found)

## Examples

```bash
plumectl api token create --name=my-tool --scopes=read,services:write
plumectl api token list --json
plumectl api token revoke my-tool
plumectl api status --json
```

## Error scenarios

- Invalid scope (e.g. `--scopes=superuser`): exits `2`.
- Revoking a non-existent or already-revoked token: exits `2`.
- Missing `sqlite3`: exits `2`.

Related: [local-api-contract.md](../contracts/local-api-contract.md)
