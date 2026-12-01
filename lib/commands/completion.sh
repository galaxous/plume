#!/usr/bin/env bash
set -euo pipefail

# Phase 29 / D-160 — Native shell completion generator (bash, zsh, fish).
# Zero state/filesystem side effects; runs via bin/plumectl fast-path.

plume_completion_usage() {
  cat <<'EOF'
Usage: plumectl completion <bash|zsh|fish>

Generate shell completion script for plumectl (and plume alias) on stdout.

Examples:
  # Bash (~/.bashrc)
  eval "$(plumectl completion bash)"

  # Zsh (~/.zshrc)
  eval "$(plumectl completion zsh)"

  # Fish (~/.config/fish/completions/plumectl.fish)
  plumectl completion fish > ~/.config/fish/completions/plumectl.fish
EOF
}

plume_completion_bash() {
  cat <<'EOF'
# bash completion for plumectl (and plume alias)
_plumectl_completions() {
  local cur prev cmd
  COMPREPLY=()
  cur="${COMP_WORDS[COMP_CWORD]}"
  prev="${COMP_WORDS[COMP_CWORD-1]:-}"

  local global_opts="--help -h --version -v --json --yes --quiet --env-file"
  local top_cmds="help version completion context env init mode php prereq services sync schedule queue composer npm node site project deploy backup security dns status health logs monitor doctor"

  # Find first non-option command word
  cmd=""
  local i word skip_next=0
  for ((i = 1; i < COMP_CWORD; i++)); do
    word="${COMP_WORDS[i]}"
    if [[ "${skip_next}" -eq 1 ]]; then
      skip_next=0
      continue
    fi
    case "${word}" in
      --env-file) skip_next=1 ;;
      -*) ;;
      *)
        cmd="${word}"
        break
        ;;
    esac
  done

  if [[ "${prev}" == "--env-file" ]]; then
    COMPREPLY=( $(compgen -f -- "${cur}") )
    return 0
  fi

  if [[ -z "${cmd}" ]]; then
    if [[ "${cur}" == -* ]]; then
      COMPREPLY=( $(compgen -W "${global_opts}" -- "${cur}") )
    else
      COMPREPLY=( $(compgen -W "${top_cmds}" -- "${cur}") )
    fi
    return 0
  fi

  local subcmds=""
  case "${cmd}" in
    completion) subcmds="bash zsh fish" ;;
    env) subcmds="where init set" ;;
    init) subcmds="shell host onboarding permissions" ;;
    mode) subcmds="current context use path" ;;
    php) subcmds="list install use alias ext shim" ;;
    prereq) subcmds="check explain" ;;
    services) subcmds="supported status install up down restart env health logs exec containers laradock workspace manifest provision use url credentials redis supervisor" ;;
    sync) subcmds="state cron" ;;
    schedule) subcmds="status list run-once cron-install" ;;
    queue) subcmds="status list" ;;
    site) subcmds="add update publish list check remove modes" ;;
    project) subcmds="init config env" ;;
    deploy) subcmds="plan apply rollback failback" ;;
    backup) subcmds="create list show restore" ;;
    security) subcmds="check secrets cert" ;;
    dns) subcmds="status install uninstall" ;;
    monitor) subcmds="summary watch events runbook" ;;
    doctor) subcmds="check services ports php php-ext web supervisor workspace host onboarding" ;;
  esac

  if [[ "${cur}" == -* ]]; then
    COMPREPLY=( $(compgen -W "${global_opts}" -- "${cur}") )
  elif [[ -n "${subcmds}" ]]; then
    COMPREPLY=( $(compgen -W "${subcmds}" -- "${cur}") )
  fi
}

complete -F _plumectl_completions plumectl
complete -F _plumectl_completions plume
EOF
}

