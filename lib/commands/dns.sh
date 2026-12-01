#!/usr/bin/env bash
set -euo pipefail

# Phase 30 / D-161 — Wildcard local DNS (*.test) via dnsmasq + OS resolver.

plume_dns_usage() {
  cat <<'EOF'
Usage: plumectl dns <status|install|uninstall> [--tld=test] [--dry-run]

Manage wildcard local DNS (default: *.test -> 127.0.0.1) so new sites work
without editing /etc/hosts on every site add.

Subcommands:
  status      Show dnsmasq & OS resolver state (supports --json)
  install     Configure dnsmasq + /etc/resolver/<tld> (macOS) or dnsmasq.d (Linux)
  uninstall   Remove Plume wildcard DNS config for <tld>

Options:
  --tld=<tld>   Top-level domain (default: PLUME_DNS_TLD or "test")
  --dry-run     Print planned actions without writing files or restarting services
EOF
}

plume_dns_effective_os() {
  if [[ -n "${PLUME_DNS_OS_OVERRIDE:-}" ]]; then
    printf '%s' "${PLUME_DNS_OS_OVERRIDE}"
    return 0
  fi
  plume_detect_os
}

plume_dns_validate_tld() {
  local tld="${1:-}"
  if [[ ! "${tld}" =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
    plume_err "invalid TLD: ${tld} (expected lowercase alphanumeric, e.g. test, local)"
    return 2
  fi
  return 0
}

plume_dns_dnsmasq_conf_dir() {
  if [[ -n "${PLUME_DNS_DNSMASQ_CONF_DIR:-}" ]]; then
    printf '%s' "${PLUME_DNS_DNSMASQ_CONF_DIR}"
    return 0
  fi
  local os prefix
  os="$(plume_dns_effective_os)"
  if [[ "${os}" == "macos" ]]; then
    prefix="/opt/homebrew"
    if command -v brew >/dev/null 2>&1; then
      prefix="$(brew --prefix 2>/dev/null || echo /opt/homebrew)"
    elif [[ -d /usr/local/etc ]]; then
      prefix="/usr/local"
    fi
    printf '%s/etc/dnsmasq.d' "${prefix}"
  else
    printf '%s' "/etc/dnsmasq.d"
  fi
}

plume_dns_resolver_dir() {
  if [[ -n "${PLUME_DNS_RESOLVER_DIR:-}" ]]; then
    printf '%s' "${PLUME_DNS_RESOLVER_DIR}"
    return 0
  fi
  printf '%s' "/etc/resolver"
}

plume_dns_resolved_conf_dir() {
  if [[ -n "${PLUME_DNS_RESOLVED_CONF_DIR:-}" ]]; then
    printf '%s' "${PLUME_DNS_RESOLVED_CONF_DIR}"
    return 0
  fi
  printf '%s' "/etc/systemd/resolved.conf.d"
}

plume_dns_write_file() {
  local content="$1"
  local dest="$2"
  local reason="${3:-Writing ${dest} requires administrator privileges.}"
  local tmp dir
  dir="$(dirname "${dest}")"
  tmp="$(mktemp)"
  printf '%s\n' "${content}" > "${tmp}"

  if [[ -d "${dir}" && -w "${dir}" ]]; then
    cp "${tmp}" "${dest}"
    rm -f "${tmp}"
    return 0
  fi

  if [[ ! -d "${dir}" ]]; then
    mkdir -p "${dir}" 2>/dev/null || {
      if command -v sudo >/dev/null 2>&1; then
        sudo -n mkdir -p "${dir}" 2>/dev/null || sudo mkdir -p "${dir}"
      else
        rm -f "${tmp}"
        return 1
      fi
    }
  fi

  if [[ -w "${dir}" ]]; then
    cp "${tmp}" "${dest}"
    rm -f "${tmp}"
    return 0
  fi

  if plume_fs_copy_elevated "${tmp}" "${dest}" "${reason}"; then
    rm -f "${tmp}"
    return 0
  fi
  rm -f "${tmp}"
  return 1
}

plume_dns_remove_file() {
  local target="$1"
  [[ -e "${target}" ]] || return 0
  if rm -f "${target}" 2>/dev/null; then
    return 0
  fi
  if command -v sudo >/dev/null 2>&1; then
    sudo -n rm -f "${target}" 2>/dev/null && return 0
    if ! plume_interactive_is_noninteractive 2>/dev/null; then
      sudo rm -f "${target}" && return 0
    fi
  fi
  return 1
}

cmd_dns_status() {
  local tld="${PLUME_DNS_TLD:-test}"
  local arg
  for arg in "$@"; do
    case "${arg}" in
      --tld=*) tld="${arg#*=}" ;;
      -h|--help) plume_dns_usage; return 0 ;;
    esac
  done
  plume_dns_validate_tld "${tld}" || return 2

  local os dnsmasq_installed="false" conf_dir conf_file resolver_file configured="false"
  os="$(plume_dns_effective_os)"
  if command -v dnsmasq >/dev/null 2>&1 || [[ "${PLUME_NATIVE_HOST_INSTALL_DRIVER:-}" == "mock" ]]; then
    dnsmasq_installed="true"
  fi
  conf_dir="$(plume_dns_dnsmasq_conf_dir)"
  conf_file="${conf_dir}/plume-${tld}.conf"
  if [[ "${os}" == "macos" ]]; then
    resolver_file="$(plume_dns_resolver_dir)/${tld}"
  else
    resolver_file="$(plume_dns_resolved_conf_dir)/plume-${tld}.conf"
  fi

  if [[ -f "${conf_file}" ]]; then
    if [[ "${os}" == "macos" ]]; then
      [[ -f "${resolver_file}" ]] && configured="true"
    else
      configured="true"
    fi
  fi

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"command":"dns status","data":{"os":"%s","tld":"%s","dnsmasq_installed":%s,"configured":%s,"dnsmasq_conf":"%s","resolver_file":"%s"},"warnings":[],"errors":[]}\n' \
      "${os}" "${tld}" "${dnsmasq_installed}" "${configured}" "${conf_file}" "${resolver_file}"
    return 0
  fi

  printf 'OS                %s\n' "${os}"
  printf 'TLD               .%s\n' "${tld}"
  printf 'DNSMASQ_INSTALLED %s\n' "${dnsmasq_installed}"
  printf 'CONFIGURED        %s\n' "${configured}"
  printf 'DNSMASQ_CONF      %s\n' "${conf_file}"
  printf 'RESOLVER_FILE     %s\n' "${resolver_file}"
}

