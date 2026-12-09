import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Boxes,
  Cpu,
  Globe,
  KeyRound,
  LayoutDashboard,
  Moon,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Stethoscope,
  Sun,
} from "lucide-react";
import {
  ApiTokenItem,
  DnsStatusData,
  getApiConfig,
  plumeApi,
  RuntimeItem,
  ServiceItem,
  setApiConfig,
  SiteItem,
} from "./lib/api";
import { DashboardView } from "./components/DashboardView";
import { ServicesView } from "./components/ServicesView";
import { SitesView } from "./components/SitesView";
import { ApiTokensView } from "./components/ApiTokensView";
import { RuntimesView } from "./components/RuntimesView";
import { DnsHttpsView } from "./components/DnsHttpsView";
import { DoctorSettingsView } from "./components/DoctorSettingsView";
import { WorkersCronView } from "./components/WorkersCronView";
import { ConfigBackupsView } from "./components/ConfigBackupsView";

type SectionId =
  | "dashboard"
  | "services"
  | "sites"
  | "workers"
  | "config"
  | "runtimes"
  | "dns"
  | "api"
  | "doctor"
  | "settings";

const DEMO_SERVICES: ServiceItem[] = [
  { name: "nginx", version: "1.27", enabled: true, running: true, health: "healthy", port: "80" },
  { name: "caddy", version: "2.8", enabled: false, running: false, health: "disabled", port: "-" },
  { name: "mariadb", version: "11.4", enabled: true, running: true, health: "healthy", port: "3306" },
  { name: "postgres", version: "16", enabled: false, running: false, health: "disabled", port: "5432" },
  { name: "redis", version: "7.4", enabled: true, running: true, health: "healthy", port: "6379" },
  { name: "memcached", version: "1.6", enabled: false, running: false, health: "disabled", port: "11211" },
  { name: "supervisor", version: "4.2", enabled: true, running: true, health: "healthy", port: "-" },
  { name: "mailpit", version: "latest", enabled: true, running: true, health: "healthy", port: "8025" },
  { name: "meilisearch", version: "latest", enabled: false, running: false, health: "stopped", port: "7700" },
  { name: "minio", version: "latest", enabled: false, running: false, health: "stopped", port: "9000" },
  { name: "reverb", version: "latest", enabled: false, running: false, health: "stopped", port: "8080" },
];

const DEMO_SITES: SiteItem[] = [
  {
    id: "demo-rust-api",
    server: "nginx",
    port: "80",
    https: true,
    domains: "rust-api.test",
    path: "/Users/dev/projects/rust-api",
    runtimeType: "proxy",
    upstream: "127.0.0.1:8080",
  },
  {
    id: "demo-web-spa",
    server: "caddy",
    port: "80",
    https: true,
    domains: "portal.test",
    path: "/Users/dev/projects/portal/dist",
    runtimeType: "static",
  },
];

const NAV_MAIN: { id: SectionId; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "services", label: "Services", icon: Boxes },
  { id: "sites", label: "Sites & Projects", icon: Globe },
  { id: "workers", label: "Workers & Cron", icon: Activity },
  { id: "config", label: "Config & Backups", icon: SlidersHorizontal },
  { id: "runtimes", label: "Runtimes", icon: Cpu },
  { id: "dns", label: "DNS & HTTPS", icon: ShieldCheck },
  { id: "api", label: "API & Tokens", icon: KeyRound },
];

const NAV_FOOTER: { id: SectionId; label: string; icon: typeof Stethoscope }[] = [
  { id: "doctor", label: "Doctor", icon: Stethoscope },
  { id: "settings", label: "Settings", icon: Settings },
];

const ALL_SECTIONS: SectionId[] = [...NAV_MAIN, ...NAV_FOOTER].map((n) => n.id);

