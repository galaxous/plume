import { Activity, Boxes, Globe, KeyRound, Play, RefreshCw, ShieldCheck, Square } from "lucide-react";
import { DnsStatusData, ServiceItem, SiteItem, sitePrimaryDomain } from "../lib/api";

interface DashboardViewProps {
  services: ServiceItem[];
  sites: SiteItem[];
  dns: DnsStatusData | null;
  apiConnected: boolean;
  apiUrl: string;
  onQuickCore: (action: "up" | "down") => void;
  onNavigate: (section: "services" | "sites" | "dns" | "api") => void;
  onRefresh: () => void;
  loading: boolean;
}

export function DashboardView({
  services,
  sites,
  dns,
  apiConnected,
  apiUrl,
  onQuickCore,
  onNavigate,
  onRefresh,
  loading,
}: DashboardViewProps) {
  const runningServices = services.filter((s) => s.running || s.health === "healthy");
  const activePorts = runningServices.filter((s) => s.port && s.port !== "-");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Yerel servisler, polyglot uygulamalar, wildcard DNS ve API özeti.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onQuickCore("up")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-medium text-white transition hover:bg-emerald-600"
          >
            <Play className="h-3.5 w-3.5" />
            @core Başlat
          </button>
          <button
            onClick={() => onQuickCore("down")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-3 text-xs font-medium transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
          >
            <Square className="h-3.5 w-3.5" />
            @core Durdur
          </button>
          <button
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-2.5 text-xs transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/70"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          onClick={() => onNavigate("services")}
          className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 text-left backdrop-blur-xl transition hover:border-emerald-500/40 dark:border-zinc-800/80 dark:bg-zinc-900/60"
        >
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-medium">Çalışan Servisler</span>
            <Boxes className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold">{runningServices.length}</span>
            <span className="text-xs text-zinc-500">/ {services.length}</span>
          </div>
        </button>

        <button
          onClick={() => onNavigate("sites")}
          className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 text-left backdrop-blur-xl transition hover:border-emerald-500/40 dark:border-zinc-800/80 dark:bg-zinc-900/60"
        >
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-medium">Aktif Siteler & Apps</span>
            <Globe className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-semibold">{sites.length}</span>
            <span className="text-xs text-zinc-500">kayıtlı</span>
          </div>
        </button>

        <button
          onClick={() => onNavigate("api")}
          className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 text-left backdrop-blur-xl transition hover:border-emerald-500/40 dark:border-zinc-800/80 dark:bg-zinc-900/60"
        >
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-medium">Local REST API</span>
            <KeyRound className={`h-4 w-4 ${apiConnected ? "text-emerald-500" : "text-amber-400"}`} />
          </div>
          <div className="mt-2 text-sm font-semibold">{apiConnected ? "Aktif" : "Çevrimdışı"}</div>
          <div className="mt-0.5 truncate font-mono text-[11px] text-zinc-500">{apiUrl}</div>
        </button>

        <button
          onClick={() => onNavigate("dns")}
          className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 text-left backdrop-blur-xl transition hover:border-emerald-500/40 dark:border-zinc-800/80 dark:bg-zinc-900/60"
        >
          <div className="flex items-center justify-between text-zinc-500">
            <span className="text-xs font-medium">Wildcard DNS</span>
            <ShieldCheck className="h-4 w-4 text-violet-500" />
          </div>
          <div className="mt-2 text-sm font-semibold">
            {dns?.configured ? `*.${dns.tld} Aktif` : "*.test Hazır"}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-zinc-500">
            {dns?.os || "macos/linux"} · Local CA
          </div>
        </button>
      </div>

      {/* Active Ports & Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <Activity className="h-3.5 w-3.5 text-emerald-500" />
            Aktif Dinlenen Portlar
          </div>
          <div className="space-y-2">
            {activePorts.length === 0 ? (
              <p className="text-xs text-zinc-500">Şu an aktif port yok.</p>
            ) : (
              activePorts.map((s) => (
                <div
                  key={s.name}
                  className="flex items-center justify-between rounded-lg bg-zinc-100/70 px-3 py-2 text-xs dark:bg-zinc-800/50"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    {s.name}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">127.0.0.1:{s.port}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            <Globe className="h-3.5 w-3.5 text-sky-500" />
            Son Siteler & Uygulamalar
          </div>
          <div className="space-y-2">
            {sites.length === 0 ? (
              <p className="text-xs text-zinc-500">Henüz kayıtlı site yok — Sites & Apps sekmesinden ekleyin.</p>
            ) : (
              sites.slice(0, 5).map((site) => (
                <div
                  key={site.id}
                  className="flex items-center justify-between rounded-lg bg-zinc-100/70 px-3 py-2 text-xs dark:bg-zinc-800/50"
                >
                  <span className="font-medium">{sitePrimaryDomain(site)}</span>
                  <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                    {site.server}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
