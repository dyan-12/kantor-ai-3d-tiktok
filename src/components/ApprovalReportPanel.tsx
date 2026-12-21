"use client";

import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Film,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Save,
  Scissors,
  Send,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import type { ProjectStatus, VideoProjectRecord } from "@/types/agency";

interface ApprovalReportPanelProps {
  project: VideoProjectRecord;
  busyStage: string | null;
  onSaveMetadata: (
    projectId: string,
    payload: { caption: string; hashtags: string }
  ) => Promise<void>;
  onApproveAndUnlock: (projectId: string) => Promise<void>;
  onRequestRevision: (projectId: string, notes: string) => Promise<void>;
  onRunPipeline: (projectId: string, fromEditorOnly?: boolean) => Promise<void>;
}

const STATUS_BADGE_MAP: Record<
  ProjectStatus,
  { label: string; className: string }
> = {
  ANALYZING: {
    label: "ANALYZING",
    className: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  EDITING: {
    label: "EDITING",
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
  onSaveMetadata,
  onApproveAndUnlock,
  onRequestRevision,
  onRunPipeline,
}: ApprovalReportPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [caption, setCaption] = useState(project.caption);
  const [hashtags, setHashtags] = useState(project.hashtags);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSavedFeedback, setMetaSavedFeedback] = useState<string | null>(null);
  const [showRevisionBox, setShowRevisionBox] = useState(false);
  const [revisionNotes, setRevisionNotes] = useState(project.revisionNotes ?? "");
  const [actionError, setActionError] = useState<string | null>(null);
  const [approving, setApproving] = useState(false);
  const [revising, setRevising] = useState(false);

  const badge = STATUS_BADGE_MAP[project.status];
  const isPendingApproval = project.status === "PENDING_APPROVAL";
  const isUnlocked =
    project.status === "APPROVED" || project.status === "PUBLISHED";
  const videoSrc = project.editedVideoUrl || project.rawVideoUrl;

  function handleSeekTo(seconds: number) {
    if (!videoRef.current) return;
    videoRef.current.currentTime = seconds;
    void videoRef.current.play().catch(() => undefined);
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
    setApproving(true);
    setActionError(null);
    try {
      // Save latest caption/hashtags before approving
      if (caption !== project.caption || hashtags !== project.hashtags) {
        await onSaveMetadata(project.id, { caption, hashtags });
      }
      await onApproveAndUnlock(project.id);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyetujui proyek."
      );
    } finally {
      setApproving(false);
    }
  }

  async function handleRevisionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!revisionNotes.trim()) {
      setActionError("Tuliskan catatan revisi untuk Video Editor.");
      return;
    }
    setRevising(true);
    setActionError(null);
    try {
      await onRequestRevision(project.id, revisionNotes.trim());
      setShowRevisionBox(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal mengirim permintaan revisi."
      );
    } finally {
      setRevising(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Project Header & Publisher Lock Guard */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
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
            </div>
            <h3 className="mt-2 text-base font-semibold text-slate-100">
              {project.title}
            </h3>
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
            <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
            <span>{busyStage}</span>
          </div>
        )}

        {(project.status === "ANALYZING" || project.status === "EDITING") &&
          !busyStage && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2.5 text-xs text-slate-300">
              <span>Proyek belum mencapai gerbang QC (PENDING_APPROVAL).</span>
              <button
                type="button"
                onClick={() => void onRunPipeline(project.id, false)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Lanjutkan ke QC</span>
              </button>
            </div>
          )}

        {project.status === "REVISION" && !busyStage && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2.5 text-xs text-rose-200">
            <span>
              Sedang dalam revisi Editor: &ldquo;{project.revisionNotes}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => void onRunPipeline(project.id, true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Render Ulang Editor &rarr; QC</span>
            </button>
          </div>
        )}
      </div>

      {/* Mandatory Owner Approval Gate Panel */}
      <div
        className={`rounded-xl border p-4 transition-colors ${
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
            Gerbang Human-in-the-Loop
          </span>
        </div>

        {/* Video Preview Player */}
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
                {project.editedVideoUrl && project.editedVideoUrl !== project.rawVideoUrl
                  ? "Video Hasil Render Editor"
                  : "Video Sumber / Pratinjau"}
              </span>
            </span>
            <span className="font-mono text-slate-300 break-all">{videoSrc}</span>
          </div>
        </div>

        {/* Gemini Multimodal Timestamp Highlights */}
        {project.geminiAnalysis && (
          <div className="mt-4 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Clock className="h-3.5 w-3.5 text-sky-400" />
                <span>Timestamp Highlight Gemini ({project.geminiAnalysis.modelUsed})</span>
              </span>
              <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {project.geminiAnalysis.mode === "gemini-api"
                  ? "Gemini Multimodal Live"
                  : "Simulasi Lokal"}
              </span>
            </div>

            <p className="text-xs leading-relaxed text-slate-300">
              {project.geminiAnalysis.summary}
            </p>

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
                    <span className="mt-0.5 text-[11px] text-slate-400">
                      {seg.reason}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {project.geminiAnalysis.ffmpegPlan && (
              <div className="mt-2 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-[11px]">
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
                <code className="mt-1.5 block overflow-x-auto rounded bg-slate-950 p-2 font-mono text-[10px] text-slate-300">
                  {project.geminiAnalysis.ffmpegPlan.command}
                </code>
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
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Tulis atau sunting caption TikTok di sini..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-100 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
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
              value={hashtags}
              onChange={(e) => setHashtags(e.target.value)}
              placeholder="#fyp #tiktokindonesia"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-sky-300 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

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
              <span>Simpan Caption & Hashtag</span>
            </button>
            {metaSavedFeedback && (
              <span className="text-xs text-emerald-400">{metaSavedFeedback}</span>
            )}
          </div>
        </form>

        {actionError && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{actionError}</span>
          </div>
        )}

        {/* Owner Manual Decision Controls */}
        {isPendingApproval && (
          <div className="mt-5 space-y-3 border-t border-slate-800 pt-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={approving || revising || Boolean(busyStage)}
                onClick={() => void handleApproveClick()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:opacity-50"
              >
                {approving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span>Setujui &amp; Buka Kunci Publisher</span>
              </button>

              <button
                type="button"
                disabled={approving || revising || Boolean(busyStage)}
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
                  placeholder="Contoh: Potong bagian awal lebih cepat 2 detik dan perkuat hook di awal."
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
                    disabled={revising}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
                  >
                    {revising && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Kirim Revisi ke Editor</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}

        {project.status === "PUBLISHED" && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Disetujui Owner &amp; selesai diproses oleh TikTok Publisher. Terminal
              siap untuk proyek berikutnya.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
