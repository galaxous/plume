#!/usr/bin/env bash
# Plume privilege trust management (Option 4 — Hybrid scoped sudoers.d + GUI prompt)
# Allows passwordless execution of a strict, fixed allowlist of web/DNS service commands
# (nginx reload/test, brew services nginx/dnsmasq, systemctl web/dns) without ever granting
# broad root privileges or shell/env wrappers.

plume_trust_json_escape() {
  local s="${1:-}"
  s="${s//\\/\\\\}"
  s="${s//\"/\\\"}"
  s="${s//$'\n'/\\n}"
  s="${s//$'\r'/}"
  s="${s//$'\t'/\\t}"
  printf '%s' "${s}"
}

plume_trust_os() {
  if [[ -n "${PLUME_TRUST_OS:-}" ]]; then
    printf '%s' "${PLUME_TRUST_OS}"
    return 0
  fi
  uname -s 2>/dev/null || printf '%s' "unknown"
}

plume_trust_user() {
  if [[ -n "${PLUME_TRUST_USER:-}" ]]; then
    printf '%s' "${PLUME_TRUST_USER}"
    return 0
  fi
  id -un 2>/dev/null || printf '%s' "${USER:-}"
}

plume_trust_sudoers_file() {
  printf '%s' "${PLUME_TRUST_SUDOERS_FILE:-/etc/sudoers.d/plume}"
}

plume_trust_detect_brew_prefix() {
  if [[ -n "${PLUME_TRUST_BREW_PREFIX:-}" ]]; then
    printf '%s' "${PLUME_TRUST_BREW_PREFIX}"
    return 0
  fi
  if command -v brew >/dev/null 2>&1; then
    brew --prefix 2>/dev/null && return 0
  fi
  if [[ -d "/opt/homebrew" ]]; then
    printf '%s' "/opt/homebrew"
  elif [[ -d "/usr/local" ]]; then
    printf '%s' "/usr/local"
  else
    printf '%s' "/opt/homebrew"
  fi
}

# Build strict, absolute-path sudoers allowlist for the current OS and user.
plume_trust_render_sudoers() {
  local target_user="${1:-$(plume_trust_user)}"
  local os_name="${2:-$(plume_trust_os)}"
  local entries=()
  local prefix nginx_opt nginx_bin brew_bin caddy_bin systemctl_bin

  case "${os_name}" in
    Darwin|darwin|macos)
      prefix="$(plume_trust_detect_brew_prefix)"
      brew_bin="${prefix}/bin/brew"
      nginx_opt="${prefix}/opt/nginx/bin/nginx"
      nginx_bin="${prefix}/bin/nginx"
      caddy_bin="${prefix}/bin/caddy"

      entries+=(
        "${nginx_opt} -t"
        "${nginx_opt} -s reload"
        "${nginx_opt} -s stop"
        "${nginx_opt}"
        "${nginx_bin} -t"
        "${nginx_bin} -s reload"
        "${nginx_bin} -s stop"
        "${nginx_bin}"
        "${brew_bin} services start nginx"
        "${brew_bin} services stop nginx"
        "${brew_bin} services restart nginx"
        "${brew_bin} services start dnsmasq"
        "${brew_bin} services stop dnsmasq"
        "${brew_bin} services restart dnsmasq"
        "${caddy_bin} start"
        "${caddy_bin} stop"
        "${caddy_bin} reload"
      )
      ;;
    Linux|linux)
      nginx_bin="$(command -v nginx 2>/dev/null || printf '%s' '/usr/sbin/nginx')"
      systemctl_bin="$(command -v systemctl 2>/dev/null || printf '%s' '/usr/bin/systemctl')"
      caddy_bin="$(command -v caddy 2>/dev/null || printf '%s' '/usr/bin/caddy')"

      entries+=(
        "${nginx_bin} -t"
        "${nginx_bin} -s reload"
        "${nginx_bin} -s stop"
        "${systemctl_bin} start nginx"
        "${systemctl_bin} stop nginx"
        "${systemctl_bin} restart nginx"
        "${systemctl_bin} reload nginx"
        "${systemctl_bin} start caddy"
        "${systemctl_bin} stop caddy"
        "${systemctl_bin} restart caddy"
        "${systemctl_bin} reload caddy"
        "${systemctl_bin} start apache2"
        "${systemctl_bin} stop apache2"
        "${systemctl_bin} restart apache2"
        "${systemctl_bin} reload apache2"
        "${systemctl_bin} start dnsmasq"
        "${systemctl_bin} stop dnsmasq"
        "${systemctl_bin} restart dnsmasq"
        "${caddy_bin} reload"
      )
      ;;
    *)
      plume_err "Unsupported OS for plumectl trust: ${os_name}"
      return 1
      ;;
  esac

  printf '# Managed by Plume (plumectl trust) — do not edit manually.\n'
  printf '# Allows passwordless execution of Plume web/DNS control commands only.\n'
  printf 'Cmnd_Alias PLUME_CMDS = '
  local i
  for i in "${!entries[@]}"; do
    if [[ "${i}" -gt 0 ]]; then
      printf ', \\\n    '
    fi
    printf '%s' "${entries[${i}]}"
  done
  printf '\n%s ALL=(root) NOPASSWD: PLUME_CMDS\n' "${target_user}"
}

