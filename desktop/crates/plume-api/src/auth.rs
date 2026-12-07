use rusqlite::Connection;
use sha2::{Digest, Sha256};
use std::path::Path;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TokenClaims {
    pub id: String,
    pub name: String,
    pub scopes: Vec<String>,
}

impl TokenClaims {
    pub fn has_scope(&self, required: &str) -> bool {
        self.scopes
            .iter()
            .any(|s| s == "admin" || s == required)
    }
}

pub fn sha256_hex(input: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(input.as_bytes());
    hex::encode(hasher.finalize())
}

pub fn init_api_tokens_table(conn: &Connection) -> Result<(), rusqlite::Error> {
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS api_tokens (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            scopes TEXT NOT NULL,
            created_at TEXT NOT NULL,
            last_used_at TEXT,
            revoked_at TEXT
        );",
    )
}

pub fn verify_bearer_token(db_path: &Path, bearer_token: &str) -> Result<Option<TokenClaims>, String> {
    if !db_path.exists() {
        return Ok(None);
    }
    let conn = Connection::open(db_path).map_err(|e| format!("open state db: {e}"))?;
    let _ = init_api_tokens_table(&conn);

    let hash = sha256_hex(bearer_token);
    let mut stmt = conn
        .prepare(
            "SELECT id, name, scopes FROM api_tokens WHERE token_hash = ?1 AND revoked_at IS NULL LIMIT 1",
        )
        .map_err(|e| format!("prepare token lookup: {e}"))?;

    let mut rows = stmt
        .query([&hash])
        .map_err(|e| format!("query token lookup: {e}"))?;

    if let Some(row) = rows.next().map_err(|e| format!("read token row: {e}"))? {
        let id: String = row.get(0).map_err(|e| e.to_string())?;
        let name: String = row.get(1).map_err(|e| e.to_string())?;
        let scopes_csv: String = row.get(2).map_err(|e| e.to_string())?;
        let scopes = scopes_csv
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();
        return Ok(Some(TokenClaims { id, name, scopes }));
    }
    Ok(None)
}
