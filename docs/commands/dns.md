# `dns` Command

## Purpose

Configures wildcard local DNS (default: `*.test` → `127.0.0.1`) via `dnsmasq` and the OS resolver (`/etc/resolver/<tld>` on macOS, `/etc/dnsmasq.d/` + `systemd-resolved` drop-in on Linux) so local sites resolve without editing `/etc/hosts` for every site (D-161).

## Usage

```bash
plumectl dns status [--tld=test] [--json]
plumectl dns install [--tld=test] [--dry-run]
plumectl dns uninstall [--tld=test] [--dry-run]
```

## Parameters

- `status`: Print `OS`, `TLD`, `DNSMASQ_INSTALLED`, `CONFIGURED`, `DNSMASQ_CONF`, and `RESOLVER_FILE` (supports global `--json`).
- `install`: Install `dnsmasq` if missing, write the wildcard rule and OS resolver file, and restart `dnsmasq`.
- `uninstall`: Remove Plume's wildcard rule and OS resolver file for the target TLD.
- `--tld=<tld>`: Top-level domain to manage (default: `PLUME_DNS_TLD` or `test`).
- `--dry-run`: Print planned paths without modifying files or restarting services.

## Output / Exit Codes

- `0`: success
- `1`: filesystem or privilege write error
- `2`: invalid TLD, unknown subcommand, or missing package manager/root privileges

## Examples

```bash
plumectl dns status
plumectl --json dns status
plumectl dns install --tld=test --dry-run
plumectl dns install --tld=test
plumectl dns uninstall --tld=test
```

## Error scenarios

- Invalid TLD (e.g. `--tld=bad.tld`): exits `2`.
- Missing root/sudo privileges when writing `/etc/resolver/<tld>` or `/etc/dnsmasq.d/`: exits `1` or `2` with an error message.

Related: [site.md](./site.md), [security.md](./security.md)
