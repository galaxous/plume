import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Pause,
  Radio,
  RefreshCw,
  RotateCw,
  Search,
  Terminal,
  X,
} from "lucide-react";
import {
  plumeApi,
  SERVICE_GROUPS,
  type CredentialEntry,
  type ServiceItem,
} from "../lib/api";

interface ServicesViewProps {
  services: ServiceItem[];
  loading: boolean;
  onRefresh: () => void;
  onOptimisticUpdate?: (name: string, patch: Partial<ServiceItem>) => void;
  apiConnected: boolean;
}

const WEB_UI_SERVICES = new Set([
  "phpmyadmin",
  "pgadmin",
  "mongo_webui",
  "redis_webui",
  "mailpit",
  "meilisearch",
  "minio",
  "rabbitmq",
]);

const CREDENTIAL_SERVICES = new Set([
  "postgres",
  "mariadb",
  "mysql",
  "mongodb",
  "redis",
  "rabbitmq",
  "memcached",
  "mongo_webui",
  "redis_webui",
  "phpmyadmin",
  "pgadmin",
  "mailpit",
  "meilisearch",
  "minio",
]);

const DB_ENGINES = ["mariadb", "mysql", "postgres"] as const;

export function ServicesView({
  services,
  loading,
  onRefresh,
  onOptimisticUpdate,
  apiConnected,
}: ServicesViewProps) {
  const [query, setQuery] = useState("");
  const [activeGroup, setActiveGroup] = useState<string>("all");
  const [busyMap, setBusyMap] = useState<Record<string, "up" | "down" | "restart" | false>>({});
  const [logTarget, setLogTarget] = useState<string | null>(null);
  const [logContent, setLogContent] = useState<string>("");
  const [logLoading, setLogLoading] = useState(false);
  const [logLive, setLogLive] = useState(true);
  const [logTail, setLogTail] = useState<number>(100);
  const [logFilter, setLogFilter] = useState<string>("");
  const logPreRef = useRef<HTMLPreElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // OPTION A: Right Slide-Over Service Inspector Drawer
  const [inspectSvc, setInspectSvc] = useState<ServiceItem | null>(null);
  const [credEntries, setCredEntries] = useState<CredentialEntry[]>([]);
  const [credRaw, setCredRaw] = useState("");
  const [credLoading, setCredLoading] = useState(false);
  const [credError, setCredError] = useState<string | null>(null);
  const [serviceUrl, setServiceUrl] = useState<string | null>(null);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [drawerBusy, setDrawerBusy] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      showToast("Panoya kopyalanamadı.");
    }
  };

  const handleAction = async (svc: ServiceItem, action: "up" | "down" | "restart") => {
    if (!apiConnected) {
      showToast("Local API bağlı değil — önce bağlanın.");
      return;
    }
    setBusyMap((m) => ({ ...m, [svc.name]: action }));
    try {
      await plumeApi.serviceAction(svc.name, action);
      if (action === "down") {
        onOptimisticUpdate?.(svc.name, { running: false, health: "stopped" });
        if (inspectSvc?.name === svc.name) {
          setInspectSvc({ ...svc, running: false, health: "stopped" });
        }
      } else if (action === "up" || action === "restart") {
        onOptimisticUpdate?.(svc.name, { running: true, health: "healthy", enabled: true });
        if (inspectSvc?.name === svc.name) {
          setInspectSvc({ ...svc, running: true, health: "healthy", enabled: true });
        }
      }
      showToast(
        `${svc.name}: ${
          action === "down" ? "durduruldu" : action === "up" ? "başlatıldı" : "yeniden başlatıldı"
        }`
      );
      onRefresh();
    } catch (err) {
      showToast(`${svc.name} hatası: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusyMap((m) => ({ ...m, [svc.name]: false }));
    }
  };

  const fetchLogs = async (name: string, tailLines: number, showSpinner = false) => {
    if (showSpinner) setLogLoading(true);
    try {
      const res = await plumeApi.serviceLogs(name, tailLines);
      setLogContent(res.stdout || res.stderr || "(log boş)");
      requestAnimationFrame(() => {
        if (logPreRef.current) {
          logPreRef.current.scrollTop = logPreRef.current.scrollHeight;
        }
      });
    } catch (err) {
      setLogContent(`Log okunamadı: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      if (showSpinner) setLogLoading(false);
    }
  };

  const openLogs = async (name: string) => {
    setLogTarget(name);
    setLogContent("");
    setLogFilter("");
    await fetchLogs(name, logTail, true);
  };

  useEffect(() => {
    if (!logTarget || !logLive || !apiConnected) return;
    const id = setInterval(() => {
      fetchLogs(logTarget, logTail, false);
    }, 2000);
    return () => clearInterval(id);
  }, [logTarget, logLive, logTail, apiConnected]);

  const openWebUrl = async (name: string) => {
    if (!apiConnected) return;
    try {
      const res = await plumeApi.serviceUrl(name);
      if (res.data?.url) {
        window.open(res.data.url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      showToast(`${name} URL açılamadı: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const openInspector = async (svc: ServiceItem) => {
    setInspectSvc(svc);
    setCredEntries([]);
    setCredRaw("");
    setCredError(null);
    setServiceUrl(null);
    setRevealedKeys({});
    if (!apiConnected) return;

    if (WEB_UI_SERVICES.has(svc.name)) {
      plumeApi
        .serviceUrl(svc.name)
        .then((res) => setServiceUrl(res.data?.url || null))
        .catch(() => setServiceUrl(null));
    }

    if (CREDENTIAL_SERVICES.has(svc.name)) {
      setCredLoading(true);
      try {
        const res = await plumeApi.serviceCredentials(svc.name);
        if (res.data) {
          setCredEntries(res.data.entries || []);
          setCredRaw(res.data.raw || "");
        }
      } catch (err) {
        setCredError(err instanceof Error ? err.message : String(err));
      } finally {
        setCredLoading(false);
      }
    }
  };

  const handleToggleStackEnabled = async () => {
    if (!inspectSvc || !apiConnected) return;
    const nextEnabled = !inspectSvc.enabled;
    setDrawerBusy(true);
    try {
      await plumeApi.setServiceEnabled(inspectSvc.name, nextEnabled);
      onOptimisticUpdate?.(inspectSvc.name, { enabled: nextEnabled });
      setInspectSvc({ ...inspectSvc, enabled: nextEnabled });
      showToast(
        `${inspectSvc.name}: stack'te ${nextEnabled ? "etkinleştirildi" : "devre dışı bırakıldı"}.`
      );
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(false);
    }
  };

  const handleUseDbEngine = async (engine: "mariadb" | "mysql" | "postgres") => {
    if (!apiConnected) return;
    setDrawerBusy(true);
    try {
      await plumeApi.useDbEngine(engine);
      showToast(`Aktif DB engine '${engine}' olarak ayarlandı.`);
      onRefresh();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setDrawerBusy(false);
    }
  };

  const normalizedQuery = query.trim().toLowerCase();
  const filtered = services.filter((s) =>
    !normalizedQuery ? true : s.name.toLowerCase().includes(normalizedQuery)
  );

  const groupsToRender = SERVICE_GROUPS.filter((g) => activeGroup === "all" || activeGroup === g.id)
    .map((g) => ({
      ...g,
      items: filtered.filter((s) => g.members.includes(s.name)),
    }))
    .filter((g) => g.items.length > 0);

  const isSecretKey = (k: string) => /PASS|SECRET|TOKEN|KEY/i.test(k);

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Services</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Tek tıkla servisleri başlat/durdur, Web UI aç veya Bilgi/Credentials çekmecesinden bağlantı bilgilerini kopyala.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Servis ara..."
              className="h-8 w-48 rounded-lg border border-zinc-200/80 bg-white/70 pl-8 pr-3 text-xs backdrop-blur-md focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900/70"
            />
          </div>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-3 text-xs font-medium transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Yenile
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setActiveGroup("all")}
          className={`rounded-full px-3 py-1 text-xs font-medium transition ${
            activeGroup === "all"
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "bg-zinc-200/60 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          Tümü ({services.length})
        </button>
        {SERVICE_GROUPS.map((g) => (
          <button
            key={g.id}
            onClick={() => setActiveGroup(g.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              activeGroup === g.id
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "bg-zinc-200/60 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            {g.tag}
          </button>
        ))}
      </div>

      {toast && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {toast}
        </div>
      )}

      {/* Grouped Card Grid */}
      <div className="space-y-7">
        {groupsToRender.map((group) => (
          <section key={group.id} className="space-y-3">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                {group.label}
              </h2>
              <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {group.tag}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.items.map((svc) => {
                const busyAction = busyMap[svc.name];
                const busy = Boolean(busyAction);
                const isUp = svc.running || svc.health === "healthy";
                const hasWebUi = WEB_UI_SERVICES.has(svc.name);
                const statusLabel =
                  busyAction === "down"
                    ? "durduruluyor..."
                    : busyAction === "up"
                    ? "başlatılıyor..."
                    : busyAction === "restart"
                    ? "yeniden başlatılıyor..."
                    : svc.health;
                const dotColor = busy
                  ? "bg-sky-400 animate-pulse"
                  : svc.health === "healthy" || svc.running
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)]"
                  : svc.health === "stopped"
                  ? "bg-amber-400"
                  : "bg-zinc-400 dark:bg-zinc-600";

                return (
                  <div
                    key={svc.name}
                    className={`group relative flex flex-col justify-between rounded-xl border p-4 backdrop-blur-xl transition ${
                      inspectSvc?.name === svc.name
                        ? "border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/30"
                        : "border-zinc-200/80 bg-white/75 hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/60 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className={`h-2.5 w-2.5 rounded-full ${dotColor}`} />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold">{svc.name}</span>
                            {svc.version && svc.version !== "latest" && (
                              <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                                {svc.version}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                            <span>{statusLabel}</span>
                            {svc.enabled && !isUp && !busy && (
                              <span className="rounded bg-amber-500/10 px-1 py-0.5 text-[9px] text-amber-600 dark:text-amber-400">
                                stack'te aktif
                              </span>
                            )}
                            {svc.port && svc.port !== "-" && (
                              <span className="text-zinc-400 dark:text-zinc-500">:{svc.port}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* One-click Toggle Switch */}
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isUp}
                        disabled={busy}
                        onClick={() => handleAction(svc, isUp ? "down" : "up")}
                        className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
                          isUp ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
                        }`}
                        title={isUp ? "Durdur" : "Başlat"}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                            isUp ? "translate-x-[18px]" : "translate-x-[3px]"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-1 border-t border-zinc-200/60 pt-2.5 dark:border-zinc-800/70">
                      <div className="flex items-center gap-1">
                        {hasWebUi && (
                          <button
                            onClick={() => openWebUrl(svc.name)}
                            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-sky-600 transition hover:bg-sky-500/10 dark:text-sky-400"
                            title="Web UI'ı Tarayıcıda Aç"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Aç
                          </button>
                        )}
                        <button
                          onClick={() => openInspector(svc)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                          title="Bağlantı bilgileri ve stack ayarları"
                        >
                          <KeyRound className="h-3 w-3" />
                          Bilgi
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleAction(svc, "restart")}
                          disabled={busy}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                          <RotateCw className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} />
                          Restart
                        </button>
                        <button
                          onClick={() => openLogs(svc.name)}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                          <Terminal className="h-3 w-3" />
                          Logs
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* OPTION A: Right Slide-Over Service Inspector Drawer */}
      {inspectSvc && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
          onClick={() => setInspectSvc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-zinc-200/80 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div>
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-emerald-500" />
                  <h2 className="text-sm font-semibold">{inspectSvc.name}</h2>
                  {inspectSvc.version && inspectSvc.version !== "latest" && (
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                      {inspectSvc.version}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                  {inspectSvc.health}
                  {inspectSvc.port && inspectSvc.port !== "-" ? ` · port :${inspectSvc.port}` : ""}
                </p>
              </div>
              <button
                onClick={() => setInspectSvc(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Web UI Quick Open */}
              {serviceUrl && (
                <div className="flex items-center justify-between rounded-xl border border-sky-500/25 bg-sky-500/5 p-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium">Web Arayüzü</div>
                    <div className="truncate font-mono text-[11px] text-sky-600 dark:text-sky-400">
                      {serviceUrl}
                    </div>
                  </div>
                  <a
                    href={serviceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-sky-600"
                  >
                    <ExternalLink className="h-3 w-3" /> Aç
                  </a>
                </div>
              )}

              {/* Stack Enable / Disable Toggle */}
              <div className="flex items-center justify-between rounded-xl border border-zinc-200/80 p-3.5 dark:border-zinc-800">
                <div>
                  <div className="text-xs font-medium">Stack'te Etkin (ENABLED)</div>
                  <div className="text-[11px] text-zinc-500">
                    <code>~/.config/plume/.env</code> içinde bu servisi kalıcı aç/kapa
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={inspectSvc.enabled}
                  disabled={drawerBusy}
                  onClick={handleToggleStackEnabled}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                    inspectSvc.enabled ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      inspectSvc.enabled ? "translate-x-[18px]" : "translate-x-[3px]"
                    }`}
                  />
                </button>
              </div>

              {/* DB Engine Switcher (for mariadb/mysql/postgres) */}
              {DB_ENGINES.includes(inspectSvc.name as (typeof DB_ENGINES)[number]) && (
                <div className="space-y-2 rounded-xl border border-zinc-200/80 p-3.5 dark:border-zinc-800">
                  <div className="flex items-center gap-1.5 text-xs font-medium">
                    <Database className="h-3.5 w-3.5 text-emerald-500" />
                    Aktif Veritabanı Motoru (services use)
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    Native stack'te birincil veritabanı motorunu ve Web UI eşlemesini tek tıkla değiştirin.
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {DB_ENGINES.map((eng) => (
                      <button
                        key={eng}
                        type="button"
                        disabled={drawerBusy}
                        onClick={() => handleUseDbEngine(eng)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 ${
                          inspectSvc.name === eng && inspectSvc.enabled
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : "border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                        }`}
                      >
                        {eng}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Credentials Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                    Bağlantı Bilgileri (Credentials)
                  </span>
                  {credRaw.trim() && (
                    <button
                      onClick={() => copyText("__all__", credRaw.trim())}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-emerald-600 hover:bg-emerald-500/10 dark:text-emerald-400"
                    >
                      {copiedKey === "__all__" ? (
                        <>
                          <Check className="h-3 w-3" /> Kopyalandı
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" /> Tümünü Kopyala
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!CREDENTIAL_SERVICES.has(inspectSvc.name) ? (
                  <p className="rounded-lg border border-zinc-200/80 p-3 text-xs text-zinc-500 dark:border-zinc-800">
                    Bu servis için saklanan bağlantı bilgisi bulunmuyor.
                  </p>
                ) : credLoading ? (
                  <p className="text-xs text-zinc-500">Bağlantı bilgileri yükleniyor...</p>
                ) : credError ? (
                  <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300">
                    Henüz kayıtlı credential yok (önce servisi kurun/başlatın).
                  </p>
                ) : credEntries.length === 0 ? (
                  <p className="text-xs text-zinc-500">Kayıtlı anahtar bulunamadı.</p>
                ) : (
                  <div className="divide-y divide-zinc-200/70 rounded-xl border border-zinc-200/80 dark:divide-zinc-800 dark:border-zinc-800">
                    {credEntries.map((entry) => {
                      const secret = isSecretKey(entry.key);
                      const shown = !secret || Boolean(revealedKeys[entry.key]);
                      return (
                        <div
                          key={entry.key}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-[10px] text-zinc-500">{entry.key}</div>
                            <div className="truncate font-mono text-xs text-zinc-900 dark:text-zinc-100">
                              {shown ? entry.value : "••••••••••••"}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {secret && (
                              <button
                                onClick={() =>
                                  setRevealedKeys((m) => ({ ...m, [entry.key]: !m[entry.key] }))
                                }
                                className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
                                title={shown ? "Gizle" : "Göster"}
                              >
                                {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            <button
                              onClick={() => copyText(entry.key, entry.value)}
                              className="rounded p-1 text-zinc-400 hover:bg-zinc-100 hover:text-emerald-500 dark:hover:bg-zinc-800"
                              title="Kopyala"
                            >
                              {copiedKey === entry.key ? (
                                <Check className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50/80 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
              <button
                onClick={() => {
                  const name = inspectSvc.name;
                  setInspectSvc(null);
                  openLogs(name);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Terminal className="h-3.5 w-3.5" /> Logları Aç
              </button>
              <button
                onClick={() => handleAction(inspectSvc, "restart")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
              >
                <RotateCw className="h-3.5 w-3.5" /> Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slide-over Live Logs Drawer */}
      {logTarget && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
          onClick={() => setLogTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-2xl flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <Terminal className="h-4 w-4 text-emerald-500" />
                <span className="text-sm font-semibold">{logTarget} — Logs</span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                  placeholder="Filtrele (örn. error)..."
                  className="h-7 w-36 rounded-md border border-zinc-300 bg-transparent px-2 text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                />
                <select
                  value={logTail}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setLogTail(next);
                    fetchLogs(logTarget, next, true);
                  }}
                  className="h-7 rounded-md border border-zinc-300 bg-white px-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value={100}>100 satır</option>
                  <option value={250}>250 satır</option>
                  <option value={500}>500 satır</option>
                </select>
                <button
                  onClick={() => setLogLive((v) => !v)}
                  className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-xs font-medium transition ${
                    logLive
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                  }`}
                  title="2 saniyede bir canlı yenile"
                >
                  {logLive ? <Radio className="h-3 w-3 animate-pulse" /> : <Pause className="h-3 w-3" />}
                  {logLive ? "Canlı (2s)" : "Duraklatıldı"}
                </button>
                <button
                  onClick={() => setLogTarget(null)}
                  className="rounded-md p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre
              ref={logPreRef}
              className="flex-1 overflow-auto bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200"
            >
              {logLoading
                ? "Loglar yükleniyor..."
                : logFilter.trim()
                ? logContent
                    .split("\n")
                    .filter((l) => l.toLowerCase().includes(logFilter.trim().toLowerCase()))
                    .join("\n") || "(eşleşen log satırı yok)"
                : logContent}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
