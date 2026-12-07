import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  FileCode2,
  FileSliders,
  Plus,
  RefreshCw,
  Save,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { plumeApi, type BackupItem, type GlobalConfigData } from "../lib/api";

interface ConfigBackupsViewProps {
  apiConnected: boolean;
  onRefresh: () => void;
}

const NATIVE_FORM_FIELDS: {
  key: string;
  label: string;
  desc: string;
  kind: "select" | "text";
  options?: string[];
  placeholder?: string;
}[] = [
  {
    key: "PLUME_PHP_DEFAULT_VERSION",
    label: "Varsayılan PHP Sürümü",
    desc: "CLI shims ve yeni siteler için birincil native PHP",
    kind: "select",
    options: ["8.4", "8.3", "8.2", "8.1"],
  },
  {
    key: "PLUME_WEB_SERVER_DRIVER",
    label: "Native Web Sunucusu",
    desc: "Yerel siteleri sunan varsayılan web sürücüsü",
    kind: "select",
    options: ["nginx", "caddy", "apache2"],
  },
  {
    key: "PLUME_WEB_PORT",
    label: "HTTP Dinleme Portu",
    desc: "Standart: 80 (plumectl trust ile şifresiz reload)",
    kind: "text",
    placeholder: "80",
  },
  {
    key: "PLUME_NATIVE_HOST_PROVISION",
    label: "Gerçek Host Paket Yönetimi",
    desc: "Servisleri brew/apt/dnf ile gerçek sistemde yönet",
    kind: "select",
    options: ["true", "false"],
  },
  {
    key: "PLUME_MARIADB_PORT",
    label: "MariaDB Portu",
    desc: "Yerel MariaDB TCP portu",
    kind: "text",
    placeholder: "3306",
  },
  {
    key: "PLUME_POSTGRES_PORT",
    label: "PostgreSQL Portu",
    desc: "Yerel PostgreSQL TCP portu",
    kind: "text",
    placeholder: "5432",
  },
  {
    key: "PLUME_REDIS_PORT",
    label: "Redis Portu",
    desc: "Yerel Redis TCP portu",
    kind: "text",
    placeholder: "6379",
  },
  {
    key: "PLUME_MAILPIT_PORT",
    label: "Mailpit Web UI Portu",
    desc: "Yerel e-posta yakalama arayüzü",
    kind: "text",
    placeholder: "8025",
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ConfigBackupsView({ apiConnected, onRefresh }: ConfigBackupsViewProps) {
  const [tab, setTab] = useState<"visual" | "dotenv" | "manifest">("visual");
  const [cfg, setCfg] = useState<GlobalConfigData | null>(null);
  const [kvMap, setKvMap] = useState<Record<string, string>>({});
  const [manifestDraft, setManifestDraft] = useState("");
  const [envQuery, setEnvQuery] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newVal, setNewVal] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Hybrid Option D: Right Slide-Over Backup Drawer
  const [showBackups, setShowBackups] = useState(false);
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [backupsDir, setBackupsDir] = useState("");
  const [backupScope, setBackupScope] = useState<"all" | "config" | "db">("all");
  const [backupName, setBackupName] = useState("");
  const [backupBusy, setBackupBusy] = useState<string | null>(null);
  const [backupOut, setBackupOut] = useState<string>("");

  const notify = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadConfig = useCallback(async () => {
    if (!apiConnected) return;
    setLoading(true);
    try {
      const res = await plumeApi.getGlobalConfig();
      if (res.data) {
        setCfg(res.data);
        setManifestDraft(res.data.manifest_raw || "");
        const map: Record<string, string> = {};
        for (const e of res.data.entries || []) {
          map[e.key] = e.value;
        }
        setKvMap(map);
      }
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [apiConnected]);

  const loadBackups = useCallback(async () => {
    if (!apiConnected) return;
    try {
      const res = await plumeApi.listBackups();
      if (res.data) {
        setBackups(res.data.backups || []);
        setBackupsDir(res.data.backups_dir || "");
      }
    } catch {
      /* ignore */
    }
  }, [apiConnected]);

  useEffect(() => {
    loadConfig();
    loadBackups();
  }, [loadConfig, loadBackups]);

  const handleSaveEnv = async () => {
    if (!apiConnected) return;
    setSaving(true);
    try {
      await plumeApi.putGlobalEnv({ updates: kvMap });
      notify("ok", "Global native ayarlar (~/.config/plume/.env) kaydedildi.");
      onRefresh();
      await loadConfig();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAddEnvRow = () => {
    const k = newKey.trim().toUpperCase();
    if (!k || !/^[A-Z0-9_]+$/.test(k)) {
      notify("err", "Geçerli bir ENV anahtarı girin (örn. PLUME_CUSTOM_PORT).");
      return;
    }
    setKvMap((prev) => ({ ...prev, [k]: newVal }));
    setNewKey("");
    setNewVal("");
  };

  const handleSaveManifest = async () => {
    if (!apiConnected) return;
    setSaving(true);
    try {
      await plumeApi.putGlobalManifest(manifestDraft);
      notify("ok", "services.yml manifesti kaydedildi.");
      onRefresh();
      await loadConfig();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCreateBackup = async () => {
    if (!apiConnected) return;
    setBackupBusy("create");
    setBackupOut("");
    try {
      const res = await plumeApi.createBackup(backupScope, backupName.trim() || undefined);
      setBackupOut(res.stdout || res.stderr || "Yedek oluşturuldu.");
      setBackupName("");
      await loadBackups();
    } catch (err) {
      setBackupOut(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestore = async (id: string, dryRun: boolean) => {
    if (!apiConnected) return;
    setBackupBusy(`${id}-${dryRun ? "dry" : "real"}`);
    setBackupOut("");
    try {
      const res = await plumeApi.restoreBackup(id, dryRun);
      setBackupOut(res.stdout || res.stderr || (dryRun ? "Dry-run tamamlandı." : "Yedek geri yüklendi."));
      if (!dryRun) {
        onRefresh();
        await loadConfig();
      }
    } catch (err) {
      setBackupOut(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(null);
    }
  };

  const sortedKeys = Object.keys(kvMap)
    .filter((k) => !envQuery.trim() || k.toLowerCase().includes(envQuery.trim().toLowerCase()))
    .sort();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Native Config & Backups</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Global native Plume ayarlarını görsel kartlarla veya dinamik <code>.env</code> / <code>services.yml</code> editörüyle yönetin.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setShowBackups(true);
              loadBackups();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Archive className="h-3.5 w-3.5" />
            Yedekler ({backups.length})
          </button>
          <button
            onClick={loadConfig}
            disabled={loading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-white/70 px-3 text-xs font-medium transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Yenile
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 border-b border-zinc-200 pb-2 dark:border-zinc-800">
        <button
          onClick={() => setTab("visual")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "visual"
              ? "bg-emerald-500 text-white"
              : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Görsel Native Ayarlar
        </button>
        <button
          onClick={() => setTab("dotenv")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "dotenv"
              ? "bg-emerald-500 text-white"
              : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          <FileSliders className="h-3.5 w-3.5" />
          Dinamik Global .env ({Object.keys(kvMap).length})
        </button>
        <button
          onClick={() => setTab("manifest")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "manifest"
              ? "bg-emerald-500 text-white"
              : "text-zinc-600 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"
          }`}
        >
          <FileCode2 className="h-3.5 w-3.5" />
          services.yml Manifest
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

      {/* TAB 1: VISUAL FORM CARDS (Option D) */}
      {tab === "visual" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {NATIVE_FORM_FIELDS.map((f) => (
              <div
                key={f.key}
                className="rounded-xl border border-zinc-200/80 bg-white/75 p-4 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold">{f.label}</label>
                  <span className="font-mono text-[10px] text-zinc-400">{f.key}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-500">{f.desc}</p>
                {f.kind === "select" ? (
                  <select
                    value={kvMap[f.key] ?? f.options?.[0] ?? ""}
                    onChange={(e) => setKvMap((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className="mt-2.5 w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    {(f.options || []).map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={kvMap[f.key] ?? ""}
                    onChange={(e) => setKvMap((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="mt-2.5 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSaveEnv}
              disabled={saving || !apiConnected}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Kaydediliyor..." : "Native Ayarları Kaydet"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: DYNAMIC KEY-VALUE .ENV TABLE (Option A) */}
      {tab === "dotenv" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-400" />
              <input
                value={envQuery}
                onChange={(e) => setEnvQuery(e.target.value)}
                placeholder="Değişken ara (örn. REDIS)..."
                className="h-8 w-64 rounded-lg border border-zinc-200/80 bg-white/70 pl-8 pr-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900/70"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="YENİ_ANAHTAR"
                className="h-8 w-40 rounded-lg border border-zinc-300 bg-transparent px-2.5 font-mono text-xs dark:border-zinc-700"
              />
              <input
                value={newVal}
                onChange={(e) => setNewVal(e.target.value)}
                placeholder="değer"
                className="h-8 w-36 rounded-lg border border-zinc-300 bg-transparent px-2.5 font-mono text-xs dark:border-zinc-700"
              />
              <button
                onClick={handleAddEnvRow}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-300 px-2.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Plus className="h-3.5 w-3.5" /> Ekle
              </button>
              <button
                onClick={handleSaveEnv}
                disabled={saving || !apiConnected}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" /> Kaydet
              </button>
            </div>
          </div>

          {cfg?.env_path && (
            <p className="font-mono text-[10px] text-zinc-400">{cfg.env_path}</p>
          )}

          <div className="max-h-[460px] divide-y divide-zinc-200/70 overflow-y-auto rounded-xl border border-zinc-200/80 bg-white/75 dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900/60">
            {sortedKeys.map((k) => (
              <div key={k} className="grid grid-cols-12 items-center gap-2 px-3.5 py-2">
                <span className="col-span-5 truncate font-mono text-xs text-zinc-600 dark:text-zinc-300">
                  {k}
                </span>
                <input
                  value={kvMap[k] ?? ""}
                  onChange={(e) => setKvMap((prev) => ({ ...prev, [k]: e.target.value }))}
                  className="col-span-7 rounded-md border border-zinc-200 bg-transparent px-2.5 py-1 font-mono text-xs focus:border-emerald-500 focus:outline-none dark:border-zinc-700"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SERVICES.YML MANIFEST */}
      {tab === "manifest" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[11px] text-zinc-500">{cfg?.manifest_path || "~/.config/plume/services.yml"}</p>
            <button
              onClick={handleSaveManifest}
              disabled={saving || !apiConnected}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Kaydediliyor..." : "services.yml Kaydet"}
            </button>
          </div>
          <textarea
            value={manifestDraft}
            onChange={(e) => setManifestDraft(e.target.value)}
            rows={20}
            className="w-full rounded-xl border border-zinc-300 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-100 focus:border-emerald-500 focus:outline-none dark:border-zinc-800"
          />
        </div>
      )}

      {/* HYBRID OPTION D: RIGHT SLIDE-OVER BACKUP DRAWER */}
      {showBackups && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
          onClick={() => setShowBackups(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-zinc-200/80 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-zinc-800 dark:bg-zinc-950/95"
          >
            <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
              <div>
                <div className="flex items-center gap-2">
                  <Archive className="h-4 w-4 text-emerald-500" />
                  <h2 className="text-sm font-semibold">Yedekleme & Geri Yükleme</h2>
                </div>
                {backupsDir && (
                  <p className="mt-0.5 truncate font-mono text-[10px] text-zinc-500">{backupsDir}</p>
                )}
              </div>
              <button
                onClick={() => setShowBackups(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Create Backup Card */}
              <div className="space-y-3 rounded-xl border border-zinc-200/80 p-3.5 dark:border-zinc-800">
                <div className="text-xs font-semibold">Yeni Yedek Arşivi Oluştur</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["all", "config", "db"] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setBackupScope(sc)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        backupScope === sc
                          ? "border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                      }`}
                    >
                      {sc === "all" ? "Tümü (all)" : sc === "config" ? "Config" : "State DB"}
                    </button>
                  ))}
                </div>
                <input
                  value={backupName}
                  onChange={(e) => setBackupName(e.target.value)}
                  placeholder="Opsiyonel etiket (örn. pre-upgrade)"
                  className="w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
                />
                <button
                  onClick={handleCreateBackup}
                  disabled={!apiConnected || backupBusy !== null}
                  className="w-full rounded-lg bg-emerald-500 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
                >
                  {backupBusy === "create" ? "Oluşturuluyor..." : "Tek-Tık Yedek Al"}
                </button>
              </div>

              {backupOut && (
                <pre className="max-h-36 overflow-auto rounded-lg bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200">
                  {backupOut}
                </pre>
              )}

              {/* Backups List */}
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Kayıtlı Arşivler ({backups.length})
                </div>
                {backups.length === 0 ? (
                  <p className="text-xs text-zinc-500">Henüz oluşturulmuş yedek arşivi yok.</p>
                ) : (
                  <div className="space-y-2">
                    {backups.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-xl border border-zinc-200/80 p-3 dark:border-zinc-800"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono text-xs font-medium">{b.filename}</span>
                          <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                            {formatBytes(b.size_bytes)}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleRestore(b.filename, true)}
                            disabled={backupBusy !== null}
                            className="rounded-md border border-zinc-300 px-2.5 py-1 text-[11px] font-medium hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                          >
                            Dry-Run
                          </button>
                          <button
                            onClick={() => handleRestore(b.filename, false)}
                            disabled={backupBusy !== null}
                            className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-amber-600 disabled:opacity-50"
                          >
                            <ArchiveRestore className="h-3 w-3" /> Geri Yükle
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