plume_trust_validate_file() {
  local candidate="${1}"
  if command -v visudo >/dev/null 2>&1; then
    visudo -cf "${candidate}" >/dev/null 2>&1
    return $?
  fi
  # Minimal fallback validation if visudo is unavailable in a test environment.
  grep -q '^Cmnd_Alias PLUME_CMDS =' "${candidate}" \
    && grep -q 'ALL=(root) NOPASSWD: PLUME_CMDS$' "${candidate}"
}

plume_trust_is_installed() {
  local target_file
  target_file="$(plume_trust_sudoers_file)"
  [[ -f "${target_file}" ]]
}

plume_trust_check_passwordless() {
  if ! command -v sudo >/dev/null 2>&1; then
    return 1
  fi
  local os_name prefix nginx_bin systemctl_bin
  os_name="$(plume_trust_os)"
  case "${os_name}" in
    Darwin|darwin|macos)
      prefix="$(plume_trust_detect_brew_prefix)"
      for nginx_bin in "${prefix}/opt/nginx/bin/nginx" "${prefix}/bin/nginx"; do
        if [[ -x "${nginx_bin}" ]] && sudo -n "${nginx_bin}" -t >/dev/null 2>&1; then
          return 0
        fi
      done
      ;;
    Linux|linux)
      nginx_bin="$(command -v nginx 2>/dev/null || printf '%s' '/usr/sbin/nginx')"
      if [[ -x "${nginx_bin}" ]] && sudo -n "${nginx_bin}" -t >/dev/null 2>&1; then
        return 0
      fi
      systemctl_bin="$(command -v systemctl 2>/dev/null || printf '%s' '/usr/bin/systemctl')"
      if [[ -x "${systemctl_bin}" ]] && sudo -n -l "${systemctl_bin} reload nginx" >/dev/null 2>&1; then
        return 0
      fi
      ;;
  esac
  # Fallback check via sudo -n -l if nginx is not installed yet
  if sudo -n -l 2>/dev/null | grep -q 'NOPASSWD:.*nginx'; then
    return 0
  fi
  return 1
}

plume_trust_status() {
  local target_file target_user os_name installed="false" passwordless="false"
  target_file="$(plume_trust_sudoers_file)"
  target_user="$(plume_trust_user)"
  os_name="$(plume_trust_os)"

  if plume_trust_is_installed; then
    installed="true"
  fi
  if plume_trust_check_passwordless; then
    passwordless="true"
  fi

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"data":{"os":"%s","user":"%s","sudoers_file":"%s","installed":%s,"passwordless_ready":%s,"hint":"plumectl trust"}}\n' \
      "$(plume_trust_json_escape "${os_name}")" \
      "$(plume_trust_json_escape "${target_user}")" \
      "$(plume_trust_json_escape "${target_file}")" \
      "${installed}" \
      "${passwordless}"
    return 0
  fi

  printf '%-20s %s\n' "OS:" "${os_name}"
  printf '%-20s %s\n' "User:" "${target_user}"
  printf '%-20s %s\n' "Sudoers file:" "${target_file}"
  printf '%-20s %s\n' "Rule installed:" "${installed}"
  printf '%-20s %s\n' "Passwordless ready:" "${passwordless}"
  if [[ "${passwordless}" != "true" ]]; then
    printf '\nRun `plumectl trust` (or click "Enable System Trust" in Plume Desktop) to enable passwordless nginx/DNS reloads.\n'
  fi
}

