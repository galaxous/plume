use crate::auth::{verify_bearer_token, TokenClaims};
use crate::cli::{is_safe_ident, run_plumectl};
use axum::{
    extract::{Path as AxumPath, Query, State},
    http::{HeaderMap, StatusCode},
    response::IntoResponse,
    routing::{get, post, put},
    Json, Router,
};
use serde::Deserialize;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Arc;
use tower_http::cors::{Any, CorsLayer};

#[derive(Clone)]
pub struct AppState {
    pub plumectl_bin: PathBuf,
    pub state_db_path: PathBuf,
    pub state_dir: Option<PathBuf>,
    pub version: String,
    pub internal_token: Option<String>,
    pub ui_dist_dir: Option<PathBuf>,
}

fn extract_and_authorize(
    state: &AppState,
    headers: &HeaderMap,
    required_scope: &str,
) -> Result<TokenClaims, (StatusCode, Json<Value>)> {
    let auth_header = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");

    let token = auth_header
        .strip_prefix("Bearer ")
        .or_else(|| auth_header.strip_prefix("bearer "))
        .map(str::trim)
        .filter(|t| !t.is_empty())
        .ok_or_else(|| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({"ok": false, "error": "missing_or_invalid_bearer_token"})),
            )
        })?;

    if let Some(ref internal) = state.internal_token {
        if !internal.is_empty() && token == internal.as_str() {
            return Ok(TokenClaims {
                id: "desktop-internal".to_string(),
                name: "Plume Desktop".to_string(),
                scopes: vec!["admin".to_string()],
            });
        }
    }

    let claims = verify_bearer_token(&state.state_db_path, token)
        .map_err(|e| {
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"ok": false, "error": e})),
            )
        })?
        .ok_or_else(|| {
            (
                StatusCode::UNAUTHORIZED,
                Json(json!({"ok": false, "error": "invalid_or_revoked_token"})),
            )
        })?;

    if !claims.has_scope(required_scope) {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({
                "ok": false,
                "error": "insufficient_scope",
                "required_scope": required_scope
            })),
        ));
    }
    Ok(claims)
}

async fn exec_json_or_text(state: &AppState, args: Vec<String>) -> impl IntoResponse {
    match run_plumectl(&state.plumectl_bin, state.state_dir.as_ref(), &args).await {
        Ok(res) => {
            if let Ok(parsed) = serde_json::from_str::<Value>(res.stdout.trim()) {
                let code = if res.exit_code == 0 {
                    StatusCode::OK
                } else {
                    StatusCode::BAD_REQUEST
                };
                (code, Json(parsed))
            } else {
                let ok = res.exit_code == 0;
                let code = if ok {
                    StatusCode::OK
                } else {
                    StatusCode::BAD_REQUEST
                };
                (
                    code,
                    Json(json!({
                        "ok": ok,
                        "exit_code": res.exit_code,
                        "stdout": res.stdout,
                        "stderr": res.stderr
                    })),
                )
            }
        }
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e})),
        ),
    }
}

async fn health(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "service": "plume-api",
            "api": "v1",
            "version": state.version
        })),
    )
}

#[derive(Deserialize)]
struct ModeQuery {
    mode: Option<String>,
}

async fn list_services(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ModeQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let mut args = vec!["--json".into(), "services".into(), "status".into()];
    if let Some(m) = q.mode {
        if is_safe_ident(&m) {
            args.push(format!("--mode={m}"));
        }
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn service_action(
    state: Arc<AppState>,
    headers: HeaderMap,
    name: String,
    action: &str,
    mode: Option<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "services:write") {
        return err.into_response();
    }
    if !is_safe_ident(&name) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_service_name"})),
        )
            .into_response();
    }
    let mut args = vec!["services".into(), action.into(), name];
    if let Some(m) = mode {
        if is_safe_ident(&m) {
            args.push(format!("--mode={m}"));
        }
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn service_up(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
    Query(q): Query<ModeQuery>,
) -> impl IntoResponse {
    service_action(state, headers, name, "up", q.mode).await
}

async fn service_down(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
    Query(q): Query<ModeQuery>,
) -> impl IntoResponse {
    service_action(state, headers, name, "down", q.mode).await
}

async fn service_restart(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
    Query(q): Query<ModeQuery>,
) -> impl IntoResponse {
    service_action(state, headers, name, "restart", q.mode).await
}

#[derive(Deserialize)]
struct LogsQuery {
    tail: Option<u32>,
    mode: Option<String>,
}

async fn service_logs(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
    Query(q): Query<LogsQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    if !is_safe_ident(&name) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_service_name"})),
        )
            .into_response();
    }
    let tail = q.tail.unwrap_or(50).min(1000);
    let mut args = vec![
        "services".into(),
        "logs".into(),
        name,
        format!("--tail={tail}"),
    ];
    if let Some(m) = q.mode {
        if is_safe_ident(&m) {
            args.push(format!("--mode={m}"));
        }
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn service_credentials(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    if !is_safe_ident(&name) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_service_name"})),
        )
            .into_response();
    }
    let args = vec![
        "services".into(),
        "credentials".into(),
        name.clone(),
        "--mode=native".into(),
    ];
    match run_plumectl(&state.plumectl_bin, state.state_dir.as_ref(), &args).await {
        Ok(res) if res.exit_code == 0 => {
            let entries: Vec<Value> = res
                .stdout
                .lines()
                .filter_map(|line| {
                    let trimmed = line.trim();
                    let (k, v) = trimmed.split_once('=')?;
                    if k.is_empty() {
                        return None;
                    }
                    Some(json!({ "key": k.trim(), "value": v.trim() }))
                })
                .collect();
            (
                StatusCode::OK,
                Json(json!({
                    "ok": true,
                    "data": {
                        "service": name,
                        "entries": entries,
                        "raw": res.stdout
                    }
                })),
            )
                .into_response()
        }
        Ok(res) => (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "ok": false,
                "error": "credentials_unavailable",
                "stderr": res.stderr,
                "stdout": res.stdout
            })),
        )
            .into_response(),
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e})),
        )
            .into_response(),
    }
}

