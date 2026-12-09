import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCode2,
  FileSliders,
  Globe,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import {
  plumeApi,
  siteHasHttps,
  sitePhpVersion,
  sitePrimaryDomain,
  type SiteConfigData,
  type SiteItem,
} from "../lib/api";

interface SitesViewProps {
  sites: SiteItem[];
  apiConnected: boolean;
  onRefresh: () => void;
}

const PHP_VERSIONS = ["default", "8.1", "8.2", "8.3", "8.4"] as const;
const RUNTIME_PRESETS = [
  { id: "php", label: "PHP / Laravel", hint: "/path/to/laravel" },
  { id: "proxy", label: "Reverse Proxy (Node, Rust, Go, Java, .NET, Python)", hint: "http://127.0.0.1:3000" },
  { id: "static", label: "Static / SPA (Vite, React, HTML)", hint: "/path/to/dist" },
] as const;

const PROJECT_FORM_KEYS: { key: string; label: string; placeholder: string }[] = [
  { key: "APP_NAME", label: "App Name", placeholder: "Tunnelion" },
  { key: "APP_ENV", label: "Environment", placeholder: "local" },
  { key: "APP_DEBUG", label: "Debug (true/false)", placeholder: "true" },
  { key: "APP_URL", label: "App URL", placeholder: "http://tunnelion.test" },
  { key: "DB_CONNECTION", label: "DB Connection", placeholder: "mysql / pgsql / mariadb" },
  { key: "DB_HOST", label: "DB Host", placeholder: "127.0.0.1" },
  { key: "DB_PORT", label: "DB Port", placeholder: "3306" },
  { key: "DB_DATABASE", label: "DB Name", placeholder: "app_db" },
  { key: "DB_USERNAME", label: "DB User", placeholder: "root" },
  { key: "QUEUE_CONNECTION", label: "Queue Driver", placeholder: "redis / database / sync" },
  { key: "CACHE_STORE", label: "Cache Store", placeholder: "redis / file" },
  { key: "REDIS_HOST", label: "Redis Host", placeholder: "127.0.0.1" },
];

