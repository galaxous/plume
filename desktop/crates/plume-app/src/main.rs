#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use plume_api::routes::{build_router, AppState};
use std::io::Read;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    Manager,
};

fn generate_session_token() -> String {
    let mut bytes = [0u8; 24];
    if let Ok(mut f) = std::fs::File::open("/dev/urandom") {
        let _ = f.read_exact(&mut bytes);
    } else {
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        for (i, b) in bytes.iter_mut().enumerate() {
            *b = ((nanos >> ((i % 16) * 8)) as u8) ^ ((std::process::id() as u8).wrapping_add(i as u8));
        }
    }
    let hex: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    format!("plm_desktop_{hex}")
}

fn spawn_embedded_api(session_token: String) -> u16 {
    let port: u16 = std::env::var("PLUME_API_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(4177);

    let home = std::env::var("HOME").unwrap_or_else(|_| ".".into());
    let config_dir = PathBuf::from(&home).join(".config/plume");
    let explicit_state_dir = std::env::var("PLUME_STATE_DIR").ok().map(PathBuf::from);
    let effective_state_dir = explicit_state_dir
        .clone()
        .unwrap_or_else(|| config_dir.join("state"));
    let state_db_path = std::env::var("PLUME_STATE_DB_FILE")
        .map(PathBuf::from)
        .unwrap_or_else(|_| {
            let primary = effective_state_dir.join("plume-state.db");
            if primary.exists() {
                primary
            } else {
                config_dir.join("plume-state.db")
            }
        });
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
        state_dir: explicit_state_dir,
        version: env!("CARGO_PKG_VERSION").to_string(),
        internal_token: Some(session_token),
        ui_dist_dir,
    });

    tauri::async_runtime::spawn(async move {
        let app = build_router(state);
        let addr = SocketAddr::from(([127, 0, 0, 1], port));
        if let Ok(listener) = tokio::net::TcpListener::bind(addr).await {
            let _ = axum::serve(listener, app).await;
        }
    });

    port
}

fn main() {
    let session_token = generate_session_token();
    let api_port: u16 = std::env::var("PLUME_API_PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(4177);
    let inject_script = format!(
        "window.__PLUME_DESKTOP__ = {{ baseUrl: 'http://127.0.0.1:{api_port}', token: '{session_token}' }}; window.dispatchEvent(new Event('plume-desktop-ready'));"
    );
    let setup_token = session_token.clone();

    tauri::Builder::default()
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .on_page_load(move |window, _payload| {
            let _ = window.eval(&inject_script);
        })
        .setup(move |app| {
            let port = spawn_embedded_api(setup_token);

            let open_i = MenuItem::with_id(app, "open", "Open Plume Control Center", true, None::<&str>)?;
            let web_i = MenuItem::with_id(
                app,
                "open_web",
                format!("Open Web UI (http://127.0.0.1:{port})"),
                true,
                None::<&str>,
            )?;
            let api_i = MenuItem::with_id(
                app,
                "api_info",
                format!("Local API: http://127.0.0.1:{port}"),
                false,
                None::<&str>,
            )?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit Plume", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open_i, &web_i, &api_i, &quit_i])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Plume Control Center");
            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _tray = tray_builder
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "open" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                    "open_web" => {
                        let url = format!("http://127.0.0.1:{port}/");
                        #[cfg(target_os = "macos")]
                        let _ = std::process::Command::new("open").arg(&url).spawn();
                        #[cfg(target_os = "linux")]
                        let _ = std::process::Command::new("xdg-open").arg(&url).spawn();
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Plume desktop app")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                if let Some(win) = app_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}