async fn service_url(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    if !is_safe_ident(&name) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_service_name"})),
        )
            .into_response();
    }
    let args = vec![
        "services".into(),
        "url".into(),
        name.clone(),
        "--mode=native".into(),
    ];
    match run_plumectl(&state.plumectl_bin, state.state_dir.as_ref(), &args).await {
        Ok(res) if res.exit_code == 0 => {
            let url = res
                .stdout
                .lines()
                .find_map(|l| l.trim().strip_prefix("url="))
                .map(|s| s.trim().to_string())
                .unwrap_or_else(|| res.stdout.trim().to_string());
            (
                StatusCode::OK,
                Json(json!({ "ok": true, "data": { "service": name, "url": url } })),
            )
                .into_response()
        }
        Ok(res) => (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "ok": false,
                "error": "url_unavailable",
                "stderr": res.stderr
            })),
        )
            .into_response(),
        Err(e) => (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e})),
        )
            .into_response(),
    }
}

#[derive(Deserialize)]
struct ServiceEnabledPayload {
    enabled: bool,
}

fn service_enabled_env_key(service: &str) -> Option<&'static str> {
    match service {
        "web" | "nginx" | "apache2" | "caddy" => Some("PLUME_WEB_SERVER_ENABLED"),
        "php" => Some("PLUME_PHP_ENABLED"),
        "composer" => Some("PLUME_COMPOSER_ENABLED"),
        "phpmyadmin" => Some("PLUME_PHPMYADMIN_ENABLED"),
        "pgadmin" => Some("PLUME_PGADMIN_ENABLED"),
        "mariadb" => Some("PLUME_MARIADB_ENABLED"),
        "mysql" => Some("PLUME_MYSQL_ENABLED"),
        "postgres" => Some("PLUME_POSTGRES_ENABLED"),
        "redis" => Some("PLUME_REDIS_ENABLED"),
        "memcached" => Some("PLUME_MEMCACHED_ENABLED"),
        "rabbitmq" => Some("PLUME_RABBITMQ_ENABLED"),
        "mongodb" => Some("PLUME_MONGODB_ENABLED"),
        "mongo_webui" => Some("PLUME_MONGO_WEBUI_ENABLED"),
        "redis_webui" => Some("PLUME_REDIS_WEBUI_ENABLED"),
        "mailpit" => Some("PLUME_MAILPIT_ENABLED"),
        "meilisearch" => Some("PLUME_MEILISEARCH_ENABLED"),
        "minio" => Some("PLUME_MINIO_ENABLED"),
        "reverb" => Some("PLUME_REVERB_ENABLED"),
        "supervisor" => Some("PLUME_SUPERVISOR_ENABLED"),
        "horizon" => Some("PLUME_HORIZON_ENABLED"),
        "php_worker" => Some("PLUME_PHP_WORKER_ENABLED"),
        _ => None,
    }
}

async fn set_service_enabled(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(name): AxumPath<String>,
    Json(body): Json<ServiceEnabledPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "services:write") {
        return err.into_response();
    }
    let Some(env_key) = service_enabled_env_key(&name) else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "unsupported_service"})),
        )
            .into_response();
    };
    let val = if body.enabled { "true" } else { "false" };
    let args = vec!["env".into(), "set".into(), format!("{env_key}={val}")];
    exec_json_or_text(&state, args).await.into_response()
}

#[derive(Deserialize)]
struct UseDbEnginePayload {
    engine: String,
}

async fn use_db_engine(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<UseDbEnginePayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "services:write") {
        return err.into_response();
    }
    if !matches!(body.engine.as_str(), "mariadb" | "mysql" | "postgres") {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_db_engine"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec![
            "services".into(),
            "use".into(),
            body.engine,
            "--mode=native".into(),
        ],
    )
    .await
    .into_response()
}

async fn list_sites(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    exec_json_or_text(&state, vec!["--json".into(), "site".into(), "list".into()])
        .await
        .into_response()
}

fn is_safe_upstream_url(val: &str) -> bool {
    let trimmed = val.trim();
    (trimmed.starts_with("http://") || trimmed.starts_with("https://"))
        && trimmed.len() <= 256
        && trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | ':' | '/'))
}

#[derive(Deserialize)]
struct CreateSitePayload {
    path: Option<String>,
    domain: String,
    server: Option<String>,
    php: Option<String>,
    upstream: Option<String>,
    horizon: Option<bool>,
    reverb: Option<bool>,
    reverb_port: Option<String>,
    publish: Option<bool>,
    reload: Option<bool>,
}

async fn create_site(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CreateSitePayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    let upstream = body
        .upstream
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    if let Some(ref u) = upstream {
        if !is_safe_upstream_url(u) {
            return (
                StatusCode::BAD_REQUEST,
                Json(json!({"ok": false, "error": "invalid_upstream_url"})),
            )
                .into_response();
        }
    }
    let path_str = body
        .path
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    if (path_str.is_none() && upstream.is_none()) || !is_safe_ident(&body.domain) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_path_or_domain"})),
        )
            .into_response();
    }
    let server = body.server.unwrap_or_else(|| "nginx".into());
    if !matches!(server.as_str(), "nginx" | "apache2" | "caddy") {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_server"})),
        )
            .into_response();
    }
    let mut args = vec![
        "site".into(),
        "add".into(),
        format!("--domain={}", body.domain),
        format!("--server={server}"),
    ];
    if let Some(p) = path_str {
        args.push(format!("--path={p}"));
    }
    if let Some(u) = upstream {
        args.push(format!("--upstream={u}"));
    }
    if let Some(php) = body.php {
        if is_safe_ident(&php) {
            args.push(format!("--php={php}"));
        }
    }
    if body.horizon.unwrap_or(false) {
        args.push("--horizon".into());
    }
    if body.reverb.unwrap_or(false) {
        args.push("--reverb".into());
    }
    if let Some(rp) = body.reverb_port.as_deref().filter(|s| !s.trim().is_empty()) {
        args.push(format!("--reverb-port={}", rp.trim()));
    }
    if body.publish.unwrap_or(true) {
        args.push("--publish".into());
    }
    if body.reload.unwrap_or(true) {
        args.push("--reload".into());
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn get_site(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    if !is_safe_ident(&id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_site_id"})),
        )
            .into_response();
    }
    exec_json_or_text(&state, vec!["--json".into(), "site".into(), "check".into(), id])
        .await
        .into_response()
}