plume_completion_zsh() {
  cat <<'EOF'
#compdef plumectl plume

_plumectl() {
  local -a global_opts top_cmds subcmds
  global_opts=(
    '-h[Show help]'
    '--help[Show help]'
    '-v[Show version]'
    '--version[Show version]'
    '--json[JSON output for supported commands]'
    '--yes[Confirm critical operations]'
    '--quiet[Suppress info logs]'
    '--env-file[Load env file from custom path]:file:_files'
  )

  top_cmds=(
    'help:Show help'
    'version:Show version'
    'completion:Generate shell completion script'
    'context:Show global context (mode/path/lock)'
    'env:Manage global plume env'
    'init:Initialize shell, host, onboarding, permissions'
    'mode:Manage active mode and workspace path'
    'php:Manage native PHP versions, aliases, extensions, shims'
    'prereq:Check OS prerequisites'
    'services:Manage stack services'
    'sync:Reconcile runtime state and sync cron'
    'schedule:Manage Laravel scheduler'
    'queue:Inspect queue/Horizon status'
    'composer:Run Composer in project with site PHP'
    'npm:Run npm in project root'
    'node:Run node in project root'
    'site:Register and manage local sites'
    'project:Bootstrap Laravel project and plume.yml'
    'deploy:Plan, apply, rollback, failback deployments'
    'backup:Create, list, show, restore backups'
    'security:Security checks, secrets, local TLS certs'
    'dns:Manage wildcard *.test local DNS'
    'status:Show service status'
    'health:Show service health'
    'logs:Show service logs'
    'monitor:Runtime summary, watch, events, runbook'
    'doctor:Run diagnostics across host and stack'
  )

  _arguments -C \
    $global_opts \
    '1:command:->cmd' \
    '*::arg:->args'

  case "$state" in
    cmd)
      _describe -t commands 'plumectl command' top_cmds
      ;;
    args)
      case "${line[1]}" in
        completion) subcmds=('bash:Bash completion' 'zsh:Zsh completion' 'fish:Fish completion') ;;
        env) subcmds=('where' 'init' 'set') ;;
        init) subcmds=('shell' 'host' 'onboarding' 'permissions') ;;
        mode) subcmds=('current' 'context' 'use' 'path') ;;
        php) subcmds=('list' 'install' 'use' 'alias' 'ext' 'shim') ;;
        prereq) subcmds=('check' 'explain') ;;
        services) subcmds=('supported' 'status' 'install' 'up' 'down' 'restart' 'env' 'health' 'logs' 'exec' 'containers' 'laradock' 'workspace' 'manifest' 'provision' 'use' 'url' 'credentials' 'redis' 'supervisor') ;;
        sync) subcmds=('state' 'cron') ;;
        schedule) subcmds=('status' 'list' 'run-once' 'cron-install') ;;
        queue) subcmds=('status' 'list') ;;
        site) subcmds=('add' 'update' 'publish' 'list' 'check' 'remove' 'modes') ;;
        project) subcmds=('init' 'config' 'env') ;;
        deploy) subcmds=('plan' 'apply' 'rollback' 'failback') ;;
        backup) subcmds=('create' 'list' 'show' 'restore') ;;
        security) subcmds=('check' 'secrets' 'cert') ;;
        dns) subcmds=('status' 'install' 'uninstall') ;;
        monitor) subcmds=('summary' 'watch' 'events' 'runbook') ;;
        doctor) subcmds=('check' 'services' 'ports' 'php' 'php-ext' 'web' 'supervisor' 'workspace' 'host' 'onboarding') ;;
      esac
      if (( ${#subcmds[@]} > 0 )); then
        _describe -t subcommands 'subcommand' subcmds
      fi
      ;;
  esac
}

if command -v compdef >/dev/null 2>&1; then
  compdef _plumectl plumectl plume
fi
EOF
}

plume_completion_fish() {
  cat <<'EOF'
# fish completion for plumectl (and plume alias)
for __plume_cmd in plumectl plume
  complete -c $__plume_cmd -f

  # Global flags
  complete -c $__plume_cmd -s h -l help -d 'Show help'
  complete -c $__plume_cmd -s v -l version -d 'Show version'
  complete -c $__plume_cmd -l json -d 'JSON output for supported commands'
  complete -c $__plume_cmd -l yes -d 'Confirm critical operations'
  complete -c $__plume_cmd -l quiet -d 'Suppress info logs'
  complete -c $__plume_cmd -l env-file -r -F -d 'Load env file from custom path'

  # Top-level commands
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'help' -d 'Show help'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'version' -d 'Show version'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'completion' -d 'Generate shell completion script'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'context' -d 'Show global context'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'env' -d 'Manage global plume env'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'init' -d 'Initialize shell, host, onboarding, permissions'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'mode' -d 'Manage active mode and workspace path'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'php' -d 'Manage native PHP versions and shims'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'prereq' -d 'Check OS prerequisites'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'services' -d 'Manage stack services'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'sync' -d 'Reconcile runtime state and sync cron'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'schedule' -d 'Manage Laravel scheduler'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'queue' -d 'Inspect queue/Horizon status'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'composer' -d 'Run Composer in project'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'npm' -d 'Run npm in project root'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'node' -d 'Run node in project root'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'site' -d 'Register and manage local sites'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'project' -d 'Bootstrap Laravel project and plume.yml'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'deploy' -d 'Deploy plan, apply, rollback, failback'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'backup' -d 'Create, list, show, restore backups'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'security' -d 'Security checks, secrets, TLS certs'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'dns' -d 'Manage wildcard *.test local DNS'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'status' -d 'Show service status'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'health' -d 'Show service health'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'logs' -d 'Show service logs'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'monitor' -d 'Runtime summary, watch, events, runbook'
  complete -c $__plume_cmd -n '__fish_use_subcommand' -a 'doctor' -d 'Run diagnostics'

  # Subcommands
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from completion' -a 'bash zsh fish'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from env' -a 'where init set'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from init' -a 'shell host onboarding permissions'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from mode' -a 'current context use path'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from php' -a 'list install use alias ext shim'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from prereq' -a 'check explain'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from services' -a 'supported status install up down restart env health logs exec containers laradock workspace manifest provision use url credentials redis supervisor'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from sync' -a 'state cron'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from schedule' -a 'status list run-once cron-install'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from queue' -a 'status list'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from site' -a 'add update publish list check remove modes'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from project' -a 'init config env'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from deploy' -a 'plan apply rollback failback'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from backup' -a 'create list show restore'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from security' -a 'check secrets cert'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from dns' -a 'status install uninstall'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from monitor' -a 'summary watch events runbook'
  complete -c $__plume_cmd -n '__fish_seen_subcommand_from doctor' -a 'check services ports php php-ext web supervisor workspace host onboarding'
end
EOF
}

cmd_completion() {
  if [[ "${PLUME_GLOBAL_HELP:-false}" == "true" ]]; then
    plume_completion_usage
    return 0
  fi
  local shell_name="${1:-}"
  case "${shell_name}" in
    -h|--help)
      plume_completion_usage
      return 0
      ;;
    bash)
      plume_completion_bash
      return 0
      ;;
    zsh)
      plume_completion_zsh
      return 0
      ;;
    fish)
      plume_completion_fish
      return 0
      ;;
    "")
      plume_err "completion requires a shell argument: bash, zsh, or fish"
      plume_completion_usage >&2
      return 2
      ;;
    *)
      plume_err "unsupported shell for completion: ${shell_name} (expected: bash, zsh, fish)"
      return 2
      ;;
  esac
}
