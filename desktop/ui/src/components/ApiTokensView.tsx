import { useState } from "react";
import { Check, Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { ApiTokenItem, getApiConfig, plumeApi } from "../lib/api";

interface ApiTokensViewProps {
  tokens: ApiTokenItem[];
  apiConnected: boolean;
  onRefresh: () => void;
}

const ALL_SCOPES = ["read", "services:write", "sites:write", "admin"] as const;

const ENDPOINTS = [
  { method: "GET", path: "/api/v1/health", scope: "public", desc: "Daemon sağlık & sürüm" },
  { method: "GET", path: "/api/v1/services", scope: "read", desc: "Tüm servis durumları (JSON)" },
  { method: "POST", path: "/api/v1/services/{name}/up", scope: "services:write", desc: "Servisi başlat" },
  { method: "POST", path: "/api/v1/services/{name}/down", scope: "services:write", desc: "Servisi durdur" },
  { method: "POST", path: "/api/v1/services/{name}/restart", scope: "services:write", desc: "Servisi yeniden başlat" },
  { method: "GET", path: "/api/v1/sites", scope: "read", desc: "Kayıtlı siteler" },
  { method: "POST", path: "/api/v1/sites", scope: "sites:write", desc: "Yeni site / reverse proxy ekle" },
  { method: "PUT", path: "/api/v1/sites/{id}", scope: "sites:write", desc: "Siteyi güncelle" },
  { method: "DELETE", path: "/api/v1/sites/{id}", scope: "sites:write", desc: "Siteyi kaldır" },
];

export function ApiTokensView({ tokens, apiConnected, onRefresh }: ApiTokensViewProps) {
  const { baseUrl } = getApiConfig();
  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["read", "services:write"]);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1800);
  };

  const handleCreate = async () => {
    if (!name.trim() || selectedScopes.length === 0) {
      setError("Token adı ve en az 1 yetki (scope) seçilmelidir.");
      return;
    }
    if (!apiConnected) {
      setError("Local API bağlı değil — admin token ile bağlanın veya CLI'dan oluşturun.");
      return;
    }
    setError(null);
    try {
      const res = await plumeApi.createToken(name.trim(), selectedScopes.join(","));
      if (res.data?.token) {
        setCreatedToken(res.data.token);
      }
      setName("");
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRevoke = async (id: string) => {
    if (!apiConnected) return;
    try {
      await plumeApi.revokeToken(id);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const sampleCurl = `curl -X POST ${baseUrl}/api/v1/services/redis/up \\\n  -H "Authorization: Bearer ${createdToken || "plm_YOUR_TOKEN"}"`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">API & Tokens</h1>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Aynı bilgisayardaki diğer servislerin <code className="font-mono">{baseUrl}</code> üzerinden Bearer token ile Plume'u kontrol etmesini yönetin.
        </p>
      </div>

      {/* Token Creator Card */}
      <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold">
          <KeyRound className="h-3.5 w-3.5 text-emerald-500" />
          Yeni Scope&apos;lu Bearer Token Oluştur
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="servis-adi (örn: ci-runner, my-app)"
            className="h-8 w-64 rounded-lg border border-zinc-300 bg-transparent px-3 font-mono text-xs dark:border-zinc-700"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {ALL_SCOPES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleScope(s)}
                className={`rounded-md border px-2 py-1 font-mono text-[11px] transition ${
                  selectedScopes.includes(s)
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "border-zinc-300 text-zinc-500 dark:border-zinc-700"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <button
            onClick={handleCreate}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-medium text-white hover:bg-emerald-600"
          >
            <Plus className="h-3.5 w-3.5" />
            Token Üret
          </button>
        </div>

        {error && <p className="mt-2 text-xs text-rose-500">{error}</p>}

        {createdToken && (
          <div className="mt-3 flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2">
            <div className="truncate font-mono text-xs text-emerald-700 dark:text-emerald-300">
              {createdToken}
            </div>
            <button
              onClick={() => copyText("tok", createdToken)}
              className="ml-2 inline-flex items-center gap-1 rounded bg-emerald-500 px-2 py-1 text-[11px] text-white"
            >
              {copied === "tok" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied === "tok" ? "Kopyalandı" : "Kopyala"}
            </button>
          </div>
        )}
      </div>

      {/* Token Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white/75 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-zinc-200/80 bg-zinc-100/60 text-[11px] uppercase text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="px-4 py-2.5">Ad</th>
              <th className="px-4 py-2.5">Scopes</th>
              <th className="px-4 py-2.5">Durum</th>
              <th className="px-4 py-2.5 text-right">Aksiyon</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200/60 dark:divide-zinc-800/60">
            {tokens.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-5 text-center text-zinc-500">
                  Kayıtlı token yok (veya CLI: <code className="font-mono">plumectl api token create --name=desktop --scopes=admin</code>)
                </td>
              </tr>
            ) : (
              tokens.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2.5 font-medium">{t.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-zinc-500">{t.scopes}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        t.active
                          ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                          : "bg-zinc-200 text-zinc-500 dark:bg-zinc-800"
                      }`}
                    >
                      {t.active ? "Aktif" : "İptal"}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {t.active && (
                      <button
                        onClick={() => handleRevoke(t.id)}
                        className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3 w-3" />
                        İptal Et
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Ready-to-copy curl + Endpoint Reference */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-zinc-200/80 bg-zinc-950 p-4 text-zinc-200 dark:border-zinc-800">
          <div className="mb-2 flex items-center justify-between text-xs text-zinc-400">
            <span>Örnek İstek (curl)</span>
            <button
              onClick={() => copyText("curl", sampleCurl)}
              className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-[11px] hover:bg-zinc-700"
            >
              {copied === "curl" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              Kopyala
            </button>
          </div>
          <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
            {sampleCurl}
          </pre>
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <div className="mb-2 text-xs font-semibold">REST API Endpoint Referansı (v1)</div>
          <div className="space-y-1.5 font-mono text-[11px]">
            {ENDPOINTS.map((ep) => (
              <div key={`${ep.method}-${ep.path}`} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 truncate">
                  <span className="w-12 rounded bg-zinc-200/70 px-1.5 py-0.5 text-center text-[10px] font-semibold dark:bg-zinc-800">
                    {ep.method}
                  </span>
                  <span className="truncate">{ep.path}</span>
                </div>
                <span className="shrink-0 text-[10px] text-zinc-500">{ep.scope}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
