"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Film,
  Lightbulb,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Scissors,
  Send,
  Share2,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import type {
  ProjectStatus,
  SocialConnectionSummary,
  SocialPlatformId,
  VideoProjectRecord,
} from "@/types/agency";

interface ApprovalReportPanelProps {
  project: VideoProjectRecord;
  busyStage: string | null;
  readOnly?: boolean;
  socialSummary?: SocialConnectionSummary | null;
  onSelectIdea: (projectId: string, ideaId: string) => Promise<void>;
  onRegenerateIdeas: (projectId: string) => Promise<void>;
  onApproveScript: (
    projectId: string,
    payload: {
      action: "approve" | "revise";
      hook?: string;
      cta?: string;
      caption?: string;
      hashtags?: string;
      revisionNotes?: string;
    }
  ) => Promise<void>;
  onSaveMetadata: (
    projectId: string,
    payload: { caption: string; hashtags: string }
  ) => Promise<void>;
  onApproveAndUnlock: (
    projectId: string,
    platforms: SocialPlatformId[]
  ) => Promise<void>;
  onRequestRevision: (projectId: string, notes: string) => Promise<void>;
  onRunPipeline: (projectId: string, fromEditorOnly?: boolean) => Promise<void>;
}

const STATUS_BADGE_MAP: Record<
  ProjectStatus,
  { label: string; className: string }