#[derive(Deserialize)]
struct UpdateSitePayload {
    path: Option<String>,
    domain: Option<String>,
    server: Option<String>,
    php: Option<String>,
    upstream: Option<String>,
    clear_upstream: Option<bool>,
    horizon: Option<bool>,
    reverb: Option<bool>,
    reverb_port: Option<String>,
    cert_id: Option<String>,
    clear_cert: Option<bool>,
    publish: Option<bool>,
    reload: Option<bool>,
}

async fn update_site(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<UpdateSitePayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    if !is_safe_ident(&id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_site_id"})),
        )
            .into_response();
    }
    let mut args = vec!["site".into(), "update".into(), id];
    if let Some(path) = body.path {
        if !path.trim().is_empty() {
            args.push(format!("--path={}", path.trim()));
        }
    }
    if let Some(domain) = body.domain {
        let cleaned = domain.trim();
        if !cleaned.is_empty()
            && cleaned
                .split(',')
                .all(|d| is_safe_ident(d.trim()))
        {
            args.push(format!("--domain={cleaned}"));
        }
    }
    if let Some(server) = body.server {
        if matches!(server.as_str(), "nginx" | "apache2" | "caddy") {
            args.push(format!("--server={server}"));
        }
    }
    if let Some(php) = body.php {
        if is_safe_ident(&php) {
            args.push(format!("--php={php}"));
        }
    }
    if body.clear_upstream.unwrap_or(false) {
        args.push("--clear-upstream".into());
    } else if let Some(u) = body.upstream {
        let trimmed = u.trim();
        if !trimmed.is_empty() {
            if !is_safe_upstream_url(trimmed) {
                return (
                    StatusCode::BAD_REQUEST,
                    Json(json!({"ok": false, "error": "invalid_upstream_url"})),
                )
                    .into_response();
            }
            args.push(format!("--upstream={trimmed}"));
        }
    }
    if let Some(h) = body.horizon {
        args.push(if h { "--horizon".into() } else { "--no-horizon".into() });
    }
    if let Some(r) = body.reverb {
        args.push(if r { "--reverb".into() } else { "--no-reverb".into() });
    }
    if let Some(rp) = body.reverb_port.as_deref().filter(|s| !s.trim().is_empty()) {
        args.push(format!("--reverb-port={}", rp.trim()));
    }
    if body.clear_cert.unwrap_or(false) {
        args.push("--clear-cert".into());
    } else if let Some(cert_id) = body.cert_id {
        if is_safe_ident(&cert_id) {
            args.push(format!("--cert-id={cert_id}"));
        }
    }
    if body.publish.unwrap_or(true) {
        args.push("--publish".into());
    }
    if body.reload.unwrap_or(true) {
        args.push("--reload".into());
    }
    let reverb_action = body.reverb;
    let resp = exec_json_or_text(&state, args).await.into_response();
    if resp.status().is_success() {
        if let Some(enabled) = reverb_action {
            let sub = if enabled { "up" } else { "down" };
            let _ = exec_json_or_text(
                &state,
                vec!["services".into(), sub.into(), "reverb".into(), "--mode=native".into()],
            )
            .await;
        }
    }
    resp
}

async fn publish_site(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    if !is_safe_ident(&id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_site_id"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec!["site".into(), "publish".into(), id, "--reload".into()],
    )
    .await
    .into_response()
}

#[derive(Deserialize)]
struct SiteSslPayload {
    domain: String,
    enable: bool,
}

async fn toggle_site_ssl(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<SiteSslPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    if !is_safe_ident(&id) || !is_safe_ident(body.domain.trim()) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_site_or_domain"})),
        )
            .into_response();
    }
    if !body.enable {
        return exec_json_or_text(
            &state,
            vec![
                "site".into(),
                "update".into(),
                id,
                "--clear-cert".into(),
                "--publish".into(),
                "--reload".into(),
            ],
        )
        .await
        .into_response();
    }
    // Issue a local certificate for this domain, extract cert_id, then bind & publish.
    let issue_args = vec![
        "--json".into(),
        "security".into(),
        "cert".into(),
        "issue".into(),
        format!("--domains={}", body.domain.trim()),
    ];
    let issue_res = match run_plumectl(&state.plumectl_bin, state.state_dir.as_ref(), &issue_args).await {
        Ok(r) => r,
        Err(e) => {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"ok": false, "error": e})),
            )
                .into_response();
        }
    };
    if issue_res.exit_code != 0 {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "ok": false,
                "error": "cert_issue_failed",
                "stdout": issue_res.stdout,
                "stderr": issue_res.stderr
            })),
        )
            .into_response();
    }
    let cert_id = serde_json::from_str::<Value>(issue_res.stdout.trim())
        .ok()
        .and_then(|v| {
            v.get("data")
                .and_then(|d| d.get("id").or_else(|| d.get("cert_id")))
                .or_else(|| v.get("id").or_else(|| v.get("cert_id")))
                .and_then(|s| s.as_str())
                .map(|s| s.to_string())
        })
        .unwrap_or_default();
    if cert_id.is_empty() || !is_safe_ident(&cert_id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({
                "ok": false,
                "error": "cert_id_parse_failed",
                "stdout": issue_res.stdout
            })),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec![
            "site".into(),
            "update".into(),
            id,
            format!("--cert-id={cert_id}"),
            "--publish".into(),
            "--reload".into(),
        ],
    )
    .await
    .into_response()
}

