# `completion` Command

## Purpose

Generates shell tab-completion scripts for `plumectl` (and the `plume` alias) on `bash`, `zsh`, and `fish`. Runs on the CLI fast-path with zero filesystem or state DB side effects (D-160).

## Usage

```bash
plumectl completion <bash|zsh|fish>
plumectl completion --help
```

## Parameters

- `<shell>`: Target shell (`bash`, `zsh`, or `fish`). Required.

## Output / Exit Codes

- `stdout`: Shell completion script ready to `eval` or save into the shell's completion directory.
- `stderr`: Validation errors (`[ERROR] ...`).
- Exit codes:
  - `0`: success
  - `2`: missing or unsupported shell argument

## Examples

```bash
# Bash (~/.bashrc)
eval "$(plumectl completion bash)"

# Zsh (~/.zshrc)
eval "$(plumectl completion zsh)"

# Fish
mkdir -p ~/.config/fish/completions
plumectl completion fish > ~/.config/fish/completions/plumectl.fish
```

## Error scenarios

- Missing shell argument (`plumectl completion`): exits `2` with usage hint on `stderr`.
- Unsupported shell (`plumectl completion pwsh`): exits `2` with `[ERROR] unsupported shell for completion: pwsh (expected: bash, zsh, fish)`.

Related: [install.md](../operations/install.md), [version.md](./version.md)
