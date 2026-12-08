# Plume Local HTTP API Contract (`v1`)

Base URL: `http://127.0.0.1:${PLUME_API_PORT:-4177}` (loopback-only; never bound to `0.0.0.0`).

## Authentication

All endpoints except `GET /api/v1/health` require:

```http
Authorization: Bearer plm_<token>
```

Tokens are created via `plumectl api token create --name=<name> --scopes=<csv>` and stored SHA-256 hashed in `~/.config/plume/plume-state.db` (`api_tokens`).

### Scopes

- `read`: Read service status/logs, sites, PHP versions, DNS status, doctor checks.
- `services:write`: Start (`POST /up`), stop (`POST /down`), restart (`POST /restart`) services.
- `sites:write`: Add (`POST /sites`), update (`PUT /sites/{id}`), remove (`DELETE /sites/{id}`) sites.
- `admin`: Grants all scopes plus PHP default switching (`PUT /php/default`).

## Endpoints

| Method | Path | Scope | Description |
|---|---|---|---|
| `GET` | `/api/v1/health` | *(public)* | Daemon health & version |
| `GET` | `/api/v1/services` | `read` | JSON service status (`plumectl --json services status`) |
| `POST` | `/api/v1/services/{name}/up` | `services:write` | Start service |
| `POST` | `/api/v1/services/{name}/down` | `services:write` | Stop service |
| `POST` | `/api/v1/services/{name}/restart` | `services:write` | Restart service |
| `GET` | `/api/v1/services/{name}/logs?tail=50` | `read` | Tail service logs |
| `GET` | `/api/v1/services/{name}/credentials` | `read` | Service connection credentials (`KEY=VALUE` parsed) |
| `GET` | `/api/v1/services/{name}/url` | `read` | Service local Web UI URL |
| `PUT` | `/api/v1/services/{name}/enabled` | `services:write` | Persist stack `ENABLED` flag in `~/.config/plume/.env` |
| `POST` | `/api/v1/services/use` | `services:write` | Switch active native DB engine (`mariadb` / `mysql` / `postgres`) |
| `GET` | `/api/v1/sites` | `read` | JSON site list |
| `GET` | `/api/v1/sites/{id}` | `read` | Detailed site metadata (`site check`) |
| `POST` | `/api/v1/sites` | `sites:write` | Register/publish site (supports `php`, `upstream`, `horizon`, `publish`, `reload`) |
| `PUT` | `/api/v1/sites/{id}` | `sites:write` | Update site (`path`, `domain`, `server`, `php`, `upstream`, `clear_upstream`, `horizon`, `cert_id`, `clear_cert`, `publish`, `reload`) |
| `POST` | `/api/v1/sites/{id}/publish` | `sites:write` | Rebuild site snippet and reload web server |
| `POST` | `/api/v1/sites/{id}/ssl` | `sites:write` | Issue/bind local SSL cert (`enable: true`) or clear cert (`enable: false`) + reload |
| `GET` | `/api/v1/sites/{id}/config` | `read` | Project `.env`, `plume.yml`, and active Nginx/web vhost config |
| `PUT` | `/api/v1/sites/{id}/config/env` | `sites:write` | Update project `.env` via key-value `updates` or `raw` |
| `PUT` | `/api/v1/sites/{id}/config/plume-yml` | `sites:write` | Update project `plume.yml` |
| `PUT` | `/api/v1/sites/{id}/config/vhost` | `sites:write` | Save custom web vhost config and reload web server |
| `POST` | `/api/v1/sites/prune-stale` | `sites:write` | Remove registered sites whose project directories no longer exist |
| `DELETE` | `/api/v1/sites/{id}` | `sites:write` | Remove site |
| `GET` | `/api/v1/config/global` | `read` | Global `~/.config/plume/.env` (parsed + raw) and `services.yml` |
| `PUT` | `/api/v1/config/global/env` | `admin` | Update global `~/.config/plume/.env` |
| `PUT` | `/api/v1/config/global/manifest` | `admin` | Update `~/.config/plume/services.yml` |
| `GET` | `/api/v1/backups` | `read` | List backup archives under state backups directory |
| `POST` | `/api/v1/backups` | `admin` | Create backup archive (`scope`: `all`, `config`, `db`) |
| `POST` | `/api/v1/backups/{id}/restore` | `admin` | Restore backup archive (supports `dry_run: true`) |
| `GET` | `/api/v1/php` | `read` | Installed & default PHP versions JSON (`plumectl --json php list`) |
| `PUT` | `/api/v1/php/default` | `admin` | Switch default PHP version |
| `POST` | `/api/v1/php/install` | `admin` | Register/install PHP version in native matrix (`{ "version": "8.4" }`) |
| `GET` | `/api/v1/php/ext?version=all` | `read` | Resolve configured PHP extensions per version (`plumectl --json php ext resolve`) |
| `POST` | `/api/v1/php/ext/sync` | `admin` | Sync PHP extensions (`{ "version": "all" }`) |
| `GET` | `/api/v1/dns/status` | `read` | Wildcard DNS status |
| `GET` | `/api/v1/doctor` | `read` | Doctor diagnostics |
| `GET` | `/api/v1/queue/status?path=...` | `read` | Queue / Horizon / Supervisor status |
| `GET` | `/api/v1/queue/failed?path=...` | `read` | Failed queue jobs (`php artisan queue:failed`) |
| `GET` | `/api/v1/schedule/status?path=...` | `read` | Scheduler & user crontab status |
| `GET` | `/api/v1/schedule/list?path=...` | `read` | Scheduled tasks (`php artisan schedule:list`) |
| `POST` | `/api/v1/schedule/run-once` | `services:write` | Run `php artisan schedule:run` once |
| `POST` | `/api/v1/schedule/cron` | `services:write` | Install or remove (`remove: true`) user crontab line |
| `GET` | `/api/v1/trust` | `read` | Privilege trust status (`/etc/sudoers.d/plume`) |
| `POST` | `/api/v1/trust` | `admin` | Install scoped `/etc/sudoers.d/plume` via native OS admin prompt (`--gui`) |
| `DELETE` | `/api/v1/trust` | `admin` | Remove `/etc/sudoers.d/plume` via native OS admin prompt (`--gui`) |

## Error Responses

- `401 Unauthorized`: Missing, invalid, or revoked Bearer token.
- `403 Forbidden`: Valid token lacks required scope.
- `400 Bad Request`: Invalid path parameter or payload.
- `500 Internal Server Error`: Underlying `plumectl` command failed.