async fn remove_site(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    if !is_safe_ident(&id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_site_id"})),
        )
            .into_response();
    }
    exec_json_or_text(&state, vec!["site".into(), "remove".into(), id])
        .await
        .into_response()
}

fn is_valid_php_version(v: &str) -> bool {
    let mut parts = v.split('.');
    match (parts.next(), parts.next(), parts.next()) {
        (Some(major), Some(minor), None) => {
            !major.is_empty()
                && !minor.is_empty()
                && major.len() <= 2
                && minor.len() <= 2
                && major.chars().all(|c| c.is_ascii_digit())
                && minor.chars().all(|c| c.is_ascii_digit())
        }
        _ => false,
    }
}

async fn list_php(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    exec_json_or_text(&state, vec!["--json".into(), "php".into(), "list".into()])
        .await
        .into_response()
}

#[derive(Deserialize)]
struct PhpVersionPayload {
    version: String,
}

async fn set_php_default(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<PhpVersionPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    if !is_valid_php_version(&body.version) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_php_version"})),
        )
            .into_response();
    }
    exec_json_or_text(&state, vec!["php".into(), "use".into(), body.version])
        .await
        .into_response()
}

async fn install_php(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<PhpVersionPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    if !is_valid_php_version(&body.version) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_php_version"})),
        )
            .into_response();
    }
    exec_json_or_text(&state, vec!["php".into(), "install".into(), body.version])
        .await
        .into_response()
}

#[derive(Deserialize, Default)]
struct PhpExtQuery {
    version: Option<String>,
}

async fn php_ext_resolve(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<PhpExtQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let target = q.version.unwrap_or_else(|| "all".to_string());
    if target != "all" && !is_valid_php_version(&target) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_php_version"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec![
            "--json".into(),
            "php".into(),
            "ext".into(),
            "resolve".into(),
            target,
        ],
    )
    .await
    .into_response()
}

#[derive(Deserialize, Default)]
struct PhpExtSyncPayload {
    version: Option<String>,
}

async fn php_ext_sync(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Option<Json<PhpExtSyncPayload>>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let target = body
        .and_then(|b| b.0.version)
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| "all".to_string());
    if target != "all" && !is_valid_php_version(&target) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_php_version"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec!["php".into(), "ext".into(), "sync".into(), target],
    )
    .await
    .into_response()
}

async fn dns_status(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    exec_json_or_text(&state, vec!["--json".into(), "dns".into(), "status".into()])
        .await
        .into_response()
}

#[derive(Deserialize)]
struct DnsPayload {
    tld: Option<String>,
}

async fn dns_install(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<DnsPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let tld = body.tld.unwrap_or_else(|| "test".into());
    if !is_safe_ident(&tld) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_tld"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec!["dns".into(), "install".into(), format!("--tld={tld}")],
    )
    .await
    .into_response()
}

async fn dns_uninstall(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<DnsPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let tld = body.tld.unwrap_or_else(|| "test".into());
    if !is_safe_ident(&tld) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_tld"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec!["dns".into(), "uninstall".into(), format!("--tld={tld}")],
    )
    .await
    .into_response()
}

async fn list_certs(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    exec_json_or_text(&state, vec!["security".into(), "cert".into(), "list".into()])
        .await
        .into_response()
}

async fn trust_ca(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    exec_json_or_text(
        &state,
        vec!["security".into(), "cert".into(), "trust-ca".into()],
    )
    .await
    .into_response()
}

async fn probe_runtime(id: &str, name: &str, bin: &str, version_arg: &str, install_hint: &str) -> Value {
    let which = tokio::process::Command::new("which")
        .arg(bin)
        .output()
        .await
        .ok();
    let path = which
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .filter(|s| !s.is_empty());

    if let Some(bin_path) = path {
        let ver_out = tokio::process::Command::new(&bin_path)
            .arg(version_arg)
            .output()
            .await
            .ok();
        let raw = ver_out
            .map(|o| {
                let s = String::from_utf8_lossy(&o.stdout).trim().to_string();
                if s.is_empty() {
                    String::from_utf8_lossy(&o.stderr).trim().to_string()
                } else {
                    s
                }
            })
            .unwrap_or_default();
        let first_line = raw.lines().next().unwrap_or("installed").to_string();
        json!({
            "id": id,
            "name": name,
            "installed": true,
            "version": first_line,
            "path": bin_path,
            "install_hint": install_hint
        })
    } else {
        json!({
            "id": id,
            "name": name,
            "installed": false,
            "version": null,
            "path": null,
            "install_hint": install_hint
        })
    }
}

async fn list_runtimes(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let items = vec![
        probe_runtime("rust", "Rust / Cargo", "rustc", "--version", "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh").await,
        probe_runtime("node", "Node.js", "node", "-v", "brew install node  # or nvm install --lts").await,
        probe_runtime("java", "Java / JVM", "java", "-version", "brew install openjdk  # or sdk install java").await,
        probe_runtime("dotnet", ".NET SDK", "dotnet", "--version", "brew install --cask dotnet-sdk").await,
        probe_runtime("go", "Go", "go", "version", "brew install go").await,
        probe_runtime("python", "Python 3", "python3", "--version", "brew install python").await,
        probe_runtime("php", "PHP", "php", "-v", "plumectl php install 8.4").await,
    ];
    (
        StatusCode::OK,
        Json(json!({ "ok": true, "command": "runtimes", "data": { "runtimes": items } })),
    )
        .into_response()
}

async fn doctor_check(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    exec_json_or_text(&state, vec!["doctor".into(), "check".into()])
        .await
        .into_response()
}

async fn list_tokens(State(state): State<Arc<AppState>>, headers: HeaderMap) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    exec_json_or_text(
        &state,
        vec!["--json".into(), "api".into(), "token".into(), "list".into()],
    )
    .await
    .into_response()
}

#[derive(Deserialize)]
struct CreateTokenPayload {
    name: String,
    scopes: Option<String>,
}

