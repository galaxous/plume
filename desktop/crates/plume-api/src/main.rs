use plume_api::routes::{build_router, AppState};
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;

#[tokio::main]
async fn main() {
    let port: u16 = std::env::var("PLUME_API_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(4177);

    let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
    let state_dir = std::env::var("PLUME_STATE_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(&home).join(".config/plume"));
    let state_db_path = std::env::var("PLUME_STATE_DB_FILE")
        .map(PathBuf::from)
        .unwrap_or_else(|_| state_dir.join("plume-state.db"));
    let plumectl_bin = std::env::var("PLUME_CLI_BIN")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from("plumectl"));

    let ui_dist_dir = std::env::var("PLUME_UI_DIST_DIR")
        .ok()
        .map(PathBuf::from)
        .filter(|p| p.is_dir());

    let state = Arc::new(AppState {
        plumectl_bin,
        state_db_path,
        state_dir: Some(state_dir),
        version: env!("CARGO_PKG_VERSION").to_string(),
        internal_token: None,
        ui_dist_dir,
    });

    let app = build_router(state);
    // Strictly loopback-only (127.0.0.1) for local security
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    println!("plume-apid listening on http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("failed to bind loopback port");
    axum::serve(listener, app).await.expect("server error");
}
