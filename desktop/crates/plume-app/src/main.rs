#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use plume_api::routes::{build_router, AppState};
use std::io::Read;
use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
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

fn resolve_bundle_resources() -> (Option<PathBuf>, Option<PathBuf>) {
    let Ok(exe) = std::env::current_exe() else {
        return (None, None);
    };
    let Some(macos_dir) = exe.parent() else {
        return (None, None);
    };
    let resources_plume = macos_dir.join("../Resources/plume");
    let cli = resources_plume.join("bin/plumectl");
    let ui_dist = resources_plume.join("ui-dist");
    let cli_opt = if cli.is_file() { Some(cli) } else { None };
    let ui_opt = if ui_dist.is_dir() { Some(ui_dist) } else { None };
    (cli_opt, ui_opt)
}

#[cfg(unix)]
fn ensure_cli_symlinks(cli_path: &std::path::Path) {
    use std::os::unix::fs::symlink;
    let home = std::env::var("HOME").unwrap_or_default();
    let target_dir = {
        let usr_local = PathBuf::from("/usr/local/bin");
        if usr_local.is_dir()
            && std::fs::OpenOptions::new()
                .write(true)
                .create(true)
                .open(usr_local.join(".plume-write-test"))
                .map(|_| {
                    let _ = std::fs::remove_file(usr_local.join(".plume-write-test"));
                    true
                })
                .unwrap_or(false)
        {
            usr_local
        } else {
            let local_bin = PathBuf::from(&home).join(".local/bin");
            let _ = std::fs::create_dir_all(&local_bin);
            local_bin
        }
    };
    for name in ["plumectl", "plume"] {
        let link = target_dir.join(name);
        let _ = std::fs::remove_file(&link);
        let _ = symlink(cli_path, &link);
    }
}

fn resolve_plumectl_bin() -> PathBuf {
    if let Ok(bin) = std::env::var("PLUME_CLI_BIN") {
        if !bin.trim().is_empty() {
            return PathBuf::from(bin);
        }
    }
    if let (Some(cli), _) = resolve_bundle_resources() {
        return cli;
    }
    PathBuf::from("plumectl")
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
    let (bundle_cli, bundle_ui_dist) = resolve_bundle_resources();
    #[cfg(unix)]
    if let Some(ref cli) = bundle_cli {
        ensure_cli_symlinks(cli);
    }
    let plumectl_bin = std::env::var("PLUME_CLI_BIN")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .or(bundle_cli)
        .unwrap_or_else(|| PathBuf::from("plumectl"));

    let ui_dist_dir = std::env::var("PLUME_UI_DIST_DIR")
        .ok()
        .map(PathBuf::from)
        .filter(|p| p.is_dir())
        .or(bundle_ui_dist);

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

fn run_tray_plumectl(args: Vec<String>) {
    let plumectl_bin = resolve_plumectl_bin();
    let state_dir = std::env::var("PLUME_STATE_DIR").ok();
    tauri::async_runtime::spawn(async move {
        let mut cmd = tokio::process::Command::new(plumectl_bin);
        cmd.args(&args)
            .env("PLUME_NONINTERACTIVE", "1")
            .env("PLUME_INTERACTIVE", "false");
        if let Some(dir) = state_dir {
            cmd.env("PLUME_STATE_DIR", dir);
        }
        let _ = cmd.output().await;
    });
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

            let ver = env!("CARGO_PKG_VERSION");
            let header_i = MenuItem::with_id(
                app,
                "header",
                format!("Plume Control Center · v{ver}"),
                false,
                None::<&str>,
            )?;
            let open_i = MenuItem::with_id(app, "open", "Open Control Center", true, None::<&str>)?;
            let web_i = MenuItem::with_id(
                app,
                "open_web",
                format!("Open Web UI (http://127.0.0.1:{port})"),
                true,
                None::<&str>,
            )?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let core_up_i = MenuItem::with_id(app, "core_up", "Start Core Stack (@core)", true, None::<&str>)?;
            let core_down_i = MenuItem::with_id(app, "core_down", "Stop Core Stack (@core)", true, None::<&str>)?;
            let restart_nginx_i = MenuItem::with_id(app, "restart_nginx", "Restart Web Server (nginx)", true, None::<&str>)?;
            let restart_php_i = MenuItem::with_id(app, "restart_php", "Restart PHP-FPM", true, None::<&str>)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let api_i = MenuItem::with_id(
                app,
                "api_info",
                format!("Local API: http://127.0.0.1:{port}"),
                false,
                None::<&str>,
            )?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit Plume", true, None::<&str>)?;
            let menu = Menu::with_items(
                app,
                &[
                    &header_i,
                    &open_i,
                    &web_i,
                    &sep1,
                    &core_up_i,
                    &core_down_i,
                    &restart_nginx_i,
                    &restart_php_i,
                    &sep2,
                    &api_i,
                    &quit_i,
                ],
            )?;

            let tray_icon_img = tauri::include_image!("./icons/tray-rocket.png");
            let mut tray_builder = TrayIconBuilder::with_id("plume-tray")
                .menu(&menu)
                .show_menu_on_left_click(true)
                .tooltip(format!("Plume Control Center · v{ver}"));
            #[cfg(target_os = "macos")]
            {
                tray_builder = tray_builder.icon_templated(tray_icon_img);
            }
            #[cfg(not(target_os = "macos"))]
            {
                tray_builder = tray_builder.icon(tray_icon_img);
            }
            let tray = tray_builder
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "open" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.unminimize();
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
                    "core_up" => {
                        run_tray_plumectl(vec![
                            "services".into(),
                            "up".into(),
                            "@core".into(),
                            "--mode=native".into(),
                        ]);
                    }
                    "core_down" => {
                        run_tray_plumectl(vec![
                            "services".into(),
                            "down".into(),
                            "@core".into(),
                            "--mode=native".into(),
                        ]);
                    }
                    "restart_nginx" => {
                        run_tray_plumectl(vec![
                            "services".into(),
                            "restart".into(),
                            "nginx".into(),
                            "--mode=native".into(),
                        ]);
                    }
                    "restart_php" => {
                        run_tray_plumectl(vec![
                            "services".into(),
                            "restart".into(),
                            "php".into(),
                            "--mode=native".into(),
                        ]);
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            // Keep the TrayIcon handle alive in managed state; dropping it removes the macOS Menu Bar item.
            app.manage(tray);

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
