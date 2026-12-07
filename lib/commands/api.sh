#!/usr/bin/env bash
set -euo pipefail

# Phase 33 — Local HTTP API token management & status (127.0.0.1:${PLUME_API_PORT:-4177}).
# Tokens are stored SHA-256 hashed in SQLite (api_tokens) with explicit scopes.

plume_api_usage() {
  cat <<'EOF'
Usage: plumectl api <status|token> [subcommand] [options]

Manage Plume's Local HTTP API (default: http://127.0.0.1:4177) and scoped Bearer tokens.

Subcommands:
  status                                Check if the local API daemon is reachable (--json)
  token create --name=<name> [--scopes=read,services:write,sites:write,admin]
                                        Create a new scoped Bearer token (printed once)
  token list                            List active and revoked tokens (without secrets)
  token revoke <id|name>                Revoke a token immediately
EOF
}

plume_api_port() {
  printf '%s' "${PLUME_API_PORT:-4177}"
}

plume_api_sha256() {
  local raw="$1"
  if command -v shasum >/dev/null 2>&1; then
    printf '%s' "${raw}" | shasum -a 256 | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    printf '%s' "${raw}" | sha256sum | awk '{print $1}'
  elif command -v openssl >/dev/null 2>&1; then
    printf '%s' "${raw}" | openssl dgst -sha256 | awk '{print $NF}'
  else
    plume_err "shasum, sha256sum, or openssl is required for API token hashing"
    return 2
  fi
}

plume_api_validate_scopes() {
  local csv="$1"
  local item cleaned=""
  IFS=',' read -r -a _scopes <<< "${csv}"
  for item in "${_scopes[@]}"; do
    item="$(printf '%s' "${item}" | sed 's/^ *//;s/ *$//')"
    [[ -z "${item}" ]] && continue
    case "${item}" in
      read|services:write|sites:write|admin)
        if [[ -n "${cleaned}" ]]; then
          cleaned="${cleaned},${item}"
        else
          cleaned="${item}"
        fi
        ;;
      *)
        plume_err "invalid API token scope: ${item} (allowed: read, services:write, sites:write, admin)"
        return 2
        ;;
    esac
  done
  if [[ -z "${cleaned}" ]]; then
    plume_err "API token scopes cannot be empty"
    return 2
  fi
  printf '%s' "${cleaned}"
}

cmd_api_status() {
  local port url reachable="false"
  port="$(plume_api_port)"
  url="http://127.0.0.1:${port}/api/v1/health"
  if command -v curl >/dev/null 2>&1; then
    local code
    code="$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 1 "${url}" 2>/dev/null || true)"
    if [[ "${code}" == "200" ]]; then
      reachable="true"
    fi
  fi
  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"command":"api status","data":{"host":"127.0.0.1","port":%s,"url":"%s","reachable":%s},"warnings":[],"errors":[]}\n' \
      "${port}" "${url}" "${reachable}"
    return 0
  fi
  printf 'HOST       127.0.0.1\n'
  printf 'PORT       %s\n' "${port}"
  printf 'URL        %s\n' "${url}"
  printf 'REACHABLE  %s\n' "${reachable}"
}

cmd_api_token_create() {
  local name="" scopes="read,services:write,sites:write"
  local arg
  for arg in "$@"; do
    case "${arg}" in
      --name=*) name="${arg#*=}" ;;
      --scopes=*) scopes="${arg#*=}" ;;
      -h|--help) plume_api_usage; return 0 ;;
    esac
  done
  if [[ -z "${name}" || ! "${name}" =~ ^[A-Za-z0-9._-]+$ ]]; then
    plume_err "usage: plumectl api token create --name=<alphanumeric-name> [--scopes=read,services:write,sites:write,admin]"
    return 2
  fi
  if ! scopes="$(plume_api_validate_scopes "${scopes}")"; then
    return 2
  fi
  if ! plume_state_db_available; then
    plume_err "sqlite3 is required for API token storage"
    return 2
  fi
  plume_state_db_init

  local token_id raw_hex plain_token token_hash ts db
  token_id="tok-$(date '+%s')-$$"
  if command -v openssl >/dev/null 2>&1; then
    raw_hex="$(openssl rand -hex 24)"
  else
    raw_hex="$(LC_ALL=C tr -dc 'a-f0-9' </dev/urandom | head -c 48)"
  fi
  plain_token="plm_${raw_hex}"
  token_hash="$(plume_api_sha256 "${plain_token}")" || return 2
  ts="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  db="$(plume_state_db_file)"

  sqlite3 "${db}" "
