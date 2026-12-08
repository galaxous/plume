import { Check, Copy, Cpu, Download, Layers, RefreshCw, Sparkles, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PhpExtRow, plumeApi, RuntimeItem } from "../lib/api";

interface RuntimesViewProps {
  runtimes: RuntimeItem[];
  loading: boolean;
  apiConnected?: boolean;
  onRefresh: () => void;
}

const KNOWN_PHP_VERSIONS = ["8.1", "8.2", "8.3", "8.4"];

export function RuntimesView({ runtimes, loading, apiConnected = false, onRefresh }: RuntimesViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [phpDefault, setPhpDefault] = useState<string>("");
  const [phpInstalled, setPhpInstalled] = useState<string[]>([]);
  const [phpLoading, setPhpLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [extRows, setExtRows] = useState<PhpExtRow[]>([]);
  const [extVisible, setExtVisible] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; message: string } | null>(null);

  const loadPhpState = useCallback(async () => {
    if (!apiConnected) return;
    setPhpLoading(true);
    try {
      const res = await plumeApi.listPhp();
      if (res.data) {
        setPhpDefault(res.data.default || "");
        setPhpInstalled(Array.isArray(res.data.installed) ? res.data.installed : []);
      }
    } catch {
      // ignore offline/transient errors; main header indicates API state
    } finally {
      setPhpLoading(false);
    }
  }, [apiConnected]);

  useEffect(() => {
    loadPhpState();
  }, [loadPhpState]);

  const versionMatrix = useMemo(() => {
    const merged = new Set<string>(KNOWN_PHP_VERSIONS);
    for (const v of phpInstalled) {
      if (v) merged.add(v);
    }
    if (phpDefault) merged.add(phpDefault);
    return Array.from(merged).sort();
  }, [phpInstalled, phpDefault]);

  const copyHint = (id: string, hint: string) => {
    navigator.clipboard?.writeText(hint);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleSetDefault = async (version: string) => {
    setBusyAction(`default:${version}`);
    setFeedback(null);
    try {
      await plumeApi.setPhpDefault(version);
      setFeedback({ kind: "ok", message: `Varsayılan PHP sürümü ${version} olarak ayarlandı.` });
      await loadPhpState();
      onRefresh();
    } catch (e) {
      setFeedback({ kind: "err", message: e instanceof Error ? e.message : "PHP varsayılanı değiştirilemedi." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleInstallPhp = async (version: string) => {
    setBusyAction(`install:${version}`);
    setFeedback(null);
    try {
      await plumeApi.installPhp(version);
      setFeedback({ kind: "ok", message: `PHP ${version} native matrise eklendi / kuruldu.` });
      await loadPhpState();
      onRefresh();
    } catch (e) {
      setFeedback({ kind: "err", message: e instanceof Error ? e.message : "PHP kurulumu başarısız." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleResolveExt = async () => {
    setBusyAction("ext:resolve");
    setFeedback(null);
    try {
      const res = await plumeApi.phpExtResolve("all");
      setExtRows(res.data?.rows || []);
      setExtVisible(true);
    } catch (e) {
      setFeedback({ kind: "err", message: e instanceof Error ? e.message : "Eklenti listesi alınamadı." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSyncExt = async () => {
    setBusyAction("ext:sync");
    setFeedback(null);
    try {
      await plumeApi.phpExtSync("all");
      setFeedback({ kind: "ok", message: "Tüm kurulu PHP sürümlerinin eklentileri senkronize edildi." });
      if (extVisible) {
        const res = await plumeApi.phpExtResolve("all");
        setExtRows(res.data?.rows || []);
      }
    } catch (e) {
      setFeedback({ kind: "err", message: e instanceof Error ? e.message : "Eklenti senkronizasyonu başarısız." });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Runtimes</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Sistemde kurulu çoklu dil çalışma zamanları ve interaktif PHP sürüm / eklenti yönetimi.
          </p>
        </div>
        <button
          onClick={() => {
            onRefresh();
            loadPhpState();
          }}
          disabled={loading || phpLoading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-3 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading || phpLoading ? "animate-spin" : ""}`} />
          Yeniden Tara
        </button>
      </div>

      {/* Interactive PHP Versions & Extensions Panel */}
      <section className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/70 pb-3 dark:border-zinc-800/70">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-emerald-500" />
            <div>
              <h2 className="text-sm font-semibold">PHP Sürümleri &amp; Eklentiler</h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Varsayılan sürüm:{" "}
                <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">
                  {phpDefault || (apiConnected ? "—" : "API çevrimdışı")}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleResolveExt}
              disabled={!apiConnected || busyAction !== null}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/80 px-2.5 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800/70 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-3 w-3" />
              {busyAction === "ext:resolve" ? "Çözümleniyor..." : "Eklentileri İncele"}
            </button>
            <button
              onClick={handleSyncExt}
              disabled={!apiConnected || busyAction !== null}
              className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-emerald-500 px-2.5 text-[11px] font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              <RefreshCw className={`h-3 w-3 ${busyAction === "ext:sync" ? "animate-spin" : ""}`} />
              {busyAction === "ext:sync" ? "Senkronize Ediliyor..." : "Eklentileri Senkronize Et"}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
              feedback.kind === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
            }`}
          >
            {feedback.message}
          </div>
        )}

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {versionMatrix.map((ver) => {
            const isInstalled = phpInstalled.includes(ver);
            const isDefault = phpDefault === ver;
            const settingDefault = busyAction === `default:${ver}`;
            const installing = busyAction === `install:${ver}`;

            return (
              <div
                key={ver}
                className={`flex flex-col justify-between rounded-lg border p-3 transition ${
                  isDefault
                    ? "border-emerald-500/40 bg-emerald-500/5"
                    : "border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold">PHP {ver}</span>
                  <div className="flex items-center gap-1">
                    {isDefault && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                        Varsayılan
                      </span>
                    )}
                    {isInstalled && !isDefault && (
                      <span className="rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-600 dark:text-sky-400">
                        Kurulu
                      </span>
                    )}
                    {!isInstalled && (
                      <span className="rounded-full bg-zinc-200/70 px-2 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800">
                        Kurulabilir
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  {!isInstalled ? (
                    <button
                      onClick={() => handleInstallPhp(ver)}
                      disabled={!apiConnected || busyAction !== null}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                    >
                      <Download className="h-3 w-3" />
                      {installing ? "Kuruluyor..." : "Kur"}
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSetDefault(ver)}
                      disabled={!apiConnected || isDefault || busyAction !== null}
                      className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
                    >
                      <Star className="h-3 w-3" />
                      {isDefault ? "Aktif Varsayılan" : settingDefault ? "Ayarlanıyor..." : "Varsayılan Yap"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {extVisible && (
          <div className="mt-4 rounded-lg border border-zinc-200/80 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200 dark:border-zinc-800">
            <div className="mb-2 flex items-center justify-between text-[10px] uppercase tracking-wider text-zinc-400">
              <span>Çözümlenmiş PHP Eklentileri (`plumectl php ext resolve`)</span>
              <button
                onClick={() => setExtVisible(false)}
                className="rounded px-1.5 py-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
              >
                Kapat
              </button>
            </div>
            {extRows.length === 0 ? (
              <div className="text-zinc-400">Eklenti satırı bulunamadı.</div>
            ) : (
              <div className="space-y-1.5">
                {extRows.map((row) => (
                  <div key={row.php} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                    <span className="w-16 shrink-0 font-semibold text-emerald-400">PHP {row.php}</span>
                    <span className="break-all text-zinc-300">{row.resolved}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {runtimes.map((rt) => (
          <div
            key={rt.id}
            className="flex flex-col justify-between rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className={`h-4 w-4 ${rt.installed ? "text-emerald-500" : "text-zinc-400"}`} />
                  <span className="text-sm font-semibold">{rt.name}</span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    rt.installed
                      ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "bg-zinc-200/70 text-zinc-500 dark:bg-zinc-800"
                  }`}
                >
                  {rt.installed ? "Kurulu" : "Eksik"}
                </span>
              </div>

              {rt.installed ? (
                <div className="mt-3 space-y-1">
                  <div className="truncate font-mono text-xs text-zinc-700 dark:text-zinc-200">
                    {rt.version}
                  </div>
                  <div className="truncate font-mono text-[11px] text-zinc-500" title={rt.path || ""}>
                    {rt.path}
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex items-center justify-between gap-2 rounded-lg bg-zinc-100/80 px-2.5 py-2 dark:bg-zinc-800/60">
                  <code className="truncate font-mono text-[11px] text-zinc-600 dark:text-zinc-300">
                    {rt.install_hint}
                  </code>
                  <button
                    onClick={() => copyHint(rt.id, rt.install_hint)}
                    className="shrink-0 rounded p-1 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                    title="Kurulum komutunu kopyala"
                  >
                    {copiedId === rt.id ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