function sectionFromHash(): SectionId {
  if (typeof window === "undefined") return "dashboard";
  const raw = window.location.hash.replace(/^#\/?/, "").trim() as SectionId;
  return ALL_SECTIONS.includes(raw) ? raw : "dashboard";
}

export function App() {
  const [section, setSection] = useState<SectionId>(sectionFromHash);
  const [dark, setDark] = useState(true);
  const [services, setServices] = useState<ServiceItem[]>(DEMO_SERVICES);
  const [sites, setSites] = useState<SiteItem[]>(DEMO_SITES);
  const [tokens, setTokens] = useState<ApiTokenItem[]>([]);
  const [dns, setDns] = useState<DnsStatusData | null>(null);
  const [runtimes, setRuntimes] = useState<RuntimeItem[]>([
    { id: "rust", name: "Rust / Cargo", installed: true, version: "rustc 1.100", path: "/opt/homebrew/bin/rustc", install_hint: "https://rustup.rs" },
    { id: "node", name: "Node.js", installed: true, version: "v20.20.0", path: "node", install_hint: "brew install node" },
    { id: "java", name: "Java / JVM", installed: false, version: null, path: null, install_hint: "brew install openjdk" },
    { id: "dotnet", name: ".NET SDK", installed: false, version: null, path: null, install_hint: "brew install --cask dotnet-sdk" },
    { id: "go", name: "Go", installed: false, version: null, path: null, install_hint: "brew install go" },
    { id: "python", name: "Python 3", installed: true, version: "Python 3.x", path: "/usr/bin/python3", install_hint: "brew install python" },
    { id: "php", name: "PHP", installed: true, version: "PHP 8.x", path: "php", install_hint: "plumectl php install 8.4" },
  ]);
  const [certsText, setCertsText] = useState<string>("");
  const [mode, setMode] = useState("native");
  const [apiConnected, setApiConnected] = useState(false);
  const [apiVersion, setApiVersion] = useState("preview");
  const [loading, setLoading] = useState(false);
  const [showConnect, setShowConnect] = useState(false);
  const [urlInput, setUrlInput] = useState(getApiConfig().baseUrl);
  const [tokenInput, setTokenInput] = useState(getApiConfig().token);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const h = await plumeApi.health();
      setApiConnected(true);
      setApiVersion(h.version);

      const [svcRes, siteRes, dnsRes, tokRes, rtRes, certRes] = await Promise.allSettled([
        plumeApi.listServices(),
        plumeApi.listSites(),
        plumeApi.dnsStatus(),
        plumeApi.listTokens(),
        plumeApi.listRuntimes(),
        plumeApi.listCerts(),
      ]);
      if (svcRes.status === "fulfilled" && svcRes.value.data?.services) {
        setServices(svcRes.value.data.services);
        setMode(svcRes.value.data.mode || "native");
      }
      if (siteRes.status === "fulfilled" && siteRes.value.data?.sites) {
        setSites(siteRes.value.data.sites);
      }
      if (dnsRes.status === "fulfilled" && dnsRes.value.data) {
        setDns(dnsRes.value.data);
      }
      if (tokRes.status === "fulfilled" && tokRes.value.data?.tokens) {
        setTokens(tokRes.value.data.tokens);
      }
      if (rtRes.status === "fulfilled" && rtRes.value.data?.runtimes) {
        setRuntimes(rtRes.value.data.runtimes);
      }
      if (certRes.status === "fulfilled" && certRes.value.stdout) {
        setCertsText(certRes.value.stdout);
      }
    } catch {
      setApiConnected(false);
      setApiVersion("preview");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    // Retry once shortly after boot in case embedded Desktop API is still binding
    const bootTimer = setTimeout(() => {
      refresh();
    }, 450);
    const onDesktopReady = () => {
      refresh();
    };
    const onFocus = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };
    const onHashChange = () => {
      const next = sectionFromHash();
      setSection(next);
      refresh();
    };
    const pollTimer = setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }, 10000);
    window.addEventListener("plume-desktop-ready", onDesktopReady);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("hashchange", onHashChange);
    return () => {
      clearTimeout(bootTimer);
      clearInterval(pollTimer);
      window.removeEventListener("plume-desktop-ready", onDesktopReady);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [refresh]);

  const navigate = useCallback(
    (id: SectionId) => {
      setSection(id);
      if (typeof window !== "undefined") {
        const targetHash = `#/${id}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
      refresh();
    },
    [refresh]
  );

  const saveConnection = () => {
    setApiConfig(urlInput, tokenInput);
    setShowConnect(false);
    refresh();
  };

  const handleQuickCore = async (action: "up" | "down") => {
    if (!apiConnected) {
      setShowConnect(true);
      return;
    }
    try {
      await plumeApi.serviceAction("@core", action);
      refresh();
    } catch {
      // handled on services view
    }
  };

  const runningCount = services.filter((s) => s.running || s.health === "healthy").length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Left Native Glass Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col justify-between border-r border-zinc-200/80 bg-white/70 p-3 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/50">
        <div className="space-y-5">
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <img src="/logo.svg" alt="Plume" className="h-7 w-7 rounded-lg" />
            <div>
              <div className="text-sm font-semibold leading-none">Plume</div>
              <div className="mt-0.5 font-mono text-[10px] text-zinc-500">
                {mode} · {apiVersion}
              </div>
            </div>
          </div>

          <nav className="space-y-0.5">
            {NAV_MAIN.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  onClick={() => navigate(id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-white"
                      : "text-zinc-600 hover:bg-zinc-200/40 dark:text-zinc-400 dark:hover:bg-zinc-800/50"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </span>
                  {id === "services" && (
                    <span className="rounded-full bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                      {runningCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1 border-t border-zinc-200/70 pt-3 dark:border-zinc-800/70">
          {NAV_FOOTER.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => navigate(id)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                section === id
                  ? "bg-zinc-200/80 text-zinc-950 dark:bg-zinc-800 dark:text-white"
                  : "text-zinc-500 hover:bg-zinc-200/40 dark:text-zinc-400 dark:hover:bg-zinc-800/50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-200/80 bg-white/60 px-6 backdrop-blur-md dark:border-zinc-800/80 dark:bg-zinc-950/60">
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span className="font-medium capitalize text-zinc-800 dark:text-zinc-200">{section}</span>
            <span>/</span>
            <span className="font-mono text-[11px]">{mode}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowConnect(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px] transition ${
                apiConnected
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiConnected ? "bg-emerald-500" : "bg-amber-400"
                }`}
              />
              {apiConnected ? "API Connected" : "API Offline (Configure)"}
            </button>

            <button
              onClick={() => setDark((d) => !d)}
              className="rounded-lg border border-zinc-200/80 p-1.5 text-zinc-500 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-900"
              title="Tema değiştir"
            >
              {dark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6">
          {section === "dashboard" && (
            <DashboardView
              services={services}
              sites={sites}
              dns={dns}
              apiConnected={apiConnected}
              apiUrl={getApiConfig().baseUrl}
              onQuickCore={handleQuickCore}
              onNavigate={(target) => setSection(target)}
              onRefresh={refresh}
              loading={loading}
            />
          )}
          {section === "services" && (
            <ServicesView
              services={services}
              loading={loading}
              onRefresh={refresh}
              onOptimisticUpdate={(name, patch) =>
                setServices((prev) => prev.map((s) => (s.name === name ? { ...s, ...patch } : s)))
              }
              apiConnected={apiConnected}
            />
          )}
          {section === "sites" && (
            <SitesView sites={sites} apiConnected={apiConnected} onRefresh={refresh} />
          )}
          {section === "workers" && (
            <WorkersCronView sites={sites} apiConnected={apiConnected} onRefresh={refresh} />
          )}
          {section === "config" && (
            <ConfigBackupsView apiConnected={apiConnected} onRefresh={refresh} />
          )}
          {section === "api" && (
            <ApiTokensView tokens={tokens} apiConnected={apiConnected} onRefresh={refresh} />
          )}
          {section === "runtimes" && (
            <RuntimesView
              runtimes={runtimes}
              loading={loading}
              apiConnected={apiConnected}
              onRefresh={refresh}
            />
          )}
          {section === "dns" && (
            <DnsHttpsView
              dns={dns}
              certsText={certsText}
              apiConnected={apiConnected}
              onRefresh={refresh}
            />
          )}
          {(section === "doctor" || section === "settings") && (
            <DoctorSettingsView
              mode={section}
              apiConnected={apiConnected}
              onRefresh={refresh}
            />
          )}
        </main>
      </div>

      {/* API Connection Modal */}
      {showConnect && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
            <div>
              <h3 className="text-sm font-semibold">Local Plume API Bağlantısı</h3>
              <p className="mt-0.5 text-xs text-zinc-500">
                Token oluşturmak için:{" "}
                <code className="font-mono">plumectl api token create --name=desktop --scopes=admin</code>
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-zinc-500">API URL</label>
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-500">Bearer Token</label>
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="plm_..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowConnect(false)}
                className="rounded-lg px-3 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                Vazgeç
              </button>
              <button
                onClick={saveConnection}
                className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
              >
                Kaydet & Bağlan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
