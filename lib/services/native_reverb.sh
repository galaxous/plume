#!/usr/bin/env bash
set -euo pipefail

# Native Laravel Reverb via system supervisor. Per-site programs: plume-reverb-<site-id>.

plume_native_reverb_legacy_program_name() {
  printf '%s' "plume-reverb"
}

plume_native_reverb_program_name_for_site() {
  local site_id="$1"
  if [[ "${site_id}" == "__legacy__" ]]; then
    plume_native_reverb_legacy_program_name
    return 0
  fi
  printf 'plume-reverb-%s' "${site_id}"
}

plume_native_reverb_site_enabled() {
  local file="$1"
  [[ "$(plume_sites_record_value "${file}" reverb 2>/dev/null || true)" == "true" ]]
}

plume_native_reverb_site_port() {
  local file="$1"
  local port
  port="$(plume_sites_record_value "${file}" reverb_port 2>/dev/null || true)"
  if [[ -n "${port}" ]]; then
    printf '%s' "${port}"
    return 0
  fi
  printf '%s' "${PLUME_REVERB_PORT:-8080}"
}

plume_native_reverb_list_enabled_site_ids() {
  local id file path
  while IFS= read -r id; do
    [[ -z "${id}" ]] && continue
    file="$(plume_sites_file "${id}" 2>/dev/null || true)"
    [[ -f "${file}" ]] || continue
    plume_native_reverb_site_enabled "${file}" || continue
    path="$(plume_sites_record_value "${file}" path 2>/dev/null || true)"
    [[ -n "${path}" && -f "${path}/artisan" ]] || continue
    printf '%s\n' "${id}"
  done < <(plume_sites_index_ids 2>/dev/null || true)
}

