pub mod auth;
pub mod cli;
pub mod routes;

#[cfg(test)]
mod tests {
    use super::auth::{init_api_tokens_table, sha256_hex};
    use super::routes::{build_router, AppState};
    use axum::{
        body::Body,
        http::{Request, StatusCode},
    };
    use rusqlite::Connection;
    use std::path::PathBuf;
    use std::sync::Arc;
    use tempfile::TempDir;
    use tower::ServiceExt;

    fn setup_state(tmp: &TempDir) -> (Arc<AppState>, PathBuf) {
        let db_path = tmp.path().join("plume-state.db");
        let conn = Connection::open(&db_path).unwrap();
        init_api_tokens_table(&conn).unwrap();

        // Seed 3 tokens: read-only, services:write, revoked
        let read_hash = sha256_hex("plm_read_token");
        let write_hash = sha256_hex("plm_write_token");
        let revoked_hash = sha256_hex("plm_revoked_token");

        conn.execute(
            "INSERT INTO api_tokens (id, name, token_hash, scopes, created_at) VALUES (?1, ?2, ?3, ?4, '2026-12-02T00:00:00Z')",
            ["t1", "reader", &read_hash, "read"],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO api_tokens (id, name, token_hash, scopes, created_at) VALUES (?1, ?2, ?3, ?4, '2026-12-02T00:00:00Z')",
            ["t2", "writer", &write_hash, "read,services:write"],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO api_tokens (id, name, token_hash, scopes, created_at, revoked_at) VALUES (?1, ?2, ?3, ?4, '2026-12-02T00:00:00Z', '2026-12-02T00:01:00Z')",
            ["t3", "old", &revoked_hash, "admin"],
        )
        .unwrap();

        // Mock plumectl executable that echoes JSON
        let mock_cli = tmp.path().join("mock-plumectl");
        std::fs::write(
            &mock_cli,
            "#!/usr/bin/env bash\necho '{\"ok\":true,\"args\":\"'$*'\" }'\n",
        )
        .unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&mock_cli, std::fs::Permissions::from_mode(0o755)).unwrap();
        }

        let state = Arc::new(AppState {
            plumectl_bin: mock_cli,
            state_db_path: db_path.clone(),
            state_dir: Some(tmp.path().to_path_buf()),
            version: "0.4.2-test".into(),
            internal_token: None,
            ui_dist_dir: None,
        });
        (state, db_path)
    }

    #[tokio::test]
    async fn health_is_public_and_returns_200() {
        let tmp = TempDir::new().unwrap();
        let (state, _) = setup_state(&tmp);
        let app = build_router(state);

        let res = app
            .oneshot(Request::builder().uri("/api/v1/health").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
    }

    #[tokio::test]
    async fn services_requires_bearer_token_and_enforces_scopes() {
        let tmp = TempDir::new().unwrap();
        let (state, _) = setup_state(&tmp);
        let app = build_router(state);

        // 1. Missing token -> 401
        let res = app
            .clone()
            .oneshot(Request::builder().uri("/api/v1/services").body(Body::empty()).unwrap())
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);

        // 2. Revoked token -> 401
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/services")
                    .header("Authorization", "Bearer plm_revoked_token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);

        // 3. Read token on GET /services -> 200
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/api/v1/services")
                    .header("Authorization", "Bearer plm_read_token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);

        // 4. Read token on POST /services/redis/up -> 403 Forbidden
        let res = app
            .clone()
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/services/redis/up")
                    .header("Authorization", "Bearer plm_read_token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::FORBIDDEN);

        // 5. Write token on POST /services/redis/up -> 200 OK
        let res = app
            .oneshot(
                Request::builder()
                    .method("POST")
                    .uri("/api/v1/services/redis/up")
                    .header("Authorization", "Bearer plm_write_token")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::OK);
    }
}