async fn create_token(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<CreateTokenPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    if !is_safe_ident(&body.name) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_token_name"})),
        )
            .into_response();
    }
    let scopes = body
        .scopes
        .unwrap_or_else(|| "read,services:write,sites:write".into());
    exec_json_or_text(
        &state,
        vec![
            "--json".into(),
            "api".into(),
            "token".into(),
            "create".into(),
            format!("--name={}", body.name),
            format!("--scopes={scopes}"),
        ],
    )
    .await
    .into_response()
}

async fn revoke_token(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(token_ref): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    if !is_safe_ident(&token_ref) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_token_ref"})),
        )
            .into_response();
    }
    exec_json_or_text(
        &state,
        vec![
            "--json".into(),
            "api".into(),
            "token".into(),
            "revoke".into(),
            token_ref,
        ],
    )
    .await
    .into_response()
}

async fn trust_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    exec_json_or_text(
        &state,
        vec!["--json".into(), "trust".into(), "status".into()],
    )
    .await
    .into_response()
}

#[derive(Deserialize, Default)]
struct TrustActionBody {
    dry_run: Option<bool>,
}

async fn trust_install(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Option<Json<TrustActionBody>>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let mut args = vec!["--json".into(), "trust".into(), "--gui".into()];
    if body.as_ref().and_then(|b| b.dry_run).unwrap_or(false) {
        args.push("--dry-run".into());
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn trust_remove(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    exec_json_or_text(
        &state,
        vec!["--json".into(), "untrust".into(), "--gui".into()],
    )
    .await
    .into_response()
}

#[derive(Deserialize, Default)]
struct ProjectPathQuery {
    path: Option<String>,
}

fn sanitize_project_path(raw: Option<String>) -> Option<String> {
    let p = raw?.trim().to_string();
    if p.is_empty() || p.len() > 512 || p.contains('\0') || p.contains('\n') || p.contains('\r') {
        return None;
    }
    Some(p)
}

async fn queue_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ProjectPathQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let mut args = vec!["queue".into(), "status".into()];
    if let Some(p) = sanitize_project_path(q.path) {
        args.push(format!("--path={p}"));
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn queue_failed(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ProjectPathQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let mut args = vec!["queue".into(), "list".into()];
    if let Some(p) = sanitize_project_path(q.path) {
        args.push(format!("--path={p}"));
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn schedule_status(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ProjectPathQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let mut args = vec!["schedule".into(), "status".into()];
    if let Some(p) = sanitize_project_path(q.path) {
        args.push(format!("--path={p}"));
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn schedule_list(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Query(q): Query<ProjectPathQuery>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let mut args = vec!["schedule".into(), "list".into()];
    if let Some(p) = sanitize_project_path(q.path) {
        args.push(format!("--path={p}"));
    }
    exec_json_or_text(&state, args).await.into_response()
}

#[derive(Deserialize, Default)]
struct ScheduleRunPayload {
    path: Option<String>,
}

async fn schedule_run_once(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Option<Json<ScheduleRunPayload>>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "services:write") {
        return err.into_response();
    }
    let mut args = vec!["schedule".into(), "run-once".into()];
    if let Some(p) = sanitize_project_path(body.and_then(|b| b.0.path)) {
        args.push(format!("--path={p}"));
    }
    exec_json_or_text(&state, args).await.into_response()
}

#[derive(Deserialize, Default)]
struct ScheduleCronPayload {
    path: Option<String>,
    remove: Option<bool>,
}

async fn schedule_cron_toggle(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<ScheduleCronPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "services:write") {
        return err.into_response();
    }
    let mut args = vec!["schedule".into(), "cron-install".into()];
    if let Some(p) = sanitize_project_path(body.path) {
        args.push(format!("--path={p}"));
    }
    if body.remove.unwrap_or(false) {
        args.push("--remove".into());
    }
    exec_json_or_text(&state, args).await.into_response()
}

fn plume_config_root(state: &AppState) -> PathBuf {
    if let Some(ref sd) = state.state_dir {
        if sd.file_name().and_then(|n| n.to_str()) == Some("state") {
            if let Some(parent) = sd.parent() {
                return parent.to_path_buf();
            }
        }
        return sd.clone();
    }
    let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
    PathBuf::from(home).join(".config/plume")
}

fn parse_dotenv_entries(content: &str) -> Vec<Value> {
    let mut out = Vec::new();
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        let stripped = trimmed.strip_prefix("export ").map(str::trim).unwrap_or(trimmed);
        if let Some((k, v)) = stripped.split_once('=') {
            let key = k.trim();
            if !key.is_empty() {
                out.push(json!({ "key": key, "value": v.trim() }));
            }
        }
    }
    out
}

fn apply_dotenv_updates(existing: &str, updates: &std::collections::BTreeMap<String, String>) -> String {
    let mut seen = std::collections::BTreeSet::new();
    let mut lines_out: Vec<String> = Vec::new();

    for line in existing.lines() {
        let trimmed = line.trim();
        if !trimmed.is_empty() && !trimmed.starts_with('#') {
            let stripped = trimmed.strip_prefix("export ").map(str::trim).unwrap_or(trimmed);
            if let Some((k, _)) = stripped.split_once('=') {
                let key = k.trim();
                if let Some(new_val) = updates.get(key) {
                    lines_out.push(format!("{key}={new_val}"));
                    seen.insert(key.to_string());
                    continue;
                }
            }
        }
        lines_out.push(line.to_string());
    }

    for (k, v) in updates {
        if !seen.contains(k)
            && !k.trim().is_empty()
            && k.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            lines_out.push(format!("{k}={v}"));
        }
    }

    let mut joined = lines_out.join("\n");
    if !joined.ends_with('\n') {
        joined.push('\n');
    }
    joined
}

fn resolve_site_project_path(config_root: &PathBuf, site_id: &str) -> Option<PathBuf> {
    if !is_safe_ident(site_id) {
        return None;
    }
    let yml = config_root.join("sites").join(format!("{site_id}.yml"));
    let text = std::fs::read_to_string(yml).ok()?;
    for line in text.lines() {
        let t = line.trim();
        if let Some(rest) = t.strip_prefix("path:") {
            let p = rest.trim().trim_matches('"').trim_matches('\'');
            if !p.is_empty() {
                return Some(PathBuf::from(p));
            }
        }
    }
    None
}

fn resolve_site_vhost_paths(config_root: &PathBuf, site_id: &str) -> (PathBuf, Option<PathBuf>) {
    let state_vhost = config_root
        .join("sites/nginx")
        .join(format!("{site_id}.conf"));
    let candidates = [
        PathBuf::from(format!("/opt/homebrew/etc/nginx/servers/{site_id}.conf")),
        PathBuf::from(format!("/usr/local/etc/nginx/servers/{site_id}.conf")),
        PathBuf::from(format!("/etc/nginx/conf.d/{site_id}.conf")),
        PathBuf::from(format!("/etc/nginx/sites-enabled/{site_id}.conf")),
    ];
    let active = candidates.into_iter().find(|p| p.exists());
    (state_vhost, active)
}

async fn get_global_config(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let env_path = root.join(".env");
    let manifest_path = root.join("services.yml");
    let env_raw = std::fs::read_to_string(&env_path).unwrap_or_default();
    let manifest_raw = std::fs::read_to_string(&manifest_path).unwrap_or_default();
    let entries = parse_dotenv_entries(&env_raw);

    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "data": {
                "env_path": env_path,
                "env_raw": env_raw,
                "entries": entries,
                "manifest_path": manifest_path,
                "manifest_raw": manifest_raw
            }
        })),
    )
        .into_response()
}

