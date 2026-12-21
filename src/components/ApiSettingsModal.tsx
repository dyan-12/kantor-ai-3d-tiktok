"use client";

import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from "lucide-react";
import { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS } from "@/lib/gemini-models";

interface ApiSettingsModalProps {
  open: boolean;
  apiKey: string;
  model: string;
  onClose: () => void;
  onSave: (nextKey: string, nextModel: string) => void;
}

export function ApiSettingsModal({
  open,
  apiKey,
  model,
  onClose,
  onSave,
}: ApiSettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState(model);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (!open) return null;

  async function handleTestConnection() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/gemini/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          apiKey: draftKey.trim(),
          model: draftModel.trim(),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        model?: string;
        reply?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setTestResult({
          ok: false,
          message: data.error || "Gagal terhubung ke Google Gemini API.",
        });
      } else {
        setTestResult({
          ok: true,
          message: `Terhubung ke ${data.model} (balasan: ${data.reply})`,
        });
      }
    } catch {
      setTestResult({
        ok: false,
        message: "Kesalahan jaringan saat menguji API Gemini.",
      });
    } finally {
      setTesting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSave(draftKey.trim(), draftModel.trim() || DEFAULT_GEMINI_MODEL);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="api-settings-title" className="text-base font-semibold">
                Pengaturan API Gemini
              </h2>
              <p className="text-xs text-slate-400">
                Disimpan lokal di browser Anda dan dikirim aman via header request.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="Tutup pengaturan API"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="gemini-api-key-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              GEMINI_API_KEY
            </label>
            <div className="relative">
              <input
                id="gemini-api-key-input"
                name="geminiApiKey"
                autoComplete="off"
                type={showKey ? "text" : "password"}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                placeholder="AIzaSy... (kosongkan untuk memakai mode simulasi / env server)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-200"
                aria-label={showKey ? "Sembunyikan API Key" : "Tampilkan API Key"}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="gemini-model-select"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Model Gemini (Default: Gemini Hydrogen)
            </label>
            <select
              id="gemini-model-select"
              value={
                GEMINI_MODEL_OPTIONS.some((m) => m.id === draftModel)
                  ? draftModel
                  : "__custom__"
              }
              onChange={(e) => {
                if (e.target.value !== "__custom__") {
                  setDraftModel(e.target.value);
                }
              }}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              {GEMINI_MODEL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
              <option value="__custom__">Model Kustom...</option>
            </select>

            <input
              id="gemini-model-custom-input"
              name="geminiModelCustom"
              type="text"
              value={draftModel}
              onChange={(e) => setDraftModel(e.target.value)}
              placeholder={DEFAULT_GEMINI_MODEL}
              aria-label="ID Model Gemini"
              className="mt-2 w-full rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2 font-mono text-xs text-slate-300 focus:border-sky-500 focus:outline-none"
            />
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            <div className="flex items-center gap-2 font-medium text-slate-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>Keamanan & Mode Simulasi</span>
            </div>
            <p className="mt-1 leading-relaxed">
              Jika API Key belum diisi, agensi tetap bisa dijalankan menggunakan analisis
              terstruktur lokal agar Anda dapat meninjau alur 3D dan gerbang persetujuan Owner.
            </p>
          </div>

          {testResult && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                testResult.ok
                  ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                  : "border-rose-500/40 bg-rose-950/40 text-rose-200"
              }`}
            >
              {testResult.message}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
            >
              {testing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-sky-400" />
              )}
              <span>Uji Koneksi</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
