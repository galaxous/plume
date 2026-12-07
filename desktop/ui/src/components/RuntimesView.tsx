import { Check, Copy, Cpu, RefreshCw } from "lucide-react";
import { useState } from "react";
import { RuntimeItem } from "../lib/api";

interface RuntimesViewProps {
  runtimes: RuntimeItem[];
  loading: boolean;
  onRefresh: () => void;
}

export function RuntimesView({ runtimes, loading, onRefresh }: RuntimesViewProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyHint = (id: string, hint: string) => {
    navigator.clipboard?.writeText(hint);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Runtimes</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Sistemde kurulu çoklu dil çalışma zamanları (Rust, Node.js, Java, .NET, Go, Python, PHP).
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-3 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Yeniden Tara
        </button>
      </div>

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