#[derive(Deserialize, Default)]
struct DotenvUpdatePayload {
    raw: Option<String>,
    updates: Option<std::collections::BTreeMap<String, String>>,
}

async fn put_global_env(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<DotenvUpdatePayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let _ = std::fs::create_dir_all(&root);
    let env_path = root.join(".env");
    let next_content = if let Some(raw) = body.raw {
        raw
    } else if let Some(updates) = body.updates {
        let existing = std::fs::read_to_string(&env_path).unwrap_or_default();
        apply_dotenv_updates(&existing, &updates)
    } else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "missing_raw_or_updates"})),
        )
            .into_response();
    };
    if let Err(e) = std::fs::write(&env_path, &next_content) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e.to_string()})),
        )
            .into_response();
    }
    (
        StatusCode::OK,
        Json(json!({"ok": true, "env_path": env_path})),
    )
        .into_response()
}

#[derive(Deserialize)]
struct TextContentPayload {
    content: String,
    reload: Option<bool>,
}

async fn put_global_manifest(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    Json(body): Json<TextContentPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let _ = std::fs::create_dir_all(&root);
    let manifest_path = root.join("services.yml");
    if let Err(e) = std::fs::write(&manifest_path, &body.content) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e.to_string()})),
        )
            .into_response();
    }
    (
        StatusCode::OK,
        Json(json!({"ok": true, "manifest_path": manifest_path})),
    )
        .into_response()
}

async fn get_site_config(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let Some(project_path) = resolve_site_project_path(&root, &id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({"ok": false, "error": "site_not_found"})),
        )
            .into_response();
    };
    let path_exists = project_path.is_dir();
    let project_env_path = project_path.join(".env");
    let project_env_raw = std::fs::read_to_string(&project_env_path).unwrap_or_default();
    let project_env_entries = parse_dotenv_entries(&project_env_raw);

    let plume_yml_path = project_path.join("plume.yml");
    let plume_yml_raw = std::fs::read_to_string(&plume_yml_path).unwrap_or_default();

    let (state_vhost, active_vhost) = resolve_site_vhost_paths(&root, &id);
    let chosen_vhost = active_vhost.clone().unwrap_or_else(|| state_vhost.clone());
    let vhost_raw = std::fs::read_to_string(&chosen_vhost).unwrap_or_default();

    let reverb_candidates = [
        PathBuf::from(format!("/opt/homebrew/etc/supervisor.d/plume-reverb-{id}.ini")),
        PathBuf::from(format!("/usr/local/etc/supervisor.d/plume-reverb-{id}.ini")),
        PathBuf::from(format!("/etc/supervisor/conf.d/plume-reverb-{id}.conf")),
        PathBuf::from(format!("/etc/supervisord.d/plume-reverb-{id}.ini")),
    ];
    let reverb_ini_path = reverb_candidates
        .iter()
        .find(|p| p.is_file())
        .cloned()
        .unwrap_or_else(|| reverb_candidates[0].clone());
    let reverb_ini_raw = std::fs::read_to_string(&reverb_ini_path).unwrap_or_default();

    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "data": {
                "id": id,
                "project_path": project_path,
                "path_exists": path_exists,
                "project_env_path": project_env_path,
                "project_env_exists": project_env_path.is_file(),
                "project_env_entries": project_env_entries,
                "project_env_raw": project_env_raw,
                "plume_yml_path": plume_yml_path,
                "plume_yml_exists": plume_yml_path.is_file(),
                "plume_yml_raw": plume_yml_raw,
                "vhost_path": chosen_vhost,
                "vhost_exists": chosen_vhost.is_file(),
                "vhost_raw": vhost_raw,
                "reverb_ini_path": reverb_ini_path,
                "reverb_ini_exists": reverb_ini_path.is_file(),
                "reverb_ini_raw": reverb_ini_raw
            }
        })),
    )
        .into_response()
}

async fn put_site_project_env(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<DotenvUpdatePayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let Some(project_path) = resolve_site_project_path(&root, &id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({"ok": false, "error": "site_not_found"})),
        )
            .into_response();
    };
    if !project_path.is_dir() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "project_directory_missing"})),
        )
            .into_response();
    }
    let env_path = project_path.join(".env");
    let next_content = if let Some(raw) = body.raw {
        raw
    } else if let Some(updates) = body.updates {
        let existing = std::fs::read_to_string(&env_path).unwrap_or_default();
        apply_dotenv_updates(&existing, &updates)
    } else {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "missing_raw_or_updates"})),
        )
            .into_response();
    };
    if let Err(e) = std::fs::write(&env_path, &next_content) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e.to_string()})),
        )
            .into_response();
    }
    (
        StatusCode::OK,
        Json(json!({"ok": true, "project_env_path": env_path})),
    )
        .into_response()
}