plume_trust_install() {
  local dry_run="false"
  local use_gui="false"
  local target_user
  target_user="$(plume_trust_user)"

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --dry-run) dry_run="true"; shift ;;
      --gui) use_gui="true"; shift ;;
      --user=*) target_user="${1#*=}"; shift ;;
      --user) shift; target_user="${1:-${target_user}}"; shift || true ;;
      *)
        plume_err "Unknown option for trust: $1"
        return 2
        ;;
    esac
  done

  if [[ ! "${target_user}" =~ ^[a-zA-Z0-9._-]+$ ]]; then
    plume_err "Invalid username for trust: ${target_user}"
    return 2
  fi

  local os_name target_file tmp_file
  os_name="$(plume_trust_os)"
  target_file="$(plume_trust_sudoers_file)"
  tmp_file="$(mktemp -t plume-sudoers.XXXXXX 2>/dev/null || printf '/tmp/plume-sudoers.%s' "$$")"
  trap 'rm -f "${tmp_file:-}" 2>/dev/null || true' RETURN

  plume_trust_render_sudoers "${target_user}" "${os_name}" >"${tmp_file}" || return 1
  chmod 0440 "${tmp_file}" 2>/dev/null || true

  if ! plume_trust_validate_file "${tmp_file}"; then
    plume_err "Generated sudoers rule failed visudo validation; aborting without modifying system."
    return 1
  fi

  if [[ "${dry_run}" == "true" ]]; then
    if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
      local preview
      preview="$(cat "${tmp_file}")"
      printf '{"ok":true,"dry_run":true,"sudoers_file":"%s","user":"%s","content":"%s"}\n' \
        "$(plume_trust_json_escape "${target_file}")" \
        "$(plume_trust_json_escape "${target_user}")" \
        "$(plume_trust_json_escape "${preview}")"
      return 0
    fi
    plume_info "[dry-run] Validated sudoers rule for ${target_file}:"
    cat "${tmp_file}"
    return 0
  fi

  local rc=0
  if [[ "${use_gui}" == "true" ]]; then
    case "${os_name}" in
      Darwin|darwin|macos)
        if ! command -v osascript >/dev/null 2>&1; then
          plume_err "osascript is unavailable; run 'plumectl trust' from a terminal instead."
          return 1
        fi
        local shell_cmd="mkdir -p /etc/sudoers.d && /usr/bin/install -m 0440 -o root -g wheel '${tmp_file}' '${target_file}' && /usr/sbin/visudo -cf '${target_file}'"
        osascript -e "do shell script \"${shell_cmd}\" with administrator privileges with prompt \"Plume wants to enable passwordless local web server (nginx/DNS) reloads.\"" >/dev/null
        rc=$?
        ;;
      Linux|linux)
        if ! command -v pkexec >/dev/null 2>&1; then
          plume_err "pkexec is unavailable; run 'plumectl trust' from a terminal instead."
          return 1
        fi
        pkexec sh -c "mkdir -p /etc/sudoers.d && install -m 0440 -o root -g root '${tmp_file}' '${target_file}' && visudo -cf '${target_file}'"
        rc=$?
        ;;
      *)
        plume_err "GUI privilege prompt not supported on ${os_name}"
        return 1
        ;;
    esac
  else
    local root_group="root"
    if [[ "${os_name}" == "Darwin" || "${os_name}" == "darwin" || "${os_name}" == "macos" ]]; then
      root_group="wheel"
    fi
    if [[ "$(id -u)" -eq 0 ]]; then
      mkdir -p "$(dirname "${target_file}")"
      install -m 0440 -o root -g "${root_group}" "${tmp_file}" "${target_file}"
      rc=$?
    elif command -v sudo >/dev/null 2>&1; then
      sudo mkdir -p "$(dirname "${target_file}")" \
        && sudo install -m 0440 -o root -g "${root_group}" "${tmp_file}" "${target_file}"
      rc=$?
    else
      plume_err "sudo is required to install ${target_file}"
      return 1
    fi
  fi

  if [[ "${rc}" -ne 0 ]]; then
    plume_err "Failed to install ${target_file} (cancelled or permission denied)."
    return "${rc}"
  fi

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"action":"trust","sudoers_file":"%s","user":"%s","installed":true}\n' \
      "$(plume_trust_json_escape "${target_file}")" \
      "$(plume_trust_json_escape "${target_user}")"
    return 0
  fi

  plume_info "Installed scoped Plume sudoers rule at ${target_file}."
  plume_info "Plume CLI, Desktop UI, and Local API can now reload nginx/DNS without prompting for a password."
}

