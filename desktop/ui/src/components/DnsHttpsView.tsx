import { useState } from "react";
import { Globe, Lock, ShieldCheck, Trash2 } from "lucide-react";
import { DnsStatusData, plumeApi } from "../lib/api";

interface DnsHttpsViewProps {
  dns: DnsStatusData | null;
  certsText: string;
  apiConnected: boolean;
  onRefresh: () => void;
}

export function DnsHttpsView({ dns, certsText, apiConnected, onRefresh }: DnsHttpsViewProps) {
  const [tld, setTld] = useState(dns?.tld || "test");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const runAction = async (fn: () => Promise<unknown>, okMsg: string) => {
    if (!apiConnected) {
      setNotice("Local API bağlı değil — önce admin Bearer token ile bağlanın.");
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice(okMsg);
      onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">DNS &amp; HTTPS</h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Wildcard <code className="font-mono">*.{tld}</code> yerel DNS ve güvenilen yerel HTTPS Root CA yönetimi.
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left Card: Wildcard DNS */}
        <div className="space-y-4 rounded-xl border border-zinc-200/80 bg-white/75 p-5 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-sky-500" />
              <h2 className="text-sm font-semibold">Wildcard Local DNS</h2>
            </div>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                dns?.configured
                  ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                  : "bg-zinc-200/70 text-zinc-500 dark:bg-zinc-800"
              }`}
            >
              {dns?.configured ? `*.${dns.tld} Aktif` : "Kurulu Değil"}
            </span>
          </div>

          <p className="text-xs text-zinc-500">
            Her yeni proje için <code className="font-mono">/etc/hosts</code> düzenlemeden tüm <code className="font-mono">*.{tld}</code> alan adlarını <code className="font-mono">127.0.0.1</code> adresine yönlendirir.
          </p>

          <div className="flex items-center gap-2">
            <input
              value={tld}
              onChange={(e) => setTld(e.target.value)}
              placeholder="test"
              className="h-8 w-28 rounded-lg border border-zinc-300 bg-transparent px-3 font-mono text-xs dark:border-zinc-700"
            />
            <button
              disabled={busy}
              onClick={() => runAction(() => plumeApi.dnsInstall(tld), `*.${tld} wildcard DNS kuruldu.`)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              Kur / Güncelle
            </button>
            <button
              disabled={busy}
              onClick={() => runAction(() => plumeApi.dnsUninstall(tld), `*.${tld} wildcard DNS kaldırıldı.`)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-300 px-3 text-xs text-rose-500 hover:bg-rose-500/10 disabled:opacity-50 dark:border-zinc-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Kaldır
            </button>
          </div>

          {dns && (
            <div className="space-y-1 rounded-lg bg-zinc-100/70 p-3 font-mono text-[11px] text-zinc-600 dark:bg-zinc-800/50 dark:text-zinc-400">
              <div>OS: {dns.os}</div>
              <div className="truncate">dnsmasq: {dns.dnsmasq_conf}</div>
              <div className="truncate">resolver: {dns.resolver_file}</div>
            </div>
          )}
        </div>

        {/* Right Card: Trusted Local HTTPS CA */}
        <div className="space-y-4 rounded-xl border border-zinc-200/80 bg-white/75 p-5 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
              <h2 className="text-sm font-semibold">Trusted Local HTTPS CA</h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
              <Lock className="h-2.5 w-2.5" /> mkcert / Root CA
            </span>
          </div>

          <p className="text-xs text-zinc-500">
            macOS Keychain veya Linux CA trust store&apos;una Plume Local Root CA (veya <code className="font-mono">mkcert</code>) ekleyerek tarayıcı uyarılarını kaldırır.
          </p>

          <button
            disabled={busy}
            onClick={() => runAction(() => plumeApi.trustCa(), "Local Root CA trust store'a eklendi.")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Root CA&apos;ya Güven (Trust CA)
          </button>

          <pre className="max-h-40 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-[11px] text-zinc-300">
            {certsText || "Kayıtlı sertifikaları görmek için Local API'ye bağlanın."}
          </pre>
        </div>
      </div>
    </div>
  );
}
