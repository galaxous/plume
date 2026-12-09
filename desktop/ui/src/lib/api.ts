export interface CredentialEntry {
  key: string;
  value: string;
}

export interface ServiceCredentialsData {
  service: string;
  entries: CredentialEntry[];
  raw: string;
}

export interface ServiceItem {
  name: string;
  version: string;
  enabled: boolean;
  running: boolean;
  health: "healthy" | "stopped" | "disabled" | "registry" | "unknown" | string;
  port: string;
}

export interface ServicesResponse {
  ok: boolean;
  data?: {
    mode: string;
    services: ServiceItem[];
  };
  error?: string;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  api: string;
  version: string;
}

export interface SiteItem {
  id: string;
  server: string;
  php?: string;
  php_version?: string;
  port?: string;
  https_port?: string;
  https?: boolean;
  cert?: string;
  cert_id?: string;
  horizon?: boolean;
  reverb?: boolean;
  reverb_port?: string;
  path_exists?: boolean;
  status?: string;
  domains?: string;
  first_domain?: string;
  path: string;
  runtimeType?: "proxy" | "static" | "php";
  upstream?: string;
}

export interface SiteConfigData {
  id: string;
  project_path: string;
  path_exists: boolean;
  project_env_path: string;
  project_env_exists: boolean;
  project_env_entries: CredentialEntry[];
  project_env_raw: string;
  plume_yml_path: string;
  plume_yml_exists: boolean;
  plume_yml_raw: string;
  vhost_path: string;
  vhost_exists: boolean;
  vhost_raw: string;
  reverb_ini_path?: string;
  reverb_ini_exists?: boolean;
  reverb_ini_raw?: string;
}

export interface GlobalConfigData {
  env_path: string;
  env_raw: string;
  entries: CredentialEntry[];
  manifest_path: string;
  manifest_raw: string;
}

export interface BackupItem {
  id: string;
  filename: string;
  path: string;
  size_bytes: number;
}

export function sitePrimaryDomain(site: SiteItem): string {
  if (site.first_domain && site.first_domain.trim()) return site.first_domain.trim();
  if (site.domains && site.domains.trim()) return site.domains.split(",")[0].trim();
  return site.id;
}

export function siteHasHttps(site: SiteItem): boolean {
  return Boolean(site.https || (site.cert_id && site.cert_id.trim()) || (site.cert && site.cert.trim()));
}

export function sitePhpVersion(site: SiteItem): string {
  return site.php_version || site.php || "default";
}

export interface ApiTokenItem {
  id: string;
  name: string;
  scopes: string;
  created_at: string;
  active: boolean;
}

export interface DnsStatusData {
  os: string;
  tld: string;
  dnsmasq_installed: boolean;
  configured: boolean;
  dnsmasq_conf: string;
  resolver_file: string;
}

export interface RuntimeItem {
  id: string;
  name: string;
  installed: boolean;
  version: string | null;
  path: string | null;
  install_hint: string;
}

export interface TrustStatusData {
  os: string;
  user: string;
  sudoers_file: string;
  installed: boolean;
  passwordless_ready: boolean;
  hint: string;
}

export interface PhpVersionsData {
  default: string;
  installed: string[];
}

export interface PhpExtRow {
  php: string;
  resolved: string;
}

const DEFAULT_BASE_URL = "http://127.0.0.1:4177";

declare global {
  interface Window {
    __PLUME_DESKTOP__?: {
      baseUrl: string;
      token: string;
    };
  }
}

export function isDesktopIntegrated(): boolean {
  return Boolean(typeof window !== "undefined" && window.__PLUME_DESKTOP__?.token);
}

export function getApiConfig() {
  const desktop = typeof window !== "undefined" ? window.__PLUME_DESKTOP__ : undefined;
  return {
    baseUrl: desktop?.baseUrl || localStorage.getItem("plume_api_url") || DEFAULT_BASE_URL,
    token: desktop?.token || localStorage.getItem("plume_api_token") || "",
  };
}

export function setApiConfig(baseUrl: string, token: string) {
  localStorage.setItem("plume_api_url", baseUrl.replace(/\/+$/, ""));
  localStorage.setItem("plume_api_token", token.trim());
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const { baseUrl, token } = getApiConfig();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const json = await res.json().catch(() => ({ ok: false, error: res.statusText }));
  if (!res.ok) {
    throw new Error(json?.error || `HTTP ${res.status}`);
  }
  return json as T;
}

