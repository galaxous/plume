import { RefreshCw, Settings, ShieldCheck, ShieldOff, Stethoscope } from "lucide-react";
import { useEffect, useState } from "react";
import { getApiConfig, plumeApi, setApiConfig, type TrustStatusData } from "../lib/api";

interface DoctorSettingsViewProps {
  mode: "doctor" | "settings";
  apiConnected: boolean;
  onRefresh: () => void;
}

export function DoctorSettingsView({ mode, apiConnected, onRefresh }: DoctorSettingsViewProps) {
  const [doctorOut, setDoctorOut] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [url, setUrl] = useState(getApiConfig().baseUrl);
  const [token, setToken] = useState(getApiConfig().token);
  const [saved, setSaved] = useState(false);
  const [trust, setTrust] = useState<TrustStatusData | null>(null);
  const [trustBusy, setTrustBusy] = useState(false);
  const [trustMsg, setTrustMsg] = useState<string>("");

  const loadTrust = async () => {
    if (!apiConnected) return;
    try {
      const res = await plumeApi.trustStatus();
      if (res.data) setTrust(res.data);
    } catch {
      /* ignore when token lacks scope or offline */
    }
  };

  useEffect(() => {
    if (mode === "settings" && apiConnected) {
      loadTrust();
    }
  }, [mode, apiConnected]);

  const handleEnableTrust = async () => {
    setTrustBusy(true);
    setTrustMsg("");
    try {
      await plumeApi.trustInstall();
      setTrustMsg("Sistem yetkileri etkinleştirildi — nginx/DNS şifresiz yenilenebilir ✓");
      await loadTrust();
    } catch (err) {
      setTrustMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setTrustBusy(false);
    }
  };

  const handleRemoveTrust = async () => {
    setTrustBusy(true);
    setTrustMsg("");
    try {
      await plumeApi.trustRemove();
      setTrustMsg("Sistem yetki kuralı kaldırıldı.");
      await loadTrust();
    } catch (err) {
      setTrustMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setTrustBusy(false);
    }
  };

  const runDoctor = async () => {
    if (!apiConnected) {
      setDoctorOut("Local API bağlı değil — önce Settings veya üst çubuktan bağlanın.");
      return;
    }
    setRunning(true);
    try {
      const res = await plumeApi.doctorCheck();
      setDoctorOut(res.stdout || res.stderr || "Doctor check tamamlandı.");
    } catch (err) {
      setDoctorOut(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  };

  if (mode === "doctor") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Doctor</h1>
            <p className="text-xs text-zinc-500">Sistem, portlar, servisler ve ortam tanılama çıktısı.</p>
          </div>
          <button
            onClick={runDoctor}
            disabled={running}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-500 px-3 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
            Doctor Çalıştır
          </button>
        </div>

        <div className="rounded-xl border border-zinc-200/80 bg-zinc-950 p-4 dark:border-zinc-800">
          <div className="mb-2 flex items-center gap-2 text-xs text-zinc-400">
            <Stethoscope className="h-3.5 w-3.5 text-emerald-400" />
            <span>plumectl doctor check</span>
          </div>
          <pre className="max-h-96 overflow-auto font-mono text-xs leading-relaxed text-zinc-200">
            {doctorOut || "Tanılama başlatmak için 'Doctor Çalıştır' butonuna tıklayın."}
          </pre>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <p className="text-xs text-zinc-500">Local Plume API bağlantı adresi ve Bearer token ayarları.</p>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200/80 bg-white/75 p-5 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Settings className="h-3.5 w-3.5 text-emerald-500" />
          Local API Bağlantısı
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500">API Base URL</label>
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-zinc-500">Bearer Token</label>
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="plm_..."
            className="mt-1 w-full rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 font-mono text-xs dark:border-zinc-700"
          />
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs text-emerald-500">{saved ? "Kaydedildi ve yenilendi ✓" : ""}</span>
          <button
            onClick={() => {
              setApiConfig(url, token);
              setSaved(true);
              onRefresh();
              setTimeout(() => setSaved(false), 2000);
            }}
            className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600"
          >
            Kaydet
          </button>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-zinc-200/80 bg-white/75 p-5 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-900/60">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold">
            {trust?.passwordless_ready ? (
              <ShieldCheck className="h-4 w-4 text-emerald-500" />
            ) : (
              <ShieldOff className="h-4 w-4 text-amber-500" />
            )}
            Sistem Yetkileri (Passwordless Web/DNS Reload)
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
              trust?.passwordless_ready
                ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                : "bg-amber-500/15 text-amber-600 dark:text-amber-400"
            }`}
          >
            {trust?.passwordless_ready ? "Aktif" : "Kurulu Değil"}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-zinc-500">
          Port 80/443 <code className="font-mono">nginx</code> ve <code className="font-mono">dnsmasq</code> yenilemelerinin
          her seferinde <code className="font-mono">sudo</code> şifresi istemeden çalışması için dar kapsamlı{" "}
          <code className="font-mono">{trust?.sudoers_file || "/etc/sudoers.d/plume"}</code> kuralını tek seferde kurar.
        </p>

        {trustMsg && <p className="text-xs text-emerald-500">{trustMsg}</p>}

        <div className="flex items-center gap-2 pt-1">
          <button
            onClick={handleEnableTrust}
            disabled={!apiConnected || trustBusy}
            className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-600 disabled:opacity-50"
          >
            {trustBusy ? "İşleniyor..." : "Yetkileri Etkinleştir (Touch ID / Admin)"}
          </button>
          {trust?.installed && (
            <button
              onClick={handleRemoveTrust}
              disabled={!apiConnected || trustBusy}
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Yetkiyi Kaldır
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