cmd_dns_install() {
  local tld="${PLUME_DNS_TLD:-test}"
  local dry_run="false"
  local arg
  for arg in "$@"; do
    case "${arg}" in
      --tld=*) tld="${arg#*=}" ;;
      --dry-run) dry_run="true" ;;
      -h|--help) plume_dns_usage; return 0 ;;
    esac
  done
  plume_dns_validate_tld "${tld}" || return 2

  local os pm conf_dir conf_file resolver_file dnsmasq_body resolver_body
  os="$(plume_dns_effective_os)"
  pm="$(plume_detect_package_manager)"
  conf_dir="$(plume_dns_dnsmasq_conf_dir)"
  conf_file="${conf_dir}/plume-${tld}.conf"

  if [[ "${os}" == "macos" ]]; then
    resolver_file="$(plume_dns_resolver_dir)/${tld}"
    dnsmasq_body="$(printf '# Managed by Plume (D-161)\naddress=/.%s/127.0.0.1\nlisten-address=127.0.0.1' "${tld}")"
    resolver_body="$(printf '# Managed by Plume (D-161)\nnameserver 127.0.0.1')"
  else
    resolver_file="$(plume_dns_resolved_conf_dir)/plume-${tld}.conf"
    dnsmasq_body="$(printf '# Managed by Plume (D-161)\naddress=/.%s/127.0.0.1\nlisten-address=127.0.0.1\nbind-interfaces' "${tld}")"
    resolver_body="$(printf '# Managed by Plume (D-161)\n[Resolve]\nDNS=127.0.0.1\nDomains=~%s' "${tld}")"
  fi

  if [[ "${dry_run}" == "true" ]]; then
    plume_info "dns install (dry-run): os=${os} tld=.${tld}"
    plume_info "would write: ${conf_file}"
    plume_info "would write: ${resolver_file}"
    printf 'tld=%s\nconf=%s\nresolver=%s\ndry_run=true\n' "${tld}" "${conf_file}" "${resolver_file}"
    return 0
  fi

  # Install dnsmasq if missing (skip in mock mode or when explicitly disabled)
  if [[ "${PLUME_NATIVE_HOST_INSTALL_DRIVER:-}" != "mock" && "${PLUME_DNS_SKIP_PACKAGE_INSTALL:-false}" != "true" ]]; then
    if ! command -v dnsmasq >/dev/null 2>&1; then
      case "${pm}" in
        brew) brew install dnsmasq || return 2 ;;
        apt)
          plume_require_root || return 2
          apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y dnsmasq || return 2
          ;;
        dnf)
          plume_require_root || return 2
          dnf install -y dnsmasq || return 2
          ;;
        *)
          plume_err "dnsmasq not found; install dnsmasq manually and retry"
          return 2
          ;;
      esac
    fi
  fi

  plume_dns_write_file "${dnsmasq_body}" "${conf_file}" "Writing dnsmasq wildcard rule ${conf_file}" || {
    plume_err "failed to write ${conf_file}"
    return 1
  }

  if [[ "${os}" == "macos" || -d "$(dirname "${resolver_file}")" || -n "${PLUME_DNS_RESOLVED_CONF_DIR:-}" ]]; then
    plume_dns_write_file "${resolver_body}" "${resolver_file}" "Writing OS resolver rule ${resolver_file}" || {
      plume_err "failed to write ${resolver_file}"
      return 1
    }
  fi

  # Restart dnsmasq unless mock
  if [[ "${PLUME_NATIVE_HOST_INSTALL_DRIVER:-}" != "mock" && "${PLUME_DNS_SKIP_SERVICE_RESTART:-false}" != "true" ]]; then
    if [[ "${os}" == "macos" ]] && command -v brew >/dev/null 2>&1; then
      HOMEBREW_NO_AUTO_UPDATE=1 brew services restart dnsmasq >/dev/null 2>&1 || true
    elif [[ "${os}" == "linux" ]] && command -v systemctl >/dev/null 2>&1; then
      systemctl enable dnsmasq >/dev/null 2>&1 || true
      systemctl restart dnsmasq >/dev/null 2>&1 || true
      systemctl restart systemd-resolved >/dev/null 2>&1 || true
    fi
  fi

  plume_audit_event "$(plume_mode_current)" "dns.install" "os=${os},tld=${tld}"
  plume_info "wildcard DNS configured: *.${tld} -> 127.0.0.1"
  printf 'tld=%s\nconf=%s\nresolver=%s\n' "${tld}" "${conf_file}" "${resolver_file}"
}