> = {
  ANALYZING: {
    label: "RISET & ANALISIS",
    className: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  IDEA_REVIEW: {
    label: "PILIH IDE (QC)",
    className: "border-cyan-500/50 bg-cyan-500/15 text-cyan-200",
  },
  SCRIPTING: {
    label: "PENULISAN NASKAH",
    className: "border-indigo-500/40 bg-indigo-500/15 text-indigo-300",
  },
  SCRIPT_REVIEW: {
    label: "SETUJUI NASKAH",
    className: "border-violet-500/50 bg-violet-500/15 text-violet-200",
  },
  EDITING: {
    label: "PRODUKSI TIM L2/L3",
    className: "border-indigo-500/40 bg-indigo-500/15 text-indigo-300",
  },
  PENDING_APPROVAL: {
    label: "PENDING_APPROVAL",
    className: "border-amber-500/50 bg-amber-500/15 text-amber-300",
  },
  REVISION: {
    label: "REVISION",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
  APPROVED: {
    label: "APPROVED",
    className: "border-emerald-500/50 bg-emerald-500/15 text-emerald-300",
  },
  PUBLISHED: {
    label: "PUBLISHED",
    className: "border-emerald-400/60 bg-emerald-500/20 text-emerald-200",
  },
};

export function ApprovalReportPanel({
  project,
  busyStage,
  readOnly = false,
  socialSummary = null,
  onSelectIdea,
  onRegenerateIdeas,
  onApproveScript,
  onSaveMetadata,
  onApproveAndUnlock,
  onRequestRevision,
  onRunPipeline,
}: ApprovalReportPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fullScript = project.geminiAnalysis?.fullScript;

  const [hookDraft, setHookDraft] = useState(fullScript?.hook ?? "");
  const [ctaDraft, setCtaDraft] = useState(fullScript?.cta ?? "");
  const [caption, setCaption] = useState(project.caption);
  const [hashtags, setHashtags] = useState(project.hashtags);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSavedFeedback, setMetaSavedFeedback] = useState<string | null>(null);

  const [showRevisionBox, setShowRevisionBox] = useState(false);
  const [revisionNotes, setRevisionNotes] = useState(project.revisionNotes ?? "");
  const [showScriptRevisionBox, setShowScriptRevisionBox] = useState(false);
  const [scriptRevisionNotes, setScriptRevisionNotes] = useState("");

  const [actionError, setActionError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [copiedPack, setCopiedPack] = useState(false);
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatformId[]>(() => {
    const init: SocialPlatformId[] = ["manual_pack"];
    if (socialSummary?.tiktokConnected) init.push("tiktok");
    if (socialSummary?.instagramConnected) init.push("instagram");
    if (socialSummary?.facebookConnected) init.push("facebook");
    if (socialSummary?.webhookConnected) init.push("webhook");
    return init;
  });

  const badge = STATUS_BADGE_MAP[project.status];
  const isIdeaReview = project.status === "IDEA_REVIEW";
  const isScriptReview = project.status === "SCRIPT_REVIEW";
  const isPendingApproval = project.status === "PENDING_APPROVAL";
  const isUnlocked =
    project.status === "APPROVED" || project.status === "PUBLISHED";
  const videoSrc = project.editedVideoUrl || project.rawVideoUrl || "";
  const ideas = project.geminiAnalysis?.ideaOptions ?? [];

  function handleSeekTo(seconds: number) {
    if (!videoRef.current) return;
    videoRef.current.currentTime = seconds;
    void videoRef.current.play().catch(() => undefined);
  }

  async function handleChooseIdea(ideaId: string) {
    setSubmittingAction(true);
    setActionError(null);
    try {
      await onSelectIdea(project.id, ideaId);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal memilih ide."
      );
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleRegenerateClick() {
    setSubmittingAction(true);
    setActionError(null);
    try {
      await onRegenerateIdeas(project.id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal membuat ulang pilihan ide."
      );
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleApproveScriptClick() {
    setSubmittingAction(true);
    setActionError(null);
    try {
      await onApproveScript(project.id, {
        action: "approve",
        hook: hookDraft,
        cta: ctaDraft,
        caption,
        hashtags,
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyetujui naskah."
      );
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleReviseScriptSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scriptRevisionNotes.trim()) {
      setActionError("Tuliskan catatan revisi naskah terlebih dahulu.");
      return;
    }
    setSubmittingAction(true);
    setActionError(null);
    try {
      await onApproveScript(project.id, {
        action: "revise",
        revisionNotes: scriptRevisionNotes.trim(),
      });
      setShowScriptRevisionBox(false);
      setScriptRevisionNotes("");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal mengirim revisi naskah."
      );
    } finally {
      setSubmittingAction(false);
    }
  }

  async function handleSaveCopy(e: React.FormEvent) {
    e.preventDefault();
    setSavingMeta(true);
    setActionError(null);
    setMetaSavedFeedback(null);
    try {
      await onSaveMetadata(project.id, { caption, hashtags });
      setMetaSavedFeedback("Caption & Hashtag tersimpan ke database.");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyimpan Caption & Hashtag."
      );
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleApproveClick() {
    setSubmittingAction(true);
    setActionError(null);
    try {
      if (caption !== project.caption || hashtags !== project.hashtags) {
        await onSaveMetadata(project.id, { caption, hashtags });
      }
      await onApproveAndUnlock(project.id, selectedPlatforms);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyetujui proyek."
      );
    } finally {
      setSubmittingAction(false);
    }
  }

  function togglePlatform(plat: SocialPlatformId) {
    setSelectedPlatforms((prev) =>
      prev.includes(plat) ? prev.filter((p) => p !== plat) : [...prev, plat]
    );
  }

  async function handleCopyCaptionAndTags() {
    const text = [caption.trim(), hashtags.trim()].filter(Boolean).join("\n\n");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPack(true);
      window.setTimeout(() => setCopiedPack(false), 2200);
    } catch {
      setActionError("Gagal menyalin ke clipboard browser.");
    }
  }

  async function handleRevisionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!revisionNotes.trim()) {
      setActionError("Tuliskan catatan revisi untuk Video Editor.");
      return;
    }
    setSubmittingAction(true);
    setActionError(null);
    try {
      await onRequestRevision(project.id, revisionNotes.trim());
      setShowRevisionBox(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal mengirim permintaan revisi."
      );
    } finally {
      setSubmittingAction(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Project Header & Publisher Lock Guard */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-200">
                {project.id}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
              {project.geminiAnalysis?.targetDurationSeconds && (
                <span className="rounded bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-slate-400">
                  Target {project.geminiAnalysis.targetDurationSeconds}s
                </span>
              )}
            </div>
            <h3 className="mt-2 text-base font-semibold text-slate-100">
              {project.title}
            </h3>
            {project.geminiAnalysis?.targetInstruction && (
              <p className="mt-1 text-xs text-slate-400">
                Perintah Owner: &ldquo;{project.geminiAnalysis.targetInstruction}&rdquo;
              </p>
            )}
          </div>

          <div
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              isUnlocked
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-300"
                : "border-rose-500/40 bg-rose-950/50 text-rose-200"
            }`}
          >
            {isUnlocked ? (
              <>
                <Unlock className="h-3.5 w-3.5" />
                <span>Publisher Terbuka</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" />
                <span>Publisher Terkunci</span>
              </>
            )}
          </div>
        </div>

        {busyStage && (
          <div className="mt-3 flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-950/40 px-3 py-2 text-xs text-sky-200">
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" />
            <span>{busyStage}</span>
          </div>
        )}

        {(project.status === "ANALYZING" || project.status === "EDITING") &&
          !busyStage && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-xs text-slate-300">
              <span>Proyek siap dilanjutkan ke tahap berikutnya.</span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => void onRunPipeline(project.id, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Jalankan Tim</span>
                </button>
              )}
            </div>
          )}

        {project.status === "REVISION" && !busyStage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2.5 text-xs text-rose-200">
            <span>
              Sedang dalam revisi Editor: &ldquo;{project.revisionNotes}&rdquo;
            </span>
            {!readOnly && (
              <button
                type="button"
                onClick={() => void onRunPipeline(project.id, true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Render Ulang Editor &rarr; QC</span>
              </button>
            )}
          </div>
        )}

        {readOnly && (
          <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200">
            Mode Tamu aktif: Anda dapat melihat rincian laporan, ide, naskah &amp; pratinjau tanpa hak ubah/setujui.
          </div>
        )}
      </div>

      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* GERBANG 1: PILIH IDE LOLOS QC                                       */}
      {/* =================================================================== */}
      {isIdeaReview && (
        <div className="rounded-2xl border border-cyan-500/60 bg-slate-900 p-4 shadow-lg shadow-cyan-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-cyan-400" />
              <h4 className="text-sm font-semibold text-slate-100">
                Laporan 1: Pilih Ide yang Lolos QC
              </h4>
            </div>
            {!readOnly && (
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => void handleRegenerateClick()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Cari Ide Lain</span>
              </button>
            )}
          </div>

          <p className="mt-2.5 text-xs text-slate-300">
            {project.geminiAnalysis?.summary}
          </p>

          <div className="mt-3 space-y-2.5">
            {ideas.map((idea) => (
              <div
                key={idea.id}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 transition-colors hover:border-cyan-500/50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">
                    {idea.title}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      QC {idea.qcScore}%
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                      {idea.estimatedDurationSec}s
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-[11px] text-cyan-300">
                  Sudut Pandang: {idea.angle} &bull; {idea.qcVerdict}
                </p>
                <p className="mt-1.5 rounded-lg bg-slate-900 p-2 text-xs italic text-slate-200">
                  &ldquo;{idea.hook}&rdquo;
                </p>
                {!readOnly && (
                  <button
                    type="button"
                    disabled={submittingAction || Boolean(busyStage)}
                    onClick={() => void handleChooseIdea(idea.id)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-cyan-500 disabled:opacity-50"
                  >
                    {submittingAction ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    <span>Pilih Ide Ini &amp; Buat Naskah</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* GERBANG 2: PERSETUJUAN NASKAH OWNER                                 */}
      {/* =================================================================== */}
      {isScriptReview && fullScript && (
        <div className="rounded-2xl border border-violet-500/60 bg-slate-900 p-4 shadow-lg shadow-violet-950/20">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-violet-400" />
              <h4 className="text-sm font-semibold text-slate-100">
                Laporan 2: Persetujuan Naskah &amp; Caption
              </h4>
            </div>
            <span className="rounded bg-violet-500/15 px-2 py-0.5 font-mono text-[10px] text-violet-200">
              {fullScript.durationSeconds} detik
            </span>
          </div>

          <p className="mt-2.5 text-xs font-medium text-violet-300">
            Ide Terpilih: {fullScript.ideaTitle}
          </p>

          <div className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="script-hook-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Hook Pembuka (3 Detik Pertama)
              </label>
              <input
                id="script-hook-input"
                type="text"
                disabled={readOnly}
                value={hookDraft}
                onChange={(e) => setHookDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-violet-500 focus:outline-none disabled:opacity-75"
              />
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-300">
                Rincian Adegan &amp; Voice-Over ({fullScript.scenes.length} Segmen)
              </span>
              {fullScript.scenes.map((sc, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold text-violet-300">
                      {sc.timeRange}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-amber-300">
                      Teks Layar: {sc.motionText}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Visual: {sc.visual}
                  </p>
                  <p className="mt-1 text-slate-100">
                    VO: &ldquo;{sc.voiceOver}&rdquo;
                  </p>
                </div>
              ))}
            </div>

            <div>
              <label
                htmlFor="script-cta-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Call-To-Action (CTA Penutup)
              </label>
              <input
                id="script-cta-input"
                type="text"
                disabled={readOnly}
                value={ctaDraft}
                onChange={(e) => setCtaDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-violet-500 focus:outline-none disabled:opacity-75"
              />
            </div>

            <div>
              <label
                htmlFor="script-caption-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Draft Caption TikTok
              </label>
              <textarea
                id="script-caption-input"
                rows={2}
                disabled={readOnly}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-violet-500 focus:outline-none disabled:opacity-75"
              />
            </div>

            <div>
              <label
                htmlFor="script-hashtags-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Draft Hashtags SEO
              </label>
              <input
                id="script-hashtags-input"
                type="text"
                disabled={readOnly}
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-sky-300 focus:border-violet-500 focus:outline-none disabled:opacity-75"
              />
            </div>

            {!readOnly && (
              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submittingAction || Boolean(busyStage)}
                  onClick={() => void handleApproveScriptClick()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
                >
                  {submittingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>Setujui Naskah &amp; Jalankan Produksi</span>
                </button>

                <button
                  type="button"
                  disabled={submittingAction || Boolean(busyStage)}
                  onClick={() => setShowScriptRevisionBox((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-950/30 px-3.5 py-2.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Revisi Naskah</span>
                </button>
              </div>
            )}

            {showScriptRevisionBox && (
              <form
                onSubmit={handleReviseScriptSubmit}
                className="space-y-2 rounded-xl border border-rose-500/40 bg-slate-950 p-3"
              >
                <textarea
                  rows={2}
                  value={scriptRevisionNotes}
                  onChange={(e) => setScriptRevisionNotes(e.target.value)}
                  placeholder="Contoh: Buat bahasa lebih santai dan tambahkan contoh tool AI gratis."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowScriptRevisionBox(false)}
                    className="rounded-lg px-3 py-1.5 text-xs text-slate-400"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={submittingAction}
                    className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Tulis Ulang Naskah
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* GERBANG 3: LAPORAN PRATINJAU SIAP UPLOAD (PENDING_APPROVAL)         */}
      {/* =================================================================== */}
      {!isIdeaReview && !isScriptReview && (
        <div
          className={`rounded-2xl border p-4 transition-colors ${
            isPendingApproval
              ? "border-amber-500/60 bg-slate-900 shadow-lg shadow-amber-950/20"
              : "border-slate-800 bg-slate-900/80"
          }`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert
                className={`h-4 w-4 ${
                  isPendingApproval ? "text-amber-400" : "text-slate-400"
                }`}
              />
              <h4 className="text-sm font-semibold text-slate-100">
                Laporan Pratinjau Siap Upload
              </h4>
            </div>
            <span className="text-[11px] font-medium text-slate-400">
              Konfirmasi Akhir Owner
            </span>
          </div>

          {/* Video Preview Player OR Storyboard 9:16 Preview */}
          {videoSrc ? (
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <video
                ref={videoRef}
                key={videoSrc}
                src={videoSrc}
                controls
                playsInline
                className="max-h-72 w-full bg-black object-contain"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-3 py-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5 text-sky-400" />
                  <span>
                    {project.editedVideoUrl &&
                    project.editedVideoUrl !== project.rawVideoUrl
                      ? "Video Hasil Render Editor"
                      : "Video Pratinjau"}
                  </span>
                </span>
                <span className="font-mono text-slate-300 break-all">
                  {videoSrc}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/90 p-3.5">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-amber-400" />
                  <span>Pratinjau Paket Produksi Naskah &amp; Adegan (9:16)</span>
                </span>
                <span className="font-mono text-[10px] text-emerald-400">
                  {fullScript?.durationSeconds ??
                    project.geminiAnalysis?.targetDurationSeconds ??
                    45}
                  s Siap Rilis
                </span>
              </div>
              {fullScript && (
                <div className="mt-2.5 space-y-2">
                  {fullScript.scenes.map((sc, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-slate-800 bg-slate-900 p-2.5 text-[11px]"
                    >
                      <div className="flex justify-between font-mono text-sky-400">
                        <span>{sc.timeRange}</span>
                        <span className="text-amber-300">{sc.motionText}</span>
                      </div>
                      <p className="mt-1 text-slate-200">{sc.voiceOver}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Gemini Highlight & FFmpeg Summary */}
          {project.geminiAnalysis && (
            <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Clock className="h-3.5 w-3.5 text-sky-400" />
                  <span>
                    Analisis &amp; Segmen ({project.geminiAnalysis.modelUsed})
                  </span>
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  {project.geminiAnalysis.mode === "gemini-api"
                    ? "Gemini Live"
                    : "Mode Terstruktur"}
                </span>
              </div>

              {project.geminiAnalysis.highlights.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-3">
                  {project.geminiAnalysis.highlights.map((seg, idx) => (
                    <button
                      key={`${seg.start}-${idx}`}
                      type="button"
                      onClick={() => handleSeekTo(seg.startSeconds)}
                      className="flex flex-col items-start rounded-lg border border-slate-800 bg-slate-900 p-2.5 text-left transition-colors hover:border-sky-500/60 hover:bg-slate-800/80"
                    >
                      <div className="flex w-full items-center justify-between text-[11px] font-mono text-sky-400">
                        <span>
                          {seg.start} - {seg.end}
                        </span>
                        <span className="text-emerald-400">{seg.score}%</span>
                      </div>
                      <span className="mt-1 text-xs font-semibold text-slate-100">
                        {seg.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {project.geminiAnalysis.ffmpegPlan && (
                <div className="rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-[11px]">
                  <div className="flex items-center gap-1.5 font-medium text-indigo-300">
                    <Scissors className="h-3.5 w-3.5" />
                    <span>
                      Paket FFmpeg ({project.geminiAnalysis.ffmpegPlan.aspectRatio},{" "}
                      {project.geminiAnalysis.ffmpegPlan.durationSeconds}s)
                    </span>
                  </div>
                  <p className="mt-1 text-slate-400">
                    {project.geminiAnalysis.ffmpegPlan.engineNote}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Caption & Hashtag Direct Editor */}
          <form onSubmit={handleSaveCopy} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="owner-caption-editor"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Caption TikTok (Sinkron ke Neon DB)
              </label>
              <textarea
                id="owner-caption-editor"
                rows={3}
                disabled={readOnly}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Tulis atau sunting caption TikTok di sini..."
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:opacity-75"
              />
            </div>

            <div>
              <label
                htmlFor="owner-hashtags-editor"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Hashtags
              </label>
              <input
                id="owner-hashtags-editor"
                type="text"
                disabled={readOnly}
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                placeholder="#fyp #tiktokindonesia"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-sky-300 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 disabled:opacity-75"
              />
            </div>

            {!readOnly && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700 disabled:opacity-50"
                >
                  {savingMeta ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  <span>Simpan Caption &amp; Hashtag</span>
                </button>
                {metaSavedFeedback && (
                  <span className="text-xs text-emerald-400">
                    {metaSavedFeedback}
                  </span>
                )}
              </div>
            )}
          </form>

          {/* Paket Siap Upload (100% Aman untuk Akun Creator) */}
          <div className="mt-5 space-y-2.5 rounded-xl border border-sky-500/30 bg-sky-950/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                <Share2 className="h-3.5 w-3.5 text-sky-400" />
                <span>Paket Siap Upload (100% Aman + Pilih Sound Viral)</span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {videoSrc && (
                <a
                  href={videoSrc}
                  download
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Video</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleCopyCaptionAndTags()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
              >
                {copiedPack ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-sky-400" />
                )}
                <span>{copiedPack ? "Caption Tersalin!" : "Salin Caption & Hashtag"}</span>
              </button>
              <a
                href="https://www.tiktok.com/tiktokstudio/upload"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-pink-500/40 bg-pink-950/30 px-2.5 py-1.5 text-[11px] font-medium text-pink-200 hover:bg-pink-900/40"
              >
                <span>TikTok Studio</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://business.facebook.com/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-950/30 px-2.5 py-1.5 text-[11px] font-medium text-indigo-200 hover:bg-indigo-900/40"
              >
                <span>Meta Suite (IG/FB)</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>

          {/* Owner Manual Decision Controls */}
          {isPendingApproval && !readOnly && (
            <div className="mt-5 space-y-3 border-t border-slate-800 pt-4">
              <div>
                <p className="mb-2 text-xs font-medium text-slate-300">
                  Pilih Jalur Distribusi Setelah Anda Setujui:
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: "manual_pack",
                        label: "Paket Siap Upload (Aman)",
                        connected: true,
                      },
                      {
                        id: "tiktok",
                        label: `TikTok (${socialSummary?.tiktokMode === "direct" ? "Direct" : "Draft"})`,
                        connected: Boolean(socialSummary?.tiktokConnected),
                      },
                      {
                        id: "instagram",
                        label: "Instagram Reels",
                        connected: Boolean(socialSummary?.instagramConnected),
                      },
                      {
                        id: "facebook",
                        label: "Facebook Page / Reels",
                        connected: Boolean(socialSummary?.facebookConnected),
                      },
                      {
                        id: "webhook",
                        label: "Webhook (n8n / Make)",
                        connected: Boolean(socialSummary?.webhookConnected),
                      },
                    ] as const
                  ).map((item) => {
                    const checked = selectedPlatforms.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] transition-colors ${
                          checked
                            ? "border-emerald-500/50 bg-emerald-950/25 text-slate-100"
                            : "border-slate-800 bg-slate-950 text-slate-400"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePlatform(item.id)}
                            className="h-3.5 w-3.5 rounded accent-emerald-500"
                          />
                          <span>{item.label}</span>
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            item.connected
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {item.connected ? "Terkonek" : "Manual"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={submittingAction || Boolean(busyStage)}
                  onClick={() => void handleApproveClick()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:opacity-50"
                >
                  {submittingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>Setujui &amp; Buka Kunci Publisher</span>
                </button>

                <button
                  type="button"
                  disabled={submittingAction || Boolean(busyStage)}
                  onClick={() => setShowRevisionBox((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/50 bg-rose-950/30 px-4 py-2.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-900/40 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Minta Revisi</span>
                </button>
              </div>

              {showRevisionBox && (
                <form
                  onSubmit={handleRevisionSubmit}
                  className="space-y-2.5 rounded-xl border border-rose-500/40 bg-slate-950 p-3.5"
                >
                  <label
                    htmlFor="revision-notes-input"
                    className="block text-xs font-medium text-rose-200"
                  >
                    Catatan Revisi untuk Video Editor
                  </label>
                  <textarea
                    id="revision-notes-input"
                    rows={2}
                    value={revisionNotes}
                    onChange={(e) => setRevisionNotes(e.target.value)}
                    placeholder="Contoh: Percepat potongan detik awal dan besarkan teks hook."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-rose-500 focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRevisionBox(false)}
                      className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:bg-slate-800"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={submittingAction}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      {submittingAction && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      <span>Kirim Revisi ke Editor</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {project.status === "PUBLISHED" && (
            <div className="mt-4 space-y-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/35 p-3 text-xs text-emerald-200">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Disetujui Owner &amp; diproses oleh Terminal Publisher.
                </span>
              </div>
              {project.geminiAnalysis?.publishResults &&
                project.geminiAnalysis.publishResults.length > 0 && (
                  <div className="space-y-1.5 border-t border-emerald-500/20 pt-2">
                    {project.geminiAnalysis.publishResults.map((res, idx) => (
                      <div
                        key={`${res.platform}-${idx}`}
                        className="flex flex-col gap-0.5 rounded-lg bg-slate-950/70 px-2.5 py-1.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-100">
                            {res.label}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                              res.status === "sent"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : res.status === "error"
                                  ? "bg-rose-500/20 text-rose-300"
                                  : "bg-sky-500/20 text-sky-300"
                            }`}
                          >
                            {res.status === "sent"
                              ? "TERKIRIM API"
                              : res.status === "error"
                                ? "GAGAL API"
                                : "SIAP UPLOAD"}
                          </span>
                        </div>
                        <p className="text-slate-300">{res.message}</p>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
