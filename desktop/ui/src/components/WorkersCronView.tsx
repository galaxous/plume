import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CalendarClock,
  FolderGit2,
  Play,
  PlusCircle,
  RefreshCw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { plumeApi, sitePrimaryDomain, type SiteItem } from "../lib/api";

interface WorkersCronViewProps {
  sites: SiteItem[];
  apiConnected: boolean;
  onRefresh: () => void;
}

export function WorkersCronView({ sites, apiConnected, onRefresh }: WorkersCronViewProps) {
  const defaultPath = sites[0]?.path || "";
  const [projectPath, setProjectPath] = useState<string>(defaultPath);
  const [tab, setTab] = useState<"queue" | "schedule">("queue");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [queueStatusOut, setQueueStatusOut] = useState<string>("");
  const [queueFailedOut, setQueueFailedOut] = useState<string>("");
  const [scheduleStatusOut, setScheduleStatusOut] = useState<string>("");
  const [scheduleListOut, setScheduleListOut] = useState<string>("");
  const [runOutput, setRunOutput] = useState<string>("");

  useEffect(() => {
    if (!projectPath && sites.length > 0 && sites[0].path) {
      setProjectPath(sites[0].path);
    }
  }, [sites, projectPath]);

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadTab = useCallback(async () => {
    if (!apiConnected) return;
    setLoading(true);
    const p = projectPath.trim() || undefined;
    try {
      if (tab === "queue") {
        const [qStat, qFail] = await Promise.allSettled([
          plumeApi.queueStatus(p),
          plumeApi.queueFailed(p),
        ]);
        if (qStat.status === "fulfilled") {
          setQueueStatusOut(qStat.value.stdout || qStat.value.stderr || "(çıktı boş)");
        } else {
          setQueueStatusOut(String(qStat.reason));
        }
        if (qFail.status === "fulfilled") {
          setQueueFailedOut(qFail.value.stdout || qFail.value.stderr || "(başarısız iş yok)");
        } else {
          setQueueFailedOut(String(qFail.reason));
        }
      } else {
        const [sStat, sList] = await Promise.allSettled([
          plumeApi.scheduleStatus(p),
          plumeApi.scheduleList(p),
        ]);
        if (sStat.status === "fulfilled") {
          setScheduleStatusOut(sStat.value.stdout || sStat.value.stderr || "(çıktı boş)");
        } else {
          setScheduleStatusOut(String(sStat.reason));
        }
        if (sList.status === "fulfilled") {
          setScheduleListOut(sList.value.stdout || sList.value.stderr || "(kayıtlı görev yok)");
        } else {
          setScheduleListOut(String(sList.reason));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [apiConnected, projectPath, tab]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const handleRestartHorizon = async () => {
    if (!apiConnected) return;
    setBusy("horizon");
    try {
      await plumeApi.serviceAction("horizon", "restart");
      notify("ok", "Horizon yeniden başlatıldı.");
      onRefresh();
      await loadTab();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  const handleRunScheduleOnce = async () => {
    if (!apiConnected) return;
    setBusy("run");
    setRunOutput("");
    try {
      const res = await plumeApi.scheduleRunOnce(projectPath.trim() || undefined);
      setRunOutput(res.stdout || res.stderr || "schedule:run tamamlandı.");
      notify("ok", "schedule:run başarıyla çalıştırıldı.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setRunOutput(msg);
      notify("err", msg);
    } finally {
      setBusy(null);
    }
  };

  const handleCronToggle = async (remove: boolean) => {
    if (!apiConnected) return;
    setBusy(remove ? "cron-rm" : "cron-add");
    try {
      const res = await plumeApi.scheduleCronToggle(projectPath.trim() || undefined, remove);
      notify(
        "ok",
        res.stdout?.trim() ||
          (remove ? "User crontab satırı kaldırıldı." : "User crontab satırı kuruldu.")
      );
      await loadTab();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Workers & Cron</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Horizon / Queue worker durumunu, başarısız job'ları ve zamanlanmış görevleri (cron) tek merkezden yönetin.
          </p>
        </div>

        <button
          onClick={loadTab}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-3 text-xs font-medium transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Yenile
        </button>
      </div>

      {/* Project Selector Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200/80 bg-white/75 p-3.5 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
          <FolderGit2 className="h-4 w-4 text-emerald-500" />
          Hedef Proje:
        </div>

        {sites.length > 0 && (
          <select
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
            className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
          >
            {sites.map((s) => (
              <option key={s.id} value={s.path}>
                {sitePrimaryDomain(s)} ({s.path})
              </option>
            ))}
          </select>
        )}

        <input
          value={projectPath}
          onChange={(e) => setProjectPath(e.target.value)}
          placeholder="/Users/oguzhan/Projects.noSync/myapp"
          className="h-8 min-w-[240px] flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
        />
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-zinc-200 pb-2 dark:border-zinc-800">
        <button
          onClick={() => setTab("queue")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "queue"
              ? "bg-emerald-500 text-white"
              : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          <Activity className="h-3.5 w-3.5" />
          Queue & Horizon
        </button>
        <button
          onClick={() => setTab("schedule")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "schedule"
              ? "bg-emerald-500 text-white"
              : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          Scheduler (Cron)
        </button>
      </div>

      {toast && (
        <div
          className={`rounded-lg border px-3.5 py-2 text-xs ${
            toast.kind === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
        >
          {toast.text}
        </div>
      )}

      {tab === "queue" ? (
        <div className="space-y-4">
          {/* Queue / Horizon Status */}
          <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Horizon & Supervisor Durumu</h2>
                <p className="text-[11px] text-zinc-500">plumectl queue status</p>
              </div>
              <button
                onClick={handleRestartHorizon}
                disabled={!apiConnected || busy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                <RotateCw className={`h-3.5 w-3.5 ${busy === "horizon" ? "animate-spin" : ""}`} />
                Horizon Restart
              </button>
            </div>
            <pre className="max-h-56 overflow-auto rounded-lg bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
              {loading ? "Yükleniyor..." : queueStatusOut || "Durum bilgisi için Yenile'ye tıklayın."}
            </pre>
          </div>

          {/* Failed Jobs */}
          <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
            <div className="mb-3">
              <h2 className="text-sm font-semibold">Başarısız İşler (Failed Jobs)</h2>
              <p className="text-[11px] text-zinc-500">plumectl queue list (php artisan queue:failed)</p>
            </div>
            <pre className="max-h-72 overflow-auto rounded-lg bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
              {loading ? "Yükleniyor..." : queueFailedOut || "Başarısız iş bulunamadı."}
            </pre>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Scheduler Actions & Status */}
          <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Scheduler & User Crontab Durumu</h2>
                <p className="text-[11px] text-zinc-500">plumectl schedule status</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleRunScheduleOnce}
                  disabled={!apiConnected || busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  <Play className="h-3.5 w-3.5" />
                  {busy === "run" ? "Çalışıyor..." : "Şimdi Çalıştır (run-once)"}
                </button>
                <button
                  onClick={() => handleCronToggle(false)}
                  disabled={!apiConnected || busy !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  <PlusCircle className="h-3.5 w-3.5 text-emerald-500" />
                  Crontab Kur
                </button>
                <button
                  onClick={() => handleCronToggle(true)}
                  disabled={!apiConnected || busy !== null}
                  className="inline-flex items-center gap-1 rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/10 disabled:opacity-50 dark:border-zinc-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Crontab Kaldır
                </button>
              </div>
            </div>
            <pre className="max-h-48 overflow-auto rounded-lg bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
              {loading ? "Yükleniyor..." : scheduleStatusOut || "Durum bilgisi yüklenmedi."}
            </pre>
          </div>

          {runOutput && (
            <div className="rounded-xl border border-emerald-500/30 bg-zinc-950 p-4">
              <div className="mb-1.5 text-xs font-semibold text-emerald-400">
                Son Çalıştırma Çıktısı (schedule:run)
              </div>
              <pre className="max-h-48 overflow-auto font-mono text-xs leading-relaxed text-zinc-200">
                {runOutput}
              </pre>
            </div>
          )}

          {/* Schedule List */}
          <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
            <div className="mb-3">
              <h2 className="text-sm font-semibold">Zamanlanmış Görevler (schedule:list)</h2>
              <p className="text-[11px] text-zinc-500">plumectl schedule list</p>
            </div>
            <pre className="max-h-72 overflow-auto rounded-lg bg-zinc-950 p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
              {loading ? "Yükleniyor..." : scheduleListOut || "Kayıtlı görev yok."}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