async fn put_site_plume_yml(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<TextContentPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let Some(project_path) = resolve_site_project_path(&root, &id) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({"ok": false, "error": "site_not_found"})),
        )
            .into_response();
    };
    if !project_path.is_dir() {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "project_directory_missing"})),
        )
            .into_response();
    }
    let yml_path = project_path.join("plume.yml");
    if let Err(e) = std::fs::write(&yml_path, &body.content) {
        return (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({"ok": false, "error": e.to_string()})),
        )
            .into_response();
    }
    (
        StatusCode::OK,
        Json(json!({"ok": true, "plume_yml_path": yml_path})),
    )
        .into_response()
}

async fn put_site_vhost(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    Json(body): Json<TextContentPayload>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    if !is_safe_ident(&id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_site_id"})),
        )
            .into_response();
    }
    let root = plume_config_root(&state);
    let (state_vhost, active_vhost) = resolve_site_vhost_paths(&root, &id);
    if let Some(parent) = state_vhost.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = std::fs::write(&state_vhost, &body.content);
    if let Some(ref active) = active_vhost {
        if let Err(e) = std::fs::write(active, &body.content) {
            return (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(json!({"ok": false, "error": format!("failed writing {:?}: {e}", active)})),
            )
                .into_response();
        }
    }
    if body.reload.unwrap_or(true) {
        let _ = run_plumectl(
            &state.plumectl_bin,
            state.state_dir.as_ref(),
            &["services".into(), "restart".into(), "nginx".into()],
        )
        .await;
    }
    (
        StatusCode::OK,
        Json(json!({
            "ok": true,
            "state_vhost": state_vhost,
            "active_vhost": active_vhost
        })),
    )
        .into_response()
}

async fn prune_stale_sites(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "sites:write") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let index_path = root.join("sites/index.yml");
    let text = std::fs::read_to_string(&index_path).unwrap_or_default();
    let mut removed = Vec::new();
    let mut kept_lines = Vec::new();

    for line in text.lines() {
        let t = line.trim();
        if let Some(id_raw) = t.strip_prefix("- ") {
            let site_id = id_raw.trim();
            if is_safe_ident(site_id) {
                let stale = match resolve_site_project_path(&root, site_id) {
                    Some(proj_path) => {
                        let p_str = proj_path.to_string_lossy();
                        !proj_path.is_dir() || p_str == "/tmp" || p_str.starts_with("/tmp/plume-smoke")
                    }
                    None => true,
                };
                if stale {
                    let _ = std::fs::remove_file(root.join("sites").join(format!("{site_id}.yml")));
                    let (state_vhost, active_vhost) = resolve_site_vhost_paths(&root, site_id);
                    let _ = std::fs::remove_file(state_vhost);
                    if let Some(active) = active_vhost {
                        let _ = std::fs::remove_file(active);
                    }
                    removed.push(site_id.to_string());
                    continue;
                }
            }
        }
        kept_lines.push(line.to_string());
    }

    if !removed.is_empty() {
        let mut next_index = kept_lines.join("\n");
        if !next_index.ends_with('\n') {
            next_index.push('\n');
        }
        let _ = std::fs::write(&index_path, next_index);
    }
    (
        StatusCode::OK,
        Json(json!({ "ok": true, "data": { "removed": removed } })),
    )
        .into_response()
}

async fn list_backups(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "read") {
        return err.into_response();
    }
    let root = plume_config_root(&state);
    let backups_dir = root.join("state/backups");
    let mut items = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&backups_dir) {
        for entry in rd.flatten() {
            let path = entry.path();
            let fname = entry.file_name().to_string_lossy().to_string();
            if !fname.ends_with(".tar.gz") && !fname.ends_with(".tgz") {
                continue;
            }
            let meta = entry.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let id = fname
                .trim_end_matches(".tar.gz")
                .trim_end_matches(".tgz")
                .to_string();
            items.push(json!({
                "id": id,
                "filename": fname,
                "path": path,
                "size_bytes": size_bytes
            }));
        }
    }
    items.sort_by(|a, b| {
        let fa = a.get("filename").and_then(|v| v.as_str()).unwrap_or("");
        let fb = b.get("filename").and_then(|v| v.as_str()).unwrap_or("");
        fb.cmp(fa)
    });
    (
        StatusCode::OK,
        Json(json!({ "ok": true, "data": { "backups_dir": backups_dir, "backups": items } })),
    )
        .into_response()
}

#[derive(Deserialize, Default)]
struct CreateBackupPayload {
    scope: Option<String>,
    name: Option<String>,
}

async fn create_backup(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    body: Option<Json<CreateBackupPayload>>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    let payload = body.map(|b| b.0).unwrap_or_default();
    let scope = payload.scope.unwrap_or_else(|| "all".into());
    if !matches!(scope.as_str(), "all" | "config" | "db") {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_scope"})),
        )
            .into_response();
    }
    let mut args = vec![
        "backup".into(),
        "create".into(),
        "--mode=native".into(),
        format!("--scope={scope}"),
    ];
    if let Some(name) = payload.name {
        let n = name.trim();
        if !n.is_empty() && is_safe_ident(n) {
            args.push(format!("--name={n}"));
        }
    }
    exec_json_or_text(&state, args).await.into_response()
}

#[derive(Deserialize, Default)]
struct RestoreBackupPayload {
    dry_run: Option<bool>,
}