plume_native_reverb_project_path_legacy() {
  local path=""
  if [[ -n "${PLUME_REVERB_PROJECT_PATH:-}" ]]; then
    path="${PLUME_REVERB_PROJECT_PATH}"
    if [[ "${path}" != /* ]]; then
      path="$(cd "${path}" 2>/dev/null && pwd || true)"
    fi
    if [[ -n "${path}" && -f "${path}/artisan" ]]; then
      printf '%s' "${path}"
      return 0
    fi
  fi
  return 1
}

plume_native_reverb_site_project_path() {
  local site_id="$1"
  local file path

  if [[ "${site_id}" == "__legacy__" ]]; then
    plume_native_reverb_project_path_legacy
    return $?
  fi

  file="$(plume_sites_file "${site_id}" 2>/dev/null || true)"
  [[ -f "${file}" ]] || return 1
  path="$(plume_sites_record_value "${file}" path 2>/dev/null || true)"
  if [[ -n "${path}" && -f "${path}/artisan" ]]; then
    if [[ "${path}" != /* ]]; then
      path="$(cd "${path}" 2>/dev/null && pwd || true)"
    fi
    [[ -n "${path}" && -f "${path}/artisan" ]] || return 1
    printf '%s' "${path}"
    return 0
  fi
  return 1
}

plume_native_reverb_php_bin_for_site() {
  local site_id="$1"
  local project="" version="" php_bin="" file

  project="$(plume_native_reverb_site_project_path "${site_id}")" || return 1

  if [[ -n "${PLUME_PHP_BIN:-}" ]]; then
    printf '%s' "${PLUME_PHP_BIN}"
    return 0
  fi

  if [[ "${site_id}" != "__legacy__" ]]; then
    file="$(plume_sites_file "${site_id}" 2>/dev/null || true)"
    if [[ -f "${file}" ]]; then
      version="$(plume_sites_record_php_version "${file}" 2>/dev/null || true)"
    fi
  fi

  if [[ -z "${version}" || "${version}" == "default" ]]; then
    version="${PLUME_PHP_DEFAULT_VERSION:-${PLUME_PHP_VERSION:-8.3}}"
  fi

  if declare -F plume_php_find_cli_bin >/dev/null 2>&1; then
    php_bin="$(plume_php_find_cli_bin "${version}" 2>/dev/null || true)"
  fi
  if [[ -n "${php_bin}" ]]; then
    printf '%s' "${php_bin}"
    return 0
  fi
  if command -v php >/dev/null 2>&1; then
    printf '%s' "$(command -v php)"
    return 0
  fi
  return 1
}

plume_native_reverb_port_for_site() {
  local site_id="$1"
  local file
  if [[ "${site_id}" == "__legacy__" ]]; then
    printf '%s' "${PLUME_REVERB_PORT:-8080}"
    return 0
  fi
  file="$(plume_sites_file "${site_id}" 2>/dev/null || true)"
  if [[ -f "${file}" ]]; then
    plume_native_reverb_site_port "${file}"
    return 0
  fi
  printf '%s' "${PLUME_REVERB_PORT:-8080}"
}

plume_native_reverb_resolve_targets() {
  local site_filter="${PLUME_REVERB_SITE_ID:-}"
  local id
  local -a targets=()

  if [[ -n "${site_filter}" ]]; then
    if ! plume_sites_exists "${site_filter}"; then
      plume_err "site not found: ${site_filter}"
      return 2
    fi
    if ! plume_native_reverb_site_project_path "${site_filter}" >/dev/null 2>&1; then
      plume_err "site ${site_filter} has no Laravel project with artisan"
      return 2
    fi
    printf '%s\n' "${site_filter}"
    return 0
  fi

  while IFS= read -r id; do
    [[ -z "${id}" ]] && continue
    targets+=("${id}")
  done < <(plume_native_reverb_list_enabled_site_ids)

  if (( ${#targets[@]} > 0 )); then
    printf '%s\n' "${targets[@]}"
    return 0
  fi

  if plume_native_reverb_project_path_legacy >/dev/null 2>&1; then
    printf '%s\n' "__legacy__"
    return 0
  fi

  return 2
}

plume_native_reverb_write_program_for_site() {
  local site_id="$1"
  local project php_bin prog_name port

  project="$(plume_native_reverb_site_project_path "${site_id}")" || return 1
  php_bin="$(plume_native_reverb_php_bin_for_site "${site_id}")" || return 1
  prog_name="$(plume_native_reverb_program_name_for_site "${site_id}")"
  port="$(plume_native_reverb_port_for_site "${site_id}")"

  export PLUME_SUPERVISOR_PROGRAM_TEMPLATE="reverb"
  export PLUME_SUPERVISOR_PROGRAM_NAME="${prog_name}"
  export PLUME_SUPERVISOR_PROGRAM_NON_INTERACTIVE="true"
  export PLUME_REVERB_SITE_ID="${site_id}"
  export PLUME_REVERB_PORT="${port}"
  plume_native_supervisor_program_add || return 1
  plume_info "native reverb: program ${prog_name} site=${site_id} port=${port} project=${project} php=${php_bin}"
}

plume_native_reverb_sync_programs() {
  local site_id rc=0 wrote="false"
  while IFS= read -r site_id; do
    [[ -z "${site_id}" ]] && continue
    if ! plume_native_reverb_write_program_for_site "${site_id}"; then
      rc=2
      continue
    fi
    wrote="true"
  done < <(plume_native_reverb_resolve_targets 2>/dev/null || true)

  if [[ "${wrote}" != "true" ]]; then
    return "${rc:-2}"
  fi
  return "${rc}"
}

plume_native_reverb_start() {
  local site_id prog_name rc=0

  if plume_native_driver_is_mock; then
    plume_native_reverb_sync_programs || true
    plume_info "native driver mock start: reverb"
    return 0
  fi

  if ! plume_native_reverb_sync_programs; then
    plume_err "native reverb: no Laravel project with artisan (site update <id> --reverb or set PLUME_REVERB_PROJECT_PATH)"
    return 2
  fi

  plume_native_supervisor_start_system || return 2

  while IFS= read -r site_id; do
    [[ -z "${site_id}" ]] && continue
    prog_name="$(plume_native_reverb_program_name_for_site "${site_id}")"
    if ! plume_native_supervisor_reload_program "${prog_name}"; then
      rc=2
    fi
  done < <(plume_native_reverb_resolve_targets 2>/dev/null || true)

  return "${rc}"
}

plume_native_reverb_stop() {
  local site_id prog_name conf_file
  if plume_native_driver_is_mock; then
    plume_info "native driver mock stop: reverb"
    return 0
  fi

  # Stop all reverb programs (including sites where reverb was just toggled off)
  while IFS= read -r site_id; do
    [[ -z "${site_id}" ]] && continue
    prog_name="$(plume_native_reverb_program_name_for_site "${site_id}")"
    plume_native_supervisorctl stop "${prog_name}" >/dev/null 2>&1 || true
    # If reverb is disabled on this site, remove its .ini and update supervisor
    local file
    file="$(plume_sites_file "${site_id}" 2>/dev/null || true)"
    if [[ -f "${file}" ]] && ! plume_native_reverb_site_enabled "${file}"; then
      conf_file="$(plume_native_supervisor_program_conf_path "${prog_name}" 2>/dev/null || true)"
      if [[ -n "${conf_file}" && -f "${conf_file}" ]]; then
        rm -f "${conf_file}" 2>/dev/null || true
        plume_native_supervisorctl reread >/dev/null 2>&1 || true
        plume_native_supervisorctl update >/dev/null 2>&1 || true
      fi
    fi
  done < <(plume_sites_index_ids 2>/dev/null || true)

  plume_native_supervisorctl stop "$(plume_native_reverb_legacy_program_name)" >/dev/null 2>&1 || true
  return 0
}

plume_native_reverb_is_running() {
  local site_id prog_name st
  if plume_native_driver_is_mock; then
    return 0
  fi
  plume_native_supervisor_health || return 1

  while IFS= read -r site_id; do
    [[ -z "${site_id}" ]] && continue
    prog_name="$(plume_native_reverb_program_name_for_site "${site_id}")"
    st="$(plume_native_supervisor_program_status "${prog_name}" 2>/dev/null || true)"
    if printf '%s' "${st}" | grep -Eq 'RUNNING|STARTING'; then
      return 0
    fi
  done < <(plume_native_reverb_resolve_targets 2>/dev/null || true)

  return 1
}