INSERT INTO api_tokens (id, name, token_hash, scopes, created_at)
VALUES ('$(plume_state_db_escape "${token_id}")',
        '$(plume_state_db_escape "${name}")',
        '$(plume_state_db_escape "${token_hash}")',
        '$(plume_state_db_escape "${scopes}")',
        '$(plume_state_db_escape "${ts}")');"

  plume_audit_event "$(plume_mode_current)" "api.token.create" "id=${token_id},name=${name},scopes=${scopes}"

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"command":"api token create","data":{"id":"%s","name":"%s","scopes":"%s","token":"%s","created_at":"%s"},"warnings":[],"errors":[]}\n' \
      "${token_id}" "${name}" "${scopes}" "${plain_token}" "${ts}"
    return 0
  fi

  plume_info "API token created (save it now; it will not be shown again)"
  printf 'id=%s\nname=%s\nscopes=%s\ntoken=%s\n' "${token_id}" "${name}" "${scopes}" "${plain_token}"
}

cmd_api_token_list() {
  if ! plume_state_db_available; then
    plume_err "sqlite3 is required for API token storage"
    return 2
  fi
  plume_state_db_init
  local db rows
  db="$(plume_state_db_file)"
  rows="$(sqlite3 -separator '|' "${db}" "SELECT id, name, scopes, created_at, COALESCE(revoked_at, '-') FROM api_tokens ORDER BY created_at DESC;" 2>/dev/null || true)"

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    local json_items="" first="true" id name scopes created revoked
    while IFS='|' read -r id name scopes created revoked; do
      [[ -z "${id}" ]] && continue
      [[ "${first}" == "true" ]] && first="false" || json_items="${json_items},"
      local active="true"
      [[ "${revoked}" != "-" ]] && active="false"
      json_items="${json_items}{\"id\":\"${id}\",\"name\":\"${name}\",\"scopes\":\"${scopes}\",\"created_at\":\"${created}\",\"active\":${active}}"
    done <<< "${rows}"
    printf '{"ok":true,"command":"api token list","data":{"tokens":[%s]},"warnings":[],"errors":[]}\n' "${json_items}"
    return 0
  fi

  printf '%-24s %-18s %-34s %-22s %s\n' "ID" "NAME" "SCOPES" "CREATED_AT" "REVOKED_AT"
  printf '%-24s %-18s %-34s %-22s %s\n' "------------------------" "------------------" "----------------------------------" "----------------------" "----------------------"
  local id name scopes created revoked
  while IFS='|' read -r id name scopes created revoked; do
    [[ -z "${id}" ]] && continue
    printf '%-24s %-18s %-34s %-22s %s\n' "${id}" "${name}" "${scopes}" "${created}" "${revoked}"
  done <<< "${rows}"
}

cmd_api_token_revoke() {
  local ref="${1:-}"
  if [[ -z "${ref}" || "${ref}" == --* ]]; then
    plume_err "usage: plumectl api token revoke <id|name>"
    return 2
  fi
  if ! plume_state_db_available; then
    plume_err "sqlite3 is required for API token storage"
    return 2
  fi
  plume_state_db_init
  local db ts esc_ref count
  db="$(plume_state_db_file)"
  ts="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  esc_ref="$(plume_state_db_escape "${ref}")"
  count="$(sqlite3 "${db}" "SELECT COUNT(*) FROM api_tokens WHERE (id='${esc_ref}' OR name='${esc_ref}') AND revoked_at IS NULL;" 2>/dev/null || echo 0)"
  if [[ "${count}" == "0" ]]; then
    plume_err "active API token not found: ${ref}"
    return 2
  fi
  sqlite3 "${db}" "UPDATE api_tokens SET revoked_at='${ts}' WHERE (id='${esc_ref}' OR name='${esc_ref}') AND revoked_at IS NULL;"
  plume_audit_event "$(plume_mode_current)" "api.token.revoke" "ref=${ref}"

  if [[ "${PLUME_OUTPUT:-text}" == "json" ]]; then
    printf '{"ok":true,"command":"api token revoke","data":{"ref":"%s","revoked":true,"revoked_at":"%s"},"warnings":[],"errors":[]}\n' "${ref}" "${ts}"
    return 0
  fi
  plume_info "API token revoked: ${ref}"
  printf 'ref=%s\nrevoked=true\n' "${ref}"
}

cmd_api_token() {
  local sub="${1:-list}"
  shift || true
  case "${sub}" in
    create) cmd_api_token_create "$@" ;;
    list) cmd_api_token_list "$@" ;;
    revoke) cmd_api_token_revoke "$@" ;;
    -h|--help) plume_api_usage; return 0 ;;
    *)
      plume_err "unknown api token subcommand: ${sub} (use create|list|revoke)"
      return 2
      ;;
  esac
}

cmd_api() {
  if [[ "${PLUME_GLOBAL_HELP:-false}" == "true" ]]; then
    plume_api_usage
    return 0
  fi
  local sub="${1:-status}"
  shift || true
  case "${sub}" in
    status) cmd_api_status "$@" ;;
    token) cmd_api_token "$@" ;;
    -h|--help) plume_api_usage; return 0 ;;
    *)
      plume_err "unknown api subcommand: ${sub} (use status|token)"
      return 2
      ;;
  esac
}