async fn restore_backup(
    State(state): State<Arc<AppState>>,
    headers: HeaderMap,
    AxumPath(id): AxumPath<String>,
    body: Option<Json<RestoreBackupPayload>>,
) -> impl IntoResponse {
    if let Err(err) = extract_and_authorize(&state, &headers, "admin") {
        return err.into_response();
    }
    if !is_safe_ident(&id) {
        return (
            StatusCode::BAD_REQUEST,
            Json(json!({"ok": false, "error": "invalid_backup_id"})),
        )
            .into_response();
    }
    let dry_run = body.and_then(|b| b.0.dry_run).unwrap_or(false);
    let mut args = vec!["--yes".into(), "backup".into(), "restore".into(), id];
    if dry_run {
        args.push("--dry-run".into());
    }
    exec_json_or_text(&state, args).await.into_response()
}

async fn serve_ui_asset(
    State(state): State<Arc<AppState>>,
    uri: axum::http::Uri,
) -> impl IntoResponse {
    let Some(ref dist_dir) = state.ui_dist_dir else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({"ok": false, "error": "ui_bundle_not_configured"})),
        )
            .into_response();
    };
    let req_path = uri.path().trim_start_matches('/');
    if req_path.starts_with("api/") || req_path.contains("..") {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({"ok": false, "error": "not_found"})),
        )
            .into_response();
    }
    let candidate = if req_path.is_empty() {
        dist_dir.join("index.html")
    } else {
        let p = dist_dir.join(req_path);
        if p.is_file() {
            p
        } else {
            dist_dir.join("index.html")
        }
    };
    let Ok(bytes) = std::fs::read(&candidate) else {
        return (
            StatusCode::NOT_FOUND,
            Json(json!({"ok": false, "error": "ui_asset_missing"})),
        )
            .into_response();
    };
    let mime = match candidate.extension().and_then(|e| e.to_str()).unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "application/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "json" => "application/json",
        _ => "application/octet-stream",
    };
    if mime == "text/html; charset=utf-8" {
        if let Some(ref tok) = state.internal_token {
            if let Ok(html) = String::from_utf8(bytes.clone()) {
                let inject = format!(
                    "<head><script>window.__PLUME_DESKTOP__={{baseUrl:window.location.origin,token:\"{}\"}};</script>",
                    tok
                );
                let patched = html.replacen("<head>", &inject, 1);
                return ([(axum::http::header::CONTENT_TYPE, mime)], patched.into_bytes())
                    .into_response();
            }
        }
    }
    ([(axum::http::header::CONTENT_TYPE, mime)], bytes).into_response()
}

pub fn build_router(state: Arc<AppState>) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .route("/api/v1/health", get(health))
        .route("/api/v1/services", get(list_services))
        .route("/api/v1/services/use", post(use_db_engine))
        .route("/api/v1/services/:name/up", post(service_up))
        .route("/api/v1/services/:name/down", post(service_down))
        .route("/api/v1/services/:name/restart", post(service_restart))
        .route("/api/v1/services/:name/logs", get(service_logs))
        .route("/api/v1/services/:name/credentials", get(service_credentials))
        .route("/api/v1/services/:name/url", get(service_url))
        .route("/api/v1/services/:name/enabled", put(set_service_enabled))
        .route("/api/v1/sites", get(list_sites).post(create_site))
        .route("/api/v1/sites/prune-stale", post(prune_stale_sites))
        .route(
            "/api/v1/sites/:id",
            get(get_site).put(update_site).delete(remove_site),
        )
        .route("/api/v1/sites/:id/publish", post(publish_site))
        .route("/api/v1/sites/:id/ssl", post(toggle_site_ssl))
        .route("/api/v1/sites/:id/config", get(get_site_config))
        .route("/api/v1/sites/:id/config/env", put(put_site_project_env))
        .route("/api/v1/sites/:id/config/plume-yml", put(put_site_plume_yml))
        .route("/api/v1/sites/:id/config/vhost", put(put_site_vhost))
        .route("/api/v1/config/global", get(get_global_config))
        .route("/api/v1/config/global/env", put(put_global_env))
        .route("/api/v1/config/global/manifest", put(put_global_manifest))
        .route("/api/v1/backups", get(list_backups).post(create_backup))
        .route("/api/v1/backups/:id/restore", post(restore_backup))
        .route("/api/v1/php", get(list_php))
        .route("/api/v1/php/default", put(set_php_default))
        .route("/api/v1/php/install", post(install_php))
        .route("/api/v1/php/ext", get(php_ext_resolve))
        .route("/api/v1/php/ext/sync", post(php_ext_sync))
        .route("/api/v1/runtimes", get(list_runtimes))
        .route("/api/v1/dns/status", get(dns_status))
        .route("/api/v1/dns/install", post(dns_install))
        .route("/api/v1/dns/uninstall", post(dns_uninstall))
        .route("/api/v1/certs", get(list_certs))
        .route("/api/v1/certs/trust-ca", post(trust_ca))
        .route("/api/v1/doctor", get(doctor_check))
        .route("/api/v1/queue/status", get(queue_status))
        .route("/api/v1/queue/failed", get(queue_failed))
        .route("/api/v1/schedule/status", get(schedule_status))
        .route("/api/v1/schedule/list", get(schedule_list))
        .route("/api/v1/schedule/run-once", post(schedule_run_once))
        .route("/api/v1/schedule/cron", post(schedule_cron_toggle))
        .route(
            "/api/v1/trust",
            get(trust_status).post(trust_install).delete(trust_remove),
        )
        .route("/api/v1/tokens", get(list_tokens).post(create_token))
        .route("/api/v1/tokens/:ref", axum::routing::delete(revoke_token))
        .fallback(get(serve_ui_asset))
        .layer(cors)
        .with_state(state)
}

#[cfg(test)]
mod tests {
    use super::is_valid_php_version;

    #[test]
    fn php_version_validation_works() {
        assert!(is_valid_php_version("8.1"));
        assert!(is_valid_php_version("8.4"));
        assert!(!is_valid_php_version("8"));
        assert!(!is_valid_php_version("8.3.1"));
        assert!(!is_valid_php_version("8.3;rm"));
        assert!(!is_valid_php_version("all"));
    }
}
