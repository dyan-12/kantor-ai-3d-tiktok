"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Link2,
  Loader2,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS } from "@/lib/gemini-models";
import type { SocialConnectionSummary, TikTokPublishMode } from "@/types/agency";

interface ApiSettingsModalProps {
  open: boolean;
  apiKey: string;
  model: string;
  pexelsKey: string;
  socialSummary: SocialConnectionSummary | null;
  onClose: () => void;
  onSave: (nextKey: string, nextModel: string, nextPexelsKey: string) => void;
  onSocialUpdated: (summary: SocialConnectionSummary) => void;
}

export function ApiSettingsModal({
  open,
  apiKey,
  model,
  pexelsKey,
  socialSummary,
  onClose,
  onSave,
  onSocialUpdated,
}: ApiSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<"gemini" | "social">("gemini");

  // Gemini & Pexels state
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState(model);
  const [draftPexelsKey, setDraftPexelsKey] = useState(pexelsKey);
  const [showKey, setShowKey] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiResult, setGeminiResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Social connections state
  const [tiktokMode, setTiktokMode] = useState<TikTokPublishMode>(
    socialSummary?.tiktokMode ?? "draft"
  );
  const [tiktokToken, setTiktokToken] = useState("");
  const [metaToken, setMetaToken] = useState("");
  const [igAccountId, setIgAccountId] = useState("");
  const [fbPageId, setFbPageId] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [savingSocial, setSavingSocial] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [socialFeedback, setSocialFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  if (!open) return null;

  async function handleTestGemini() {
    setTestingGemini(true);
    setGeminiResult(null);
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
        setGeminiResult({
          ok: false,
          message: data.error || "Gagal terhubung ke Google Gemini API.",
        });
      } else {
        setGeminiResult({
          ok: true,
          message: `Terhubung ke ${data.model} (balasan: ${data.reply})`,
        });
      }
    } catch {
      setGeminiResult({
        ok: false,
        message: "Kesalahan jaringan saat menguji API Gemini.",
      });
    } finally {
      setTestingGemini(false);
    }
  }

  function handleSaveGemini(e: React.FormEvent) {
    e.preventDefault();
    onSave(
      draftKey.trim(),
      draftModel.trim() || DEFAULT_GEMINI_MODEL,
      draftPexelsKey.trim()
    );
    onClose();
  }

  async function handleSaveSocial(
    e: React.FormEvent,
    clearFlags?: { clearTiktokToken?: boolean; clearMetaToken?: boolean }
  ) {
    e.preventDefault();
    setSavingSocial(true);
    setSocialFeedback(null);
    try {
      const res = await fetch("/api/social/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tiktokMode,
          ...(tiktokToken.trim() ? { tiktokAccessToken: tiktokToken.trim() } : {}),
          ...(clearFlags?.clearTiktokToken ? { clearTiktokToken: true } : {}),
          ...(metaToken.trim() ? { metaAccessToken: metaToken.trim() } : {}),
          ...(clearFlags?.clearMetaToken ? { clearMetaToken: true } : {}),
          ...(igAccountId.trim() ? { instagramAccountId: igAccountId.trim() } : {}),
          ...(fbPageId.trim() ? { facebookPageId: fbPageId.trim() } : {}),
          ...(webhookUrl.trim() ? { webhookUrl: webhookUrl.trim() } : {}),
        }),
      });
      const data = (await res.json()) as {
        summary?: SocialConnectionSummary;
        error?: string;
      };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || "Gagal menyimpan pengaturan sosmed.");
      }
      onSocialUpdated(data.summary);
      setTiktokToken("");
      setMetaToken("");
      setSocialFeedback({
        ok: true,
        message: "Koneksi TikTok, Instagram, Facebook & Webhook tersimpan!",
      });
    } catch (err) {
      setSocialFeedback({
        ok: false,
        message:
          err instanceof Error ? err.message : "Gagal menyimpan koneksi sosmed.",
      });
    } finally {
      setSavingSocial(false);
    }
  }

  async function handleTestWebhook() {
    setTestingWebhook(true);
    setSocialFeedback(null);
    try {
      const res = await fetch("/api/social/webhook/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ webhookUrl: webhookUrl.trim() || undefined }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      setSocialFeedback({
        ok: Boolean(res.ok && data.ok),
        message:
          data.message || data.error || "Gagal menguji koneksi Webhook.",
      });
    } catch {
      setSocialFeedback({
        ok: false,
        message: "Kesalahan jaringan saat menguji Webhook.",
      });
    } finally {
      setTestingWebhook(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 id="api-settings-title" className="text-base font-semibold">
                Pengaturan API &amp; Koneksi Sosmed
              </h2>
              <p className="text-xs text-slate-400">
                Atur Gemini AI serta koneksi resmi TikTok, Instagram, Facebook &amp; Webhook.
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

        {/* Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 bg-slate-950/60 px-5 py-2.5">
          <button
            type="button"
            onClick={() => setActiveTab("gemini")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === "gemini"
                ? "bg-sky-600 text-white"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Gemini AI</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("social")}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === "social"
                ? "bg-emerald-600 text-white"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            }`}
          >
            <Share2 className="h-3.5 w-3.5" />
            <span>TikTok, IG &amp; Facebook</span>
          </button>
        </div>

        <div className="overflow-y-auto p-5">
          {activeTab === "gemini" ? (
            <form onSubmit={handleSaveGemini} className="space-y-4">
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
                    {showKey ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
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

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="pexels-api-key-input"
                    className="block text-xs font-medium text-slate-300"
                  >
                    PEXELS_API_KEY (Gratis &mdash; Stok Video HD Otomatis)
                  </label>
                  <a
                    href="https://www.pexels.com/api/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300"
                  >
                    <span>Ambil Key Gratis</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <input
                  id="pexels-api-key-input"
                  name="pexelsApiKey"
                  autoComplete="off"
                  type="password"
                  value={draftPexelsKey}
                  onChange={(e) => setDraftPexelsKey(e.target.value)}
                  placeholder="Opsional — otomatis mencari video latar HD saat tanpa klip galeri"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
                <div className="flex items-center gap-2 font-medium text-slate-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Keamanan &amp; Mode Simulasi</span>
                </div>
                <p className="mt-1 leading-relaxed">
                  Jika API Key belum diisi, agensi tetap bisa dijalankan menggunakan
                  analisis terstruktur lokal agar Anda dapat meninjau alur 3D dan
                  gerbang persetujuan Owner.
                </p>
              </div>

              {geminiResult && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    geminiResult.ok
                      ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                      : "border-rose-500/40 bg-rose-950/40 text-rose-200"
                  }`}
                >
                  {geminiResult.message}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleTestGemini}
                  disabled={testingGemini}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
                >
                  {testingGemini ? (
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
                    Simpan Gemini
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={(e) => void handleSaveSocial(e)} className="space-y-4">
              {/* Safe Mode Note */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3 text-xs text-emerald-200">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Koneksi Resmi &amp; Aman (Tanpa Password Sosmed)</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-emerald-100/80">
                  Aplikasi ini memakai <strong>OAuth / Graph API Resmi</strong> serta{" "}
                  <strong>Paket Siap Upload Manual</strong>. Video hanya akan dikirim
                  setelah Anda menekan <em>Setujui &amp; Buka Kunci Publisher</em>.
                </p>
              </div>

              {/* Status Overview Pills */}
              <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
                {[
                  {
                    name: "TikTok",
                    ok: Boolean(socialSummary?.tiktokConnected),
                  },
                  {
                    name: "Instagram",
                    ok: Boolean(socialSummary?.instagramConnected),
                  },
                  {
                    name: "Facebook",
                    ok: Boolean(socialSummary?.facebookConnected),
                  },
                  {
                    name: "Webhook",
                    ok: Boolean(socialSummary?.webhookConnected),
                  },
                ].map((item) => (
                  <div
                    key={item.name}
                    className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${
                      item.ok
                        ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                        : "border-slate-800 bg-slate-950 text-slate-400"
                    }`}
                  >
                    <span className="font-medium">{item.name}</span>
                    <span className="text-[10px]">
                      {item.ok ? "Aktif" : "Manual"}
                    </span>
                  </div>
                ))}
              </div>

              {/* 1. TikTok Official Content Posting API */}
              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">
                    1. TikTok Content Posting API (Resmi)
                  </span>
                  <div className="flex items-center gap-2">
                    {socialSummary?.tiktokOAuthConfigured && (
                      <a
                        href="/api/social/tiktok/connect"
                        className="inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-pink-500"
                      >
                        <Link2 className="h-3 w-3" />
                        <span>Login OAuth TikTok</span>
                      </a>
                    )}
                    <a
                      href="https://developers.tiktok.com/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:underline"
                    >
                      <span>TikTok Dev</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="tiktok-mode-select"
                    className="mb-1 block text-[11px] text-slate-300"
                  >
                    Mode Pengiriman TikTok
                  </label>
                  <select
                    id="tiktok-mode-select"
                    value={tiktokMode}
                    onChange={(e) =>
                      setTiktokMode(e.target.value as TikTokPublishMode)
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                  >
                    <option value="draft">
                      Kirim ke Draft / Inbox TikTok (Paling Aman — Bisa Pilih Sound Viral)
                    </option>
                    <option value="direct">
                      Direct Post Publik (Butuh Izin App Direct Post TikTok)
                    </option>
                  </select>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <label htmlFor="tiktok-token-input" className="text-slate-300">
                      TikTok OAuth Access Token{" "}
                      {socialSummary?.tiktokConnected && (
                        <span className="text-emerald-400">(Sudah tersimpan)</span>
                      )}
                    </label>
                    {socialSummary?.tiktokConnected && (
                      <button
                        type="button"
                        onClick={(e) =>
                          void handleSaveSocial(e, { clearTiktokToken: true })
                        }
                        className="inline-flex items-center gap-1 text-[10px] text-rose-400 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Putus</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="tiktok-token-input"
                    type="password"
                    autoComplete="off"
                    value={tiktokToken}
                    onChange={(e) => setTiktokToken(e.target.value)}
                    placeholder={
                      socialSummary?.tiktokConnected
                        ? "Kosongkan jika tetap memakai token tersimpan"
                        : "act.xxxx... (dari TikTok OAuth atau TikTok Developer)"
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* 2. Instagram & Facebook (Meta Graph API) */}
              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">
                    2. Instagram Reels &amp; Facebook Page (Meta Graph API)
                  </span>
                  <a
                    href="https://developers.facebook.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-sky-400 hover:underline"
                  >
                    <span>Meta Developers</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px]">
                    <label htmlFor="meta-token-input" className="text-slate-300">
                      Meta Long-Lived Access Token{" "}
                      {socialSummary?.hasMetaToken && (
                        <span className="text-emerald-400">(Tersimpan)</span>
                      )}
                    </label>
                    {socialSummary?.hasMetaToken && (
                      <button
                        type="button"
                        onClick={(e) =>
                          void handleSaveSocial(e, { clearMetaToken: true })
                        }
                        className="inline-flex items-center gap-1 text-[10px] text-rose-400 hover:underline"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Putus</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="meta-token-input"
                    type="password"
                    autoComplete="off"
                    value={metaToken}
                    onChange={(e) => setMetaToken(e.target.value)}
                    placeholder={
                      socialSummary?.hasMetaToken
                        ? "Kosongkan jika tetap memakai token tersimpan"
                        : "EAAB... (izin instagram_content_publish & pages_manage_posts)"
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ig-id-input"
                      className="mb-1 block text-[11px] text-slate-300"
                    >
                      Instagram Business ID{" "}
                      {socialSummary?.instagramAccountIdMasked && (
                        <span className="font-mono text-emerald-400">
                          ({socialSummary.instagramAccountIdMasked})
                        </span>
                      )}
                    </label>
                    <input
                      id="ig-id-input"
                      type="text"
                      value={igAccountId}
                      onChange={(e) => setIgAccountId(e.target.value)}
                      placeholder="Contoh: 17841400..."
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="fb-page-id-input"
                      className="mb-1 block text-[11px] text-slate-300"
                    >
                      Facebook Page ID{" "}
                      {socialSummary?.facebookPageIdMasked && (
                        <span className="font-mono text-emerald-400">
                          ({socialSummary.facebookPageIdMasked})
                        </span>
                      )}
                    </label>
                    <input
                      id="fb-page-id-input"
                      type="text"
                      value={fbPageId}
                      onChange={(e) => setFbPageId(e.target.value)}
                      placeholder="Contoh: 10987654..."
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Webhook (n8n / Make / Zapier) */}
              <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                    <Globe className="h-3.5 w-3.5 text-cyan-400" />
                    <span>3. Webhook Otomatis (n8n / Make / Zapier)</span>
                  </span>
                  {socialSummary?.webhookUrlPreview && (
                    <span className="font-mono text-[10px] text-emerald-400">
                      {socialSummary.webhookUrlPreview}
                    </span>
                  )}
                </div>
                <div className="flex gap-2">
                  <input
                    id="social-webhook-input"
                    type="url"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="https://hook.eu2.make.com/..."
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={testingWebhook}
                    onClick={() => void handleTestWebhook()}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    {testingWebhook ? "Menguji..." : "Uji"}
                  </button>
                </div>
              </div>

              {socialFeedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    socialFeedback.ok
                      ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                      : "border-rose-500/40 bg-rose-950/40 text-rose-200"
                  }`}
                >
                  {socialFeedback.message}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={savingSocial}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
                >
                  {savingSocial && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Simpan Koneksi Sosmed</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