plume_trust_remove() {
  local dry_run="false"
  local use_gui="false"
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --dry-run) dry_run="true"; shift ;;
      --gui) use_gui="true"; shift ;;
      *)
        plume_err "Unknown option for untrust: $1"
        return 2
        ;;
    esac
  done

  local os_name target_file
  os_name="$(plume_trust_os)"
  target_file="$(plume_trust_sudoers_file)"

  if [[ "${dry_run}" == "true" ]]; then
    if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
      printf '{"ok":true,"dry_run":true,"action":"untrust","sudoers_file":"%s"}\n' \
        "$(plume_trust_json_escape "${target_file}")"
      return 0
    fi
    plume_info "[dry-run] Would remove ${target_file}"
    return 0
  fi

  if [[ ! -f "${target_file}" ]]; then
    if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
      printf '{"ok":true,"action":"untrust","sudoers_file":"%s","removed":false,"message":"already_removed"}\n' \
        "$(plume_trust_json_escape "${target_file}")"
      return 0
    fi
    plume_info "No Plume sudoers rule found at ${target_file}."
    return 0
  fi

  local rc=0
  if [[ "${use_gui}" == "true" ]]; then
    case "${os_name}" in
      Darwin|darwin|macos)
        osascript -e "do shell script \"rm -f '${target_file}'\" with administrator privileges with prompt \"Plume wants to remove its passwordless sudoers rule.\"" >/dev/null
        rc=$?
        ;;
      Linux|linux)
        pkexec rm -f "${target_file}"
        rc=$?
        ;;
      *)
        plume_err "GUI privilege prompt not supported on ${os_name}"
        return 1
        ;;
    esac
  else
    if [[ "$(id -u)" -eq 0 ]]; then
      rm -f "${target_file}"
      rc=$?
    elif command -v sudo >/dev/null 2>&1; then
      sudo rm -f "${target_file}"
      rc=$?
    else
      plume_err "sudo is required to remove ${target_file}"
      return 1
    fi
  fi

  if [[ "${rc}" -ne 0 ]]; then
    plume_err "Failed to remove ${target_file}."
    return "${rc}"
  fi

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"action":"untrust","sudoers_file":"%s","removed":true}\n' \
      "$(plume_trust_json_escape "${target_file}")"
    return 0
  fi

  plume_info "Removed Plume sudoers rule ${target_file}."
}

cmd_trust() {
  local sub="${1:-install}"
  case "${sub}" in
    status)
      shift
      plume_trust_status "$@"
      ;;
    install)
      shift
      plume_trust_install "$@"
      ;;
    remove|uninstall|revoke)
      shift
      plume_trust_remove "$@"
      ;;
    --*)
      plume_trust_install "$@"
      ;;
    -h|--help|help)
      cat <<'EOF'
Usage:
  plumectl trust [--dry-run] [--gui] [--user=<name>]
  plumectl trust status [--json]
  plumectl untrust [--dry-run] [--gui]
EOF
      ;;
    *)
      plume_err "Unknown trust subcommand: ${sub}"
      return 2
      ;;
  esac
}

cmd_untrust() {
  plume_trust_remove "$@"
}