export function SitesView({ sites, apiConnected, onRefresh }: SitesViewProps) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "valid" | "https">("all");
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pruning, setPruning] = useState(false);

  // Add modal state
  const [showAdd, setShowAdd] = useState(false);
  const [addPreset, setAddPreset] = useState<"php" | "proxy" | "static">("php");
  const [addDomain, setAddDomain] = useState("");
  const [addPath, setAddPath] = useState("");
  const [addUpstream, setAddUpstream] = useState("http://127.0.0.1:3000");
  const [addServer, setAddServer] = useState<"nginx" | "caddy" | "apache2">("nginx");
  const [addPhp, setAddPhp] = useState("8.3");
  const [addHorizon, setAddHorizon] = useState(false);
  const [addReverb, setAddReverb] = useState(false);
  const [addReverbPort, setAddReverbPort] = useState("8080");
  const [addSubmitting, setAddSubmitting] = useState(false);

  // Inspector Drawer state (3-Tab Full Project Center)
  const [selected, setSelected] = useState<SiteItem | null>(null);
  const [drawerTab, setDrawerTab] = useState<"general" | "env" | "vhost" | "reverb">("general");
  const [editDomain, setEditDomain] = useState("");
  const [editPath, setEditPath] = useState("");
  const [editServer, setEditServer] = useState<"nginx" | "caddy" | "apache2">("nginx");
  const [editPhp, setEditPhp] = useState("default");
  const [editHorizon, setEditHorizon] = useState(false);
  const [editReverb, setEditReverb] = useState(false);
  const [editReverbPort, setEditReverbPort] = useState("8080");
  const [editRuntimeType, setEditRuntimeType] = useState<"php" | "proxy" | "static">("php");
  const [editUpstream, setEditUpstream] = useState("http://127.0.0.1:3000");
  const [drawerBusy, setDrawerBusy] = useState<string | null>(null);

  // Dynamic Project Config state (.env, plume.yml, nginx vhost)
  const [siteCfg, setSiteCfg] = useState<SiteConfigData | null>(null);
  const [cfgError, setCfgError] = useState<string | null>(null);
  const [cfgLoading, setCfgLoading] = useState(false);
  const [envMode, setEnvMode] = useState<"form" | "raw" | "plume_yml">("form");
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [envRawDraft, setEnvRawDraft] = useState("");
  const [plumeYmlDraft, setPlumeYmlDraft] = useState("");
  const [vhostDraft, setVhostDraft] = useState("");

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4200);
  };

  const loadProjectConfig = async (siteId: string) => {
    if (!apiConnected) return;
    setCfgLoading(true);
    setCfgError(null);
    try {
      const res = await plumeApi.getSiteConfig(siteId);
      if (res.data) {
        setSiteCfg(res.data);
        setEnvRawDraft(res.data.project_env_raw || "");
        setPlumeYmlDraft(
          res.data.plume_yml_raw ||
          `mode: native\nphp_version: "${editPhp === "default" ? "8.3" : editPhp}"\ntype: laravel\n`
        );
        setVhostDraft(res.data.vhost_raw || "");
        const map: Record<string, string> = {};
        for (const e of res.data.project_env_entries || []) {
          map[e.key] = e.value;
        }
        setFormValues(map);
      }
    } catch (err) {
      setSiteCfg(null);
      setCfgError(err instanceof Error ? err.message : String(err));
    } finally {
      setCfgLoading(false);
    }
  };

  const openInspector = (site: SiteItem, initialTab: "general" | "env" | "vhost" = "general") => {
    setSelected(site);
    setDrawerTab(initialTab);
    setEditDomain(sitePrimaryDomain(site));
    setEditPath(site.path || "");
    setEditServer((site.server as "nginx" | "caddy" | "apache2") || "nginx");
    setEditPhp(sitePhpVersion(site));
    setEditHorizon(Boolean(site.horizon));
    setEditReverb(Boolean(site.reverb));
    setEditReverbPort(site.reverb_port || "8080");
    setEditRuntimeType(site.runtimeType || (site.upstream ? "proxy" : "php"));
    setEditUpstream(site.upstream || "http://127.0.0.1:3000");
    setSiteCfg(null);
    loadProjectConfig(site.id);
  };

  const handlePruneStale = async () => {
    if (!apiConnected) return;
    setPruning(true);
    try {
      const res = await plumeApi.pruneStaleSites();
      const count = res.data?.removed?.length || 0;
      notify("ok", `${count} eski / silinmiş klasörlü site kaydı temizlendi.`);
      onRefresh();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setPruning(false);
    }
  };

  const handleCreate = async () => {
    const isProxy = addPreset === "proxy";
    if (!addDomain.trim() || (!isProxy && !addPath.trim()) || (isProxy && !addUpstream.trim())) {
      notify("err", isProxy ? "Domain ve Upstream URL zorunludur." : "Domain ve dizin yolu zorunludur.");
      return;
    }
    if (!apiConnected) {
      notify("err", "Local API bağlı değil.");
      return;
    }
    setAddSubmitting(true);
    try {
      await plumeApi.createSite({
        domain: addDomain.trim(),
        path: addPath.trim() || undefined,
        server: addServer,
        php: addPreset === "php" ? addPhp : undefined,
        upstream: isProxy ? addUpstream.trim() : undefined,
        horizon: addPreset === "php" ? addHorizon : false,
        reverb: addPreset === "php" ? addReverb : false,
        reverb_port: addPreset === "php" && addReverb ? addReverbPort.trim() || "8080" : undefined,
        publish: true,
        reload: true,
      });
      setShowAdd(false);
      setAddDomain("");
      setAddPath("");
      setAddHorizon(false);
      notify("ok", `${addDomain.trim()} eklendi ve yayınlandı.`);
      onRefresh();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleSaveInspector = async () => {
    if (!selected || !apiConnected) return;
    setDrawerBusy("save");
    try {
      await plumeApi.updateSite(selected.id, {
        domain: editDomain.trim(),
        path: editPath.trim(),
        server: editServer,
        php: editRuntimeType === "php" ? editPhp : undefined,
        upstream: editRuntimeType === "proxy" ? editUpstream.trim() : undefined,
        clear_upstream: editRuntimeType !== "proxy",
        horizon: editRuntimeType === "php" ? editHorizon : false,
        reverb: editRuntimeType === "php" ? editReverb : false,
        reverb_port: editRuntimeType === "php" && editReverb ? editReverbPort.trim() || "8080" : undefined,
        publish: true,
        reload: true,
      });
      notify("ok", `${editDomain.trim()} güncellendi, yayınlandı ve reload edildi.`);
      onRefresh();
      await loadProjectConfig(selected.id);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(null);
    }
  };

  const handleSaveProjectEnv = async () => {
    if (!selected || !apiConnected) return;
    setDrawerBusy("env");
    try {
      if (envMode === "form") {
        await plumeApi.putSiteProjectEnv(selected.id, { updates: formValues });
        notify("ok", "Proje .env ayarları güncellendi.");
      } else if (envMode === "raw") {
        await plumeApi.putSiteProjectEnv(selected.id, { raw: envRawDraft });
        notify("ok", "Proje .env dosyası kaydedildi.");
      } else {
        await plumeApi.putSitePlumeYml(selected.id, plumeYmlDraft);
        notify("ok", "Proje plume.yml dosyası kaydedildi.");
      }
      await loadProjectConfig(selected.id);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(null);
    }
  };

  const handleSaveVhost = async () => {
    if (!selected || !apiConnected) return;
    setDrawerBusy("vhost");
    try {
      await plumeApi.putSiteVhost(selected.id, vhostDraft, true);
      notify("ok", "Nginx vhost kaydedildi ve web sunucusu reload edildi.");
      await loadProjectConfig(selected.id);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(null);
    }
  };

  const handlePublishOnly = async () => {
    if (!selected || !apiConnected) return;
    setDrawerBusy("publish");
    try {
      await plumeApi.publishSite(selected.id);
      notify("ok", `${sitePrimaryDomain(selected)} yeniden yayınlandı ve reload edildi.`);
      onRefresh();
      await loadProjectConfig(selected.id);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(null);
    }
  };

  const handleToggleSsl = async () => {
    if (!selected || !apiConnected) return;
    const enable = !siteHasHttps(selected);
    const domain = editDomain.trim() || sitePrimaryDomain(selected);
    setDrawerBusy("ssl");
    try {
      await plumeApi.toggleSiteSsl(selected.id, domain, enable);
      notify("ok", enable ? `${domain} için HTTPS etkinleştirildi.` : `${domain} HTTPS kapatıldı.`);
      onRefresh();
      setSelected({ ...selected, https: enable, cert_id: enable ? "active" : "" });
      await loadProjectConfig(selected.id);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(null);
    }
  };

  const handleRemove = async (id: string) => {
    if (!apiConnected) return;
    setDrawerBusy("remove");
    try {
      await plumeApi.removeSite(id);
      notify("ok", `Site (${id}) kaldırıldı.`);
      if (selected?.id === id) setSelected(null);
      onRefresh();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(null);
    }
  };

  const isStaleSite = (s: SiteItem) => s.path_exists === false || s.path === "/tmp";
  const staleCount = sites.filter(isStaleSite).length;

  // Sort real existing projects (like tunnelion.test) to the top!
  const sortedSites = [...sites].sort((a, b) => {
    const aValid = !isStaleSite(a) ? 0 : 1;
    const bValid = !isStaleSite(b) ? 0 : 1;
    if (aValid !== bValid) return aValid - bValid;
    return sitePrimaryDomain(a).localeCompare(sitePrimaryDomain(b));
  });

  const q = query.trim().toLowerCase();
  const filteredSites = sortedSites.filter((s) => {
    const dom = sitePrimaryDomain(s).toLowerCase();
    const p = (s.path || "").toLowerCase();
    const matchesQuery = !q || dom.includes(q) || p.includes(q) || s.id.toLowerCase().includes(q);
    if (!matchesQuery) return false;
    if (filter === "valid") return !isStaleSite(s);
    if (filter === "https") return siteHasHttps(s);
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Sites & Projects</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Native projelerinizi, kendi <code>.env</code> / <code>plume.yml</code> ayarlarını, Nginx vhost bloklarını, PHP ve HTTPS durumunu tek yerden yönetin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {staleCount > 0 && (
            <button
              onClick={handlePruneStale}
              disabled={pruning || !apiConnected}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 text-xs font-medium text-amber-700 transition hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
              title="Klasörü silinmiş eski test/smoke site kayıtlarını temizle"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {pruning ? "Temizleniyor..." : `Eski Kayıtları Temizle (${staleCount})`}
            </button>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Proje veya domain ara..."
              className="h-8 w-48 rounded-lg border border-zinc-200/80 bg-white/70 pl-8 pr-3 text-xs backdrop-blur-md focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900/70"
            />
          </div>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-medium text-white transition hover:bg-emerald-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Yeni Proje / Site
          </button>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5">
        {(
          [
            { id: "all", label: `Tümü (${sites.length})` },
            { id: "valid", label: `Aktif Klasörlü (${sites.length - staleCount})` },
            { id: "https", label: `HTTPS (${sites.filter(siteHasHttps).length})` },
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            onClick={() => setFilter(pill.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${filter === pill.id
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "bg-zinc-200/60 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
              }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      {toast && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${toast.kind === "ok"
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
        >
          {toast.text}
        </div>
      )}

      {/* Site Cards Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {filteredSites.map((site) => {
          const primaryDomain = sitePrimaryDomain(site);
          const hasHttps = siteHasHttps(site);
          const phpVer = sitePhpVersion(site);
          const stale = isStaleSite(site);
          const url = `${hasHttps ? "https" : "http"}://${primaryDomain}`;
          const isSelected = selected?.id === site.id;

          return (
            <div
              key={site.id}
              onClick={() => openInspector(site, "general")}
              className={`group flex cursor-pointer flex-col justify-between rounded-xl border p-4 backdrop-blur-xl transition ${isSelected
                ? "border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/30"
                : stale
                  ? "border-amber-500/30 bg-white/50 opacity-75 dark:bg-zinc-900/40"
                  : "border-zinc-200/80 bg-white/75 hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:border-zinc-700"
                }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Globe className={`h-4 w-4 shrink-0 ${stale ? "text-amber-500" : "text-sky-500"}`} />
                    <span className="truncate text-sm font-semibold">{primaryDomain}</span>
                  </div>
                  {hasHttps ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Lock className="h-2.5 w-2.5" /> HTTPS
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-zinc-200/70 px-2 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      HTTP
                    </span>
                  )}
                </div>

                <div className="mt-2 truncate font-mono text-[11px] text-zinc-500" title={site.path}>
                  {site.path}
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                    {site.server}
                  </span>
                  {site.upstream ? (
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] text-sky-600 dark:text-sky-400">
                      → {site.upstream}
                    </span>
                  ) : phpVer ? (
                    <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-600 dark:text-indigo-300">
                      PHP {phpVer}
                    </span>
                  ) : null}
                  {site.horizon && (
                    <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-300">
                      Horizon
                    </span>
                  )}
                  {site.reverb && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-600 dark:text-amber-300">
                      Reverb :{site.reverb_port || "8080"}
                    </span>
                  )}
                  {stale && (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                      <AlertTriangle className="h-2.5 w-2.5" /> Klasör Yok
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-zinc-200/60 pt-2.5 dark:border-zinc-800/70">
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  <ExternalLink className="h-3 w-3" />
                  Aç
                </a>
                <div className="flex items-center gap-2">
                  {!stale && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openInspector(site, "env");
                      }}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <FileSliders className="h-3 w-3" /> .env
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400 group-hover:text-zinc-700 dark:group-hover:text-zinc-200">
                    <SlidersHorizontal className="h-3 w-3" />
                    Yönet
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* FULL DYNAMIC PROJECT & SITE INSPECTOR DRAWER (3 Tabs) */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-xl flex-col border-l border-zinc-200/80 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            {/* Drawer Header */}
            <div className="border-b border-zinc-200 px-5 pt-4 pb-3 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-sky-500" />
                    <h2 className="truncate text-sm font-semibold">{sitePrimaryDomain(selected)}</h2>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">
                    {selected.path} · {selected.id}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`${siteHasHttps(selected) ? "https" : "http"}://${sitePrimaryDomain(selected)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
                  >
                    <ExternalLink className="h-3 w-3" /> Aç
                  </a>
                  <button
                    onClick={() => setSelected(null)}
                    className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Drawer Sub-Tabs */}
              <div className="mt-3 flex items-center gap-1.5">
                <button
                  onClick={() => setDrawerTab("general")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${drawerTab === "general"
                    ? "bg-emerald-500 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                >
                  <SlidersHorizontal className="h-3 w-3" /> Genel & Runtime
                </button>
                <button
                  onClick={() => setDrawerTab("env")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${drawerTab === "env"
                    ? "bg-emerald-500 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                >
                  <FileSliders className="h-3 w-3" /> Proje .env & plume.yml
                </button>
                <button
                  onClick={() => setDrawerTab("vhost")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${drawerTab === "vhost"
                    ? "bg-emerald-500 text-white"
                    : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                >
                  <FileCode2 className="h-3 w-3" /> Nginx Vhost
                </button>
                <button
                  onClick={() => setDrawerTab("reverb")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${drawerTab === "reverb"
                    ? "bg-amber-500 text-zinc-950"
                    : "text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                >
                  <FileCode2 className="h-3 w-3" /> Reverb .ini
                </button>
              </div>
            </div>

            {/* TAB 1: GENERAL & RUNTIME */}
            {drawerTab === "general" && (
              <>
                <div className="flex-1 space-y-5 overflow-y-auto p-5">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      <Layers className="h-3 w-3" /> Uygulama Tipi
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["php", "proxy", "static"] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setEditRuntimeType(t)}
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${editRuntimeType === t
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
                            }`}
                        >
                          {t === "php" ? "PHP / Laravel" : t === "proxy" ? "Reverse Proxy" : "Static"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500">Domain(ler)</label>
                      <input
                        value={editDomain}
                        onChange={(e) => setEditDomain(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500">Proje Klasörü (Path)</label>
                      <input
                        value={editPath}
                        onChange={(e) => setEditPath(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="flex items-center gap-1 text-[11px] font-medium text-zinc-500">
                        <Server className="h-3 w-3" /> Web Sunucusu
                      </label>
                      <select
                        value={editServer}
                        onChange={(e) => setEditServer(e.target.value as "nginx" | "caddy" | "apache2")}
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                      >
                        <option value="nginx">nginx</option>
                        <option value="caddy">caddy</option>
                        <option value="apache2">apache2</option>
                      </select>
                    </div>

                    {editRuntimeType === "php" && (
                      <div>
                        <label className="block text-[11px] font-medium text-zinc-500">PHP Sürümü</label>
                        <select
                          value={editPhp}
                          onChange={(e) => setEditPhp(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-900"
                        >
                          {PHP_VERSIONS.map((v) => (
                            <option key={v} value={v}>
                              {v === "default" ? "Global Default" : `PHP ${v}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {editRuntimeType === "proxy" && (
                    <div>
                      <label className="block text-[11px] font-medium text-zinc-500">
                        Upstream URL (Node / Rust / Go / Java / .NET / Python)
                      </label>
                      <input
                        value={editUpstream}
                        onChange={(e) => setEditUpstream(e.target.value)}
                        placeholder="http://127.0.0.1:3000"
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                      />
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 p-3 dark:border-zinc-800">
                      <div className="flex items-center gap-2.5">
                        {siteHasHttps(selected) ? (
                          <Lock className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Unlock className="h-4 w-4 text-zinc-400" />
                        )}
                        <div>
                          <div className="text-xs font-medium">Yerel HTTPS / SSL (443)</div>
                          <div className="text-[11px] text-zinc-500">
                            {siteHasHttps(selected)
                              ? "Sertifika bağlı ve aktif"
                              : "Tek tıkla yerel sertifika üret & bağla"}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={drawerBusy !== null}
                        onClick={handleToggleSsl}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition disabled:opacity-50 ${siteHasHttps(selected)
                          ? "border border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                          : "bg-emerald-500 text-white hover:bg-emerald-600"
                          }`}
                      >
                        {drawerBusy === "ssl"
                          ? "İşleniyor..."
                          : siteHasHttps(selected)
                            ? "Kapat"
                            : "HTTPS Aç"}
                      </button>
                    </div>

                    {editRuntimeType === "php" && (
                      <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 p-3 dark:border-zinc-800">
                        <div>
                          <div className="text-xs font-medium">Laravel Horizon Worker</div>
                          <div className="text-[11px] text-zinc-500">
                            Supervisor altında otomatik queue worker yönet
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={editHorizon}
                          onClick={() => setEditHorizon((v) => !v)}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editHorizon ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
                            }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${editHorizon ? "translate-x-[18px]" : "translate-x-[3px]"
                              }`}
                          />
                        </button>
                      </div>
                    )}
                    {editRuntimeType === "php" && (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 px-3 py-2.5 dark:border-zinc-800">
                        <div>
                          <div className="text-xs font-medium">Laravel Reverb (WebSocket)</div>
                          <div className="text-[11px] text-zinc-500">
                            Supervisor .ini + Nginx /app proxy
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {editReverb && (
                            <input
                              type="text"
                              value={editReverbPort}
                              onChange={(e) => setEditReverbPort(e.target.value)}
                              placeholder="8080"
                              className="w-16 rounded border border-zinc-300 bg-white px-2 py-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                            />
                          )}
                          <button
                            type="button"
                            role="switch"
                            aria-checked={editReverb}
                            onClick={() => setEditReverb((v) => !v)}
                            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${editReverb ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
                              }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${editReverb ? "translate-x-[18px]" : "translate-x-[3px]"
                                }`}
                            />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50/80 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <button
                    type="button"
                    disabled={drawerBusy !== null}
                    onClick={() => handleRemove(selected.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Kaldır
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={drawerBusy !== null}
                      onClick={handlePublishOnly}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      <RefreshCw className={`h-3 w-3 ${drawerBusy === "publish" ? "animate-spin" : ""}`} />
                      Publish
                    </button>
                    <button
                      type="button"
                      disabled={drawerBusy !== null}
                      onClick={handleSaveInspector}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {drawerBusy === "save" ? "Kaydediliyor..." : "Kaydet & Reload"}
                    </button>
                  </div>
                </div>
              </>
            )}

            {/* TAB 2: PROJECT .env & plume.yml (Form Cards + Raw Editor) */}
            {drawerTab === "env" && (
              <>
                <div className="flex-1 space-y-4 overflow-y-auto p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          { id: "form", label: "Görsel Form (.env)" },
                          { id: "raw", label: "Ham .env Editörü" },
                          { id: "plume_yml", label: "plume.yml" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          onClick={() => setEnvMode(m.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${envMode === m.id
                            ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                            : "bg-zinc-200/60 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                            }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {cfgLoading ? (
                    <p className="text-xs text-zinc-500">Proje konfigürasyonu yükleniyor...</p>
                  ) : cfgError ? (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300">
                      Proje konfigürasyonu okunamadı: <code>{cfgError}</code>
                    </div>
                  ) : siteCfg && !siteCfg.path_exists ? (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
                      Proje dizini (<code>{selected.path}</code>) diskte bulunamadı. Önce Genel sekmesinden doğru yolu kaydedin veya eski kaydı temizleyin.
                    </div>
                  ) : !siteCfg ? (
                    <p className="text-xs text-zinc-500">Konfigürasyon verisi bekleniyor...</p>
                  ) : envMode === "form" ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {PROJECT_FORM_KEYS.map((field) => (
                        <div key={field.key}>
                          <label className="block text-[11px] font-medium text-zinc-500">
                            {field.label} <span className="font-mono text-[10px]">({field.key})</span>
                          </label>
                          <input
                            value={formValues[field.key] ?? ""}
                            onChange={(e) =>
                              setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder={field.placeholder}
                            className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-2.5 py-1.5 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                          />
                        </div>
                      ))}
                    </div>
                  ) : envMode === "raw" ? (
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] text-zinc-500">{siteCfg.project_env_path}</p>
                      <textarea
                        value={envRawDraft}
                        onChange={(e) => setEnvRawDraft(e.target.value)}
                        rows={18}
                        className="w-full rounded-xl border border-zinc-300 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 focus:border-emerald-500 focus:outline-none dark:border-zinc-800"
                      />
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="font-mono text-[10px] text-zinc-500">{siteCfg.plume_yml_path}</p>
                      <textarea
                        value={plumeYmlDraft}
                        onChange={(e) => setPlumeYmlDraft(e.target.value)}
                        rows={12}
                        className="w-full rounded-xl border border-zinc-300 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 focus:border-emerald-500 focus:outline-none dark:border-zinc-800"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/80 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <button
                    type="button"
                    disabled={!siteCfg?.path_exists || drawerBusy !== null}
                    onClick={handleSaveProjectEnv}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {drawerBusy === "env" ? "Kaydediliyor..." : "Proje Config Kaydet"}
                  </button>
                </div>
              </>
            )}

            {/* TAB 3: NGINX VHOST CONFIG */}
            {drawerTab === "vhost" && (
              <>
                <div className="flex-1 space-y-2 overflow-y-auto p-5">
                  <p className="text-xs text-zinc-500">
                    Özel proxy / WebSocket (ör. <code>/ssh-ws</code>) kurallarınızı doğrudan burada düzenleyip kaydedebilirsiniz.
                  </p>
                  {siteCfg?.vhost_path && (
                    <p className="truncate font-mono text-[10px] text-zinc-400">{siteCfg.vhost_path}</p>
                  )}
                  <textarea
                    value={vhostDraft}
                    onChange={(e) => setVhostDraft(e.target.value)}
                    rows={20}
                    className="w-full rounded-xl border border-zinc-300 bg-zinc-950 p-3 font-mono text-xs leading-relaxed text-zinc-100 focus:border-emerald-500 focus:outline-none dark:border-zinc-800"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/80 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <button
                    type="button"
                    disabled={drawerBusy !== null}
                    onClick={handleSaveVhost}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {drawerBusy === "vhost" ? "Kaydediliyor..." : "Vhost Kaydet & Nginx Reload"}
                  </button>
                </div>
              </>
            )}
            {drawerTab === "reverb" && (
              <div className="flex flex-1 flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-2.5 text-[11px] dark:border-zinc-800">
                  <span className="truncate font-mono text-zinc-500">
                    {siteCfg?.reverb_ini_path || `/opt/homebrew/etc/supervisor.d/plume-reverb-${selected.id}.ini`}
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${siteCfg?.reverb_ini_exists ? "bg-emerald-500/15 text-emerald-500" : "bg-zinc-500/15 text-zinc-400"}`}>
                    {siteCfg?.reverb_ini_exists ? "Aktif .ini" : "Henüz oluşturulmadı"}
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto p-5">
                  <pre className="min-h-[220px] whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-200">
                    {siteCfg?.reverb_ini_raw || "# Reverb henüz bu site için Supervisor altında oluşturulmadı.\n# Genel & Runtime sekmesinden Reverb'ü açıp kaydedin veya aşağıdan başlatın."}
                  </pre>
                </div>
                <div className="flex items-center justify-end gap-2 border-t border-zinc-200 bg-zinc-50/80 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                  <button
                    type="button"
                    disabled={drawerBusy !== null}
                    onClick={async () => {
                      setDrawerBusy("reverb-ini");
                      try {
                        await plumeApi.serviceAction("reverb", "up");
                        const res = await plumeApi.getSiteConfig(selected.id);
                        if (res.data) setSiteCfg(res.data);
                        notify("ok", "Reverb Supervisor .ini güncellendi ve başlatıldı");
                      } catch (e) {
                        notify("err", e instanceof Error ? e.message : String(e));
                      } finally {
                        setDrawerBusy(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-amber-400 disabled:opacity-50"
                  >
                    Supervisor .ini Oluştur & Başlat
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Site Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setShowAdd(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Yeni Proje / Site Ekle</h2>
              <button onClick={() => setShowAdd(false)} className="text-zinc-400 hover:text-zinc-600">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500">Uygulama Tipi</label>
                <div className="mt-1 space-y-1.5">
                  {RUNTIME_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setAddPreset(p.id)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${addPreset === p.id
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
                        }`}
                    >
                      <span className="font-medium">{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-zinc-500">Yerel Domain</label>
                <input
                  value={addDomain}
                  onChange={(e) => setAddDomain(e.target.value)}
                  placeholder="myapp.test"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
                />
              </div>

              {addPreset === "proxy" && (
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500">
                    Upstream URL (Node / Rust / Go / Java / .NET / Python)
                  </label>
                  <input
                    value={addUpstream}
                    onChange={(e) => setAddUpstream(e.target.value)}
                    placeholder="http://127.0.0.1:3000"
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-medium text-zinc-500">
                  Proje Yolu {addPreset === "proxy" ? "(Opsiyonel)" : ""}
                </label>
                <input
                  value={addPath}
                  onChange={(e) => setAddPath(e.target.value)}
                  placeholder="/Users/oguzhan/Projects.noSync/myapp"
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-500">Web Sunucusu</label>
                  <select
                    value={addServer}
                    onChange={(e) => setAddServer(e.target.value as "nginx" | "caddy" | "apache2")}
                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    <option value="nginx">nginx</option>
                    <option value="caddy">caddy</option>
                    <option value="apache2">apache2</option>
                  </select>
                </div>

                {addPreset === "php" && (
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-500">PHP Sürümü</label>
                    <select
                      value={addPhp}
                      onChange={(e) => setAddPhp(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      {PHP_VERSIONS.map((v) => (
                        <option key={v} value={v}>
                          {v === "default" ? "Global Default" : `PHP ${v}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {addPreset === "php" && (
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={addHorizon}
                      onChange={(e) => setAddHorizon(e.target.checked)}
                      className="rounded border-zinc-300 accent-emerald-500"
                    />
                    Laravel Horizon worker'ı da etkinleştir
                  </label>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                      <input
                        type="checkbox"
                        checked={addReverb}
                        onChange={(e) => setAddReverb(e.target.checked)}
                        className="rounded border-zinc-300 accent-emerald-500"
                      />
                      Laravel Reverb (Supervisor + Nginx /app)
                    </label>
                    {addReverb && (
                      <input
                        type="text"
                        value={addReverbPort}
                        onChange={(e) => setAddReverbPort(e.target.value)}
                        placeholder="8080"
                        className="w-20 rounded border border-zinc-300 bg-white px-2 py-0.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs dark:border-zinc-700"
              >
                İptal
              </button>
              <button
                onClick={handleCreate}
                disabled={addSubmitting}
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                {addSubmitting ? "Ekleniyor..." : "Ekle & Yayınla"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