cmd_dns_uninstall() {
  local tld="${PLUME_DNS_TLD:-test}"
  local dry_run="false"
  local arg
  for arg in "$@"; do
    case "${arg}" in
      --tld=*) tld="${arg#*=}" ;;
      --dry-run) dry_run="true" ;;
      -h|--help) plume_dns_usage; return 0 ;;
    esac
  done
  plume_dns_validate_tld "${tld}" || return 2

  local os conf_file resolver_file
  os="$(plume_dns_effective_os)"
  conf_file="$(plume_dns_dnsmasq_conf_dir)/plume-${tld}.conf"
  if [[ "${os}" == "macos" ]]; then
    resolver_file="$(plume_dns_resolver_dir)/${tld}"
  else
    resolver_file="$(plume_dns_resolved_conf_dir)/plume-${tld}.conf"
  fi

  if [[ "${dry_run}" == "true" ]]; then
    plume_info "dns uninstall (dry-run): would remove ${conf_file} and ${resolver_file}"
    printf 'tld=%s\ndry_run=true\n' "${tld}"
    return 0
  fi

  plume_dns_remove_file "${conf_file}" || true
  plume_dns_remove_file "${resolver_file}" || true

  if [[ "${PLUME_NATIVE_HOST_INSTALL_DRIVER:-}" != "mock" && "${PLUME_DNS_SKIP_SERVICE_RESTART:-false}" != "true" ]]; then
    if [[ "${os}" == "macos" ]] && command -v brew >/dev/null 2>&1; then
      HOMEBREW_NO_AUTO_UPDATE=1 brew services restart dnsmasq >/dev/null 2>&1 || true
    elif [[ "${os}" == "linux" ]] && command -v systemctl >/dev/null 2>&1; then
      systemctl restart dnsmasq >/dev/null 2>&1 || true
      systemctl restart systemd-resolved >/dev/null 2>&1 || true
    fi
  fi

  plume_audit_event "$(plume_mode_current)" "dns.uninstall" "os=${os},tld=${tld}"
  plume_info "wildcard DNS removed for *.${tld}"
  printf 'tld=%s\nremoved=true\n' "${tld}"
}

cmd_dns() {
  if [[ "${PLUME_GLOBAL_HELP:-false}" == "true" ]]; then
    plume_dns_usage
    return 0
  fi
  local sub="${1:-status}"
  shift || true
  case "${sub}" in
    status) cmd_dns_status "$@" ;;
    install) cmd_dns_install "$@" ;;
    uninstall) cmd_dns_uninstall "$@" ;;
    -h|--help) plume_dns_usage; return 0 ;;
    *)
      plume_err "unknown dns subcommand: ${sub} (use status|install|uninstall)"
      return 2
      ;;
  esac
}
