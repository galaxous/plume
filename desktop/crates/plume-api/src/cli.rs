use serde::Serialize;
use std::path::PathBuf;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
pub struct CliResult {
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
}

pub fn is_safe_ident(val: &str) -> bool {
    !val.is_empty()
        && val.len() <= 128
        && val
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-' | '@' | ':'))
}

pub async fn run_plumectl(
    plumectl_bin: &PathBuf,
    state_dir: Option<&PathBuf>,
    args: &[String],
) -> Result<CliResult, String> {
    let mut cmd = Command::new(plumectl_bin);
    cmd.args(args)
        .env("PLUME_NONINTERACTIVE", "1")
        .env("PLUME_INTERACTIVE", "false");
    if let Some(dir) = state_dir {
        cmd.env("PLUME_STATE_DIR", dir);
    }
    let out = cmd
        .output()
        .await
        .map_err(|e| format!("failed to spawn {:?}: {e}", plumectl_bin))?;
    Ok(CliResult {
        exit_code: out.status.code().unwrap_or(1),
        stdout: String::from_utf8_lossy(&out.stdout).to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).to_string(),
    })
}