export const plumeApi = {
  health: () => apiFetch<HealthResponse>("/api/v1/health"),
  listServices: (mode?: string) =>
    apiFetch<ServicesResponse>(`/api/v1/services${mode ? `?mode=${encodeURIComponent(mode)}` : ""}`),
  serviceAction: (name: string, action: "up" | "down" | "restart", mode?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/services/${encodeURIComponent(name)}/${action}${mode ? `?mode=${encodeURIComponent(mode)}` : ""}`,
      { method: "POST" }
    ),
  serviceLogs: (name: string, tail = 80) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/services/${encodeURIComponent(name)}/logs?tail=${tail}`
    ),
  serviceCredentials: (name: string) =>
    apiFetch<{ ok: boolean; data?: ServiceCredentialsData }>(
      `/api/v1/services/${encodeURIComponent(name)}/credentials`
    ),
  serviceUrl: (name: string) =>
    apiFetch<{ ok: boolean; data?: { service: string; url: string } }>(
      `/api/v1/services/${encodeURIComponent(name)}/url`
    ),
  setServiceEnabled: (name: string, enabled: boolean) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/services/${encodeURIComponent(name)}/enabled`,
      { method: "PUT", body: JSON.stringify({ enabled }) }
    ),
  useDbEngine: (engine: "mariadb" | "mysql" | "postgres") =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/services/use", {
      method: "POST",
      body: JSON.stringify({ engine }),
    }),
  listSites: () => apiFetch<{ ok: boolean; data?: { sites?: SiteItem[] } }>("/api/v1/sites"),
  getSite: (id: string) => apiFetch<{ ok: boolean; data?: SiteItem & { domains?: string[] | string } }>(`/api/v1/sites/${encodeURIComponent(id)}`),
  createSite: (payload: {
    path?: string;
    domain: string;
    server?: string;
    php?: string;
    upstream?: string;
    horizon?: boolean;
  reverb?: boolean;
  reverb_port?: string;
    publish?: boolean;
    reload?: boolean;
  }) => apiFetch<{ ok: boolean; stdout?: string }>("/api/v1/sites", { method: "POST", body: JSON.stringify(payload) }),
  updateSite: (
    id: string,
    payload: {
      path?: string;
      domain?: string;
      server?: string;
      php?: string;
      upstream?: string;
      clear_upstream?: boolean;
      horizon?: boolean;
  reverb?: boolean;
  reverb_port?: string;
      cert_id?: string;
      clear_cert?: boolean;
      publish?: boolean;
      reload?: boolean;
    }
  ) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(`/api/v1/sites/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  publishSite: (id: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(`/api/v1/sites/${encodeURIComponent(id)}/publish`, {
      method: "POST",
    }),
  toggleSiteSsl: (id: string, domain: string, enable: boolean) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(`/api/v1/sites/${encodeURIComponent(id)}/ssl`, {
      method: "POST",
      body: JSON.stringify({ domain, enable }),
    }),
  removeSite: (id: string) =>
    apiFetch<{ ok: boolean }>(`/api/v1/sites/${encodeURIComponent(id)}`, { method: "DELETE" }),
  pruneStaleSites: () =>
    apiFetch<{ ok: boolean; data?: { removed: string[] } }>("/api/v1/sites/prune-stale", {
      method: "POST",
    }),
  getSiteConfig: (id: string) =>
    apiFetch<{ ok: boolean; data?: SiteConfigData }>(`/api/v1/sites/${encodeURIComponent(id)}/config`),
  putSiteProjectEnv: (id: string, payload: { raw?: string; updates?: Record<string, string> }) =>
    apiFetch<{ ok: boolean }>(`/api/v1/sites/${encodeURIComponent(id)}/config/env`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  putSitePlumeYml: (id: string, content: string) =>
    apiFetch<{ ok: boolean }>(`/api/v1/sites/${encodeURIComponent(id)}/config/plume-yml`, {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),
  putSiteVhost: (id: string, content: string, reload = true) =>
    apiFetch<{ ok: boolean }>(`/api/v1/sites/${encodeURIComponent(id)}/config/vhost`, {
      method: "PUT",
      body: JSON.stringify({ content, reload }),
    }),
  getGlobalConfig: () => apiFetch<{ ok: boolean; data?: GlobalConfigData }>("/api/v1/config/global"),
  putGlobalEnv: (payload: { raw?: string; updates?: Record<string, string> }) =>
    apiFetch<{ ok: boolean }>("/api/v1/config/global/env", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  putGlobalManifest: (content: string) =>
    apiFetch<{ ok: boolean }>("/api/v1/config/global/manifest", {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),
  listBackups: () =>
    apiFetch<{ ok: boolean; data?: { backups_dir: string; backups: BackupItem[] } }>("/api/v1/backups"),
  createBackup: (scope: "all" | "config" | "db", name?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/backups", {
      method: "POST",
      body: JSON.stringify({ scope, name }),
    }),
  restoreBackup: (id: string, dryRun = false) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/backups/${encodeURIComponent(id)}/restore`,
      { method: "POST", body: JSON.stringify({ dry_run: dryRun }) }
    ),
  dnsStatus: () => apiFetch<{ ok: boolean; data?: DnsStatusData }>("/api/v1/dns/status"),
  dnsInstall: (tld: string) =>
    apiFetch<{ ok: boolean }>("/api/v1/dns/install", { method: "POST", body: JSON.stringify({ tld }) }),
  dnsUninstall: (tld: string) =>
    apiFetch<{ ok: boolean }>("/api/v1/dns/uninstall", { method: "POST", body: JSON.stringify({ tld }) }),
  listCerts: () => apiFetch<{ ok: boolean; stdout?: string }>("/api/v1/certs"),
  trustCa: () => apiFetch<{ ok: boolean; stdout?: string }>("/api/v1/certs/trust-ca", { method: "POST" }),
  listRuntimes: () => apiFetch<{ ok: boolean; data?: { runtimes?: RuntimeItem[] } }>("/api/v1/runtimes"),
  listPhp: () => apiFetch<{ ok: boolean; data?: PhpVersionsData; stdout?: string }>("/api/v1/php"),
  setPhpDefault: (version: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/php/default", {
      method: "PUT",
      body: JSON.stringify({ version }),
    }),
  installPhp: (version: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/php/install", {
      method: "POST",
      body: JSON.stringify({ version }),
    }),
  phpExtResolve: (version = "all") =>
    apiFetch<{ ok: boolean; data?: { rows?: PhpExtRow[] }; stdout?: string; stderr?: string }>(
      `/api/v1/php/ext?version=${encodeURIComponent(version)}`
    ),
  phpExtSync: (version = "all") =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/php/ext/sync", {
      method: "POST",
      body: JSON.stringify({ version }),
    }),
  doctorCheck: () => apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/doctor"),
  queueStatus: (path?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/queue/status${path ? `?path=${encodeURIComponent(path)}` : ""}`
    ),
  queueFailed: (path?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/queue/failed${path ? `?path=${encodeURIComponent(path)}` : ""}`
    ),
  scheduleStatus: (path?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/schedule/status${path ? `?path=${encodeURIComponent(path)}` : ""}`
    ),
  scheduleList: (path?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>(
      `/api/v1/schedule/list${path ? `?path=${encodeURIComponent(path)}` : ""}`
    ),
  scheduleRunOnce: (path?: string) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/schedule/run-once", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),
  scheduleCronToggle: (path: string | undefined, remove: boolean) =>
    apiFetch<{ ok: boolean; stdout?: string; stderr?: string }>("/api/v1/schedule/cron", {
      method: "POST",
      body: JSON.stringify({ path, remove }),
    }),
  trustStatus: () => apiFetch<{ ok: boolean; data?: TrustStatusData }>("/api/v1/trust"),
  trustInstall: () =>
    apiFetch<{ ok: boolean; sudoers_file?: string; installed?: boolean }>("/api/v1/trust", {
      method: "POST",
      body: JSON.stringify({}),
    }),
  trustRemove: () =>
    apiFetch<{ ok: boolean; removed?: boolean }>("/api/v1/trust", { method: "DELETE" }),
  listTokens: () => apiFetch<{ ok: boolean; data?: { tokens?: ApiTokenItem[] } }>("/api/v1/tokens"),
  createToken: (name: string, scopes: string) =>
    apiFetch<{ ok: boolean; data?: { id: string; name: string; scopes: string; token: string } }>("/api/v1/tokens", {
      method: "POST",
      body: JSON.stringify({ name, scopes }),
    }),
  revokeToken: (ref: string) =>
    apiFetch<{ ok: boolean }>(`/api/v1/tokens/${encodeURIComponent(ref)}`, { method: "DELETE" }),
};

export const SERVICE_GROUPS: { id: string; label: string; tag: string; members: string[] }[] = [
  { id: "core", label: "Core Web & Runtime", tag: "@core", members: ["nginx", "apache2", "caddy", "web", "php", "composer"] },
  { id: "db", label: "Databases", tag: "@db", members: ["mariadb", "mysql", "postgres", "mongodb", "phpmyadmin", "pgadmin", "mongo_webui"] },
  { id: "cache", label: "Cache & Brokers", tag: "@cache", members: ["redis", "memcached", "rabbitmq", "redis_webui"] },
  { id: "queue", label: "Workers & Process", tag: "@queue", members: ["supervisor", "horizon", "php_worker"] },
  { id: "ecosystem", label: "Ecosystem & Dev", tag: "@ecosystem", members: ["mailpit", "meilisearch", "minio", "reverb"] },
];
