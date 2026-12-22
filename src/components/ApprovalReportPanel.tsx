"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Film,
  Lightbulb,
  Loader2,
  Lock,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scissors,
  Send,
  Share2,
  ShieldAlert,
  Sparkles,
  Unlock,
  Upload,
  Video,
  X,
} from "lucide-react";
import { uploadGalleryVideoFile } from "@/lib/client-video-upload";
import {
  renderStoryboardHdVideo,
  triggerBrowserVideoDownload,
} from "@/lib/hd-video-generator";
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
  pexelsKey?: string;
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
    payload: {
      title?: string;
      caption?: string;
      hashtags?: string;
      rawVideoUrls?: string[];
      editedVideoUrl?: string;
    }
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
  pexelsKey = "",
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
  const [titleDraft, setTitleDraft] = useState(project.title);
  const [editingTitle, setEditingTitle] = useState(false);
  const [savingTitle, setSavingTitle] = useState(false);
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
  const [renderingHdPct, setRenderingHdPct] = useState<number | null>(null);
  const [renderingHdLabel, setRenderingHdLabel] = useState<string | null>(null);
  const [uploadingGalleryClips, setUploadingGalleryClips] = useState(false);
  const [activeClipIndex, setActiveClipIndex] = useState<number>(0);
  const [generatedHdVideo, setGeneratedHdVideo] = useState<{
    url: string;
    filename: string;
    blob: Blob;
  } | null>(null);
  const [selectedDeficiencies, setSelectedDeficiencies] = useState<string[]>([]);
  const [selectedPlatforms, setSelectedPlatforms] = useState<SocialPlatformId[]>(() => {
    const init: SocialPlatformId[] = ["download_hd"];
    if (socialSummary?.tiktokConnected) init.push("tiktok");
    if (socialSummary?.facebookConnected) init.push("facebook");
    if (socialSummary?.instagramConnected) init.push("instagram");
    if (socialSummary?.webhookConnected) init.push("webhook");
    return init;
  });

  useEffect(() => {
    const currentUrl = generatedHdVideo?.url;
    return () => {
      if (currentUrl) URL.revokeObjectURL(currentUrl);
    };
  }, [generatedHdVideo]);

  const badge = STATUS_BADGE_MAP[project.status];
  const isIdeaReview = project.status === "IDEA_REVIEW";
  const isScriptReview = project.status === "SCRIPT_REVIEW";
  const isPendingApproval = project.status === "PENDING_APPROVAL";
  const isUnlocked =
    project.status === "APPROVED" || project.status === "PUBLISHED";
  const galleryClips = useMemo(() => {
    const arr =
      project.geminiAnalysis?.rawVideoUrls?.map((u) => u.trim()).filter(Boolean) ??
      [];
    if (arr.length > 0) return arr;
    return project.rawVideoUrl ? [project.rawVideoUrl] : [];
  }, [project.geminiAnalysis?.rawVideoUrls, project.rawVideoUrl]);

  const videoSrc =
    project.editedVideoUrl ||
    galleryClips[activeClipIndex] ||
    galleryClips[0] ||
    project.rawVideoUrl ||
    "";
  const effectiveVideoSrc = generatedHdVideo?.url || videoSrc || "";
  const ideas = project.geminiAnalysis?.ideaOptions ?? [];

  const auditItems = useMemo(() => {
    const hookText = (
      fullScript?.hook ||
      project.geminiAnalysis?.hookIdea ||
      ""
    ).trim();
    const hashtagMatches = hashtags.match(/#[a-zA-Z0-9_]+/g) ?? [];
    const durationSec =
      fullScript?.durationSeconds ??
      project.geminiAnalysis?.targetDurationSeconds ??
      45;

    return [
      {
        label: "Video Siap Putar (MP4 / HD 9:16)",
        ok: Boolean(effectiveVideoSrc),
        missingNote:
          "Belum ada file video MP4 terlampir — klik 'Render Video HD 9:16' untuk mempratinjau & mengunduh.",
      },
      {
        label: "Hook 3 Detik Pertama",
        ok: hookText.length >= 12,
        missingNote: "Hook pembuka masih terlalu singkat / belum kuat.",
      },
      {
        label: "Caption & Penjelasan Konten",
        ok: caption.trim().length >= 25,
        missingNote: "Caption masih kurang panjang (minimal 25 karakter agar informatif).",
      },
      {
        label: "Hashtags SEO (Minimal 3 Tag)",
        ok: hashtagMatches.length >= 3,
        missingNote: "Tambahkan minimal 3 hashtag relevan (#fyp #ai dll) agar jangkauan maksimal.",
      },
      {
        label: `Durasi Efektif (${durationSec} detik • 9:16)`,
        ok: durationSec <= 90,
        missingNote: "Durasi melebihi 90 detik — pertimbangkan dipadatkan untuk retensi TikTok/Reels.",
      },
    ];
  }, [
    caption,
    effectiveVideoSrc,
    fullScript?.durationSeconds,
    fullScript?.hook,
    hashtags,
    project.geminiAnalysis?.hookIdea,
    project.geminiAnalysis?.targetDurationSeconds,
  ]);

  const missingAuditCount = auditItems.filter((item) => !item.ok).length;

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

  async function handleSaveTitle() {
    const trimmed = titleDraft.trim();
    if (trimmed.length < 3 || trimmed === project.title) {
      setTitleDraft(project.title);
      setEditingTitle(false);
      return;
    }
    setSavingTitle(true);
    setActionError(null);
    setMetaSavedFeedback(null);
    try {
      await onSaveMetadata(project.id, { title: trimmed });
      setEditingTitle(false);
      setMetaSavedFeedback("Nama proyek tersimpan & tersinkron ke database.");
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menyimpan nama proyek."
      );
    } finally {
      setSavingTitle(false);
    }
  }

  async function handleUploadMoreClips(files: File[]) {
    if (files.length === 0) return;
    setActionError(null);
    setUploadingGalleryClips(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const up = await uploadGalleryVideoFile(file);
        uploadedUrls.push(up.url);
      }
      const nextClips = [...galleryClips, ...uploadedUrls];
      await onSaveMetadata(project.id, { rawVideoUrls: nextClips });
      setGeneratedHdVideo(null);
      setMetaSavedFeedback(`${uploadedUrls.length} klip galeri ditambahkan!`);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal mengunggah video galeri."
      );
    } finally {
      setUploadingGalleryClips(false);
    }
  }

  async function handleRemoveGalleryClip(idxToRemove: number) {
    const nextClips = galleryClips.filter((_, i) => i !== idxToRemove);
    setActionError(null);
    try {
      await onSaveMetadata(project.id, { rawVideoUrls: nextClips });
      setActiveClipIndex(0);
      setGeneratedHdVideo(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Gagal menghapus klip galeri."
      );
    }
  }

  async function handleDownloadHdVideo(
    triggerDownload = true,
    forceCombinedRender = false
  ) {
    setActionError(null);
    const shouldUseDirectFile =
      !forceCombinedRender &&
      Boolean(videoSrc) &&
      galleryClips.length <= 1 &&
      !generatedHdVideo;

    if (shouldUseDirectFile) {
      if (triggerDownload) {
        await triggerBrowserVideoDownload(
          videoSrc,
          `${project.id.toLowerCase()}-hd.mp4`
        );
      }
      return;
    }

    if (!forceCombinedRender && generatedHdVideo) {
      if (triggerDownload) {
        await triggerBrowserVideoDownload(
          generatedHdVideo.url,
          generatedHdVideo.filename
        );
      }
      return;
    }

    setRenderingHdPct(0);
    setRenderingHdLabel("Menyiapkan klip galeri/stok, Voice-Over & audio...");
    try {
      const rendered = await renderStoryboardHdVideo(
        project,
        (pct, label) => {
          setRenderingHdPct(pct);
          if (label) setRenderingHdLabel(label);
        },
        galleryClips,
        { pexelsApiKey: pexelsKey || undefined }
      );
      setGeneratedHdVideo({
        url: rendered.url,
        filename: rendered.filename,
        blob: rendered.blob,
      });
      if (triggerDownload) {
        await triggerBrowserVideoDownload(rendered.url, rendered.filename);
      }
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : "Gagal merender Video Pratinjau HD."
      );
    } finally {
      setRenderingHdPct(null);
      setRenderingHdLabel(null);
    }
  }

  function toggleDeficiencyTag(tag: string) {
    setSelectedDeficiencies((prev) => {
      const exists = prev.includes(tag);
      const next = exists ? prev.filter((t) => t !== tag) : [...prev, tag];
      setRevisionNotes((curr) => {
        const cleaned = curr
          .split(";")
          .map((s) => s.trim())
          .filter((s) => Boolean(s) && s !== tag);
        if (!exists) cleaned.push(tag);
        return cleaned.join("; ");
      });
      return next;
    });
  }

  async function handleApproveClick() {
    if (selectedPlatforms.length === 0) {
      setActionError(
        "Pilih minimal 1 tujuan publish (TikTok, Facebook, Instagram, atau Download Video HD)."
      );
      return;
    }
    setSubmittingAction(true);
    setActionError(null);
    try {
      if (caption !== project.caption || hashtags !== project.hashtags) {
        await onSaveMetadata(project.id, { caption, hashtags });
      }
      if (selectedPlatforms.includes("download_hd")) {
        await handleDownloadHdVideo(true);
      }
      // If a combined multi-clip/audio HD video was rendered locally and social APIs are selected, upload it cleanly first
      const wantsSocialUpload = selectedPlatforms.some(
        (p) => p === "tiktok" || p === "facebook" || p === "instagram" || p === "webhook"
      );
      if (wantsSocialUpload && generatedHdVideo?.blob) {
        try {
          const hdFile = new File(
            [generatedHdVideo.blob],
            generatedHdVideo.filename,
            {
              type: generatedHdVideo.blob.type || "video/webm",
            }
          );
          const up = await uploadGalleryVideoFile(hdFile);
          if (up.url) {
            await onSaveMetadata(project.id, { editedVideoUrl: up.url });
          }
        } catch {
          // Non-fatal fallback to existing rawVideoUrl
        }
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
            {editingTitle && !readOnly ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleSaveTitle();
                    } else if (e.key === "Escape") {
                      setTitleDraft(project.title);
                      setEditingTitle(false);
                    }
                  }}
                  className="min-w-[220px] flex-1 rounded-lg border border-sky-500/60 bg-slate-950 px-2.5 py-1 text-sm font-semibold text-slate-100 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={savingTitle}
                  onClick={() => void handleSaveTitle()}
                  className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {savingTitle ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Save className="h-3 w-3" />
                  )}
                  <span>Simpan</span>
                </button>
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-2">
                <h3 className="text-base font-semibold text-slate-100">
                  {project.title}
                </h3>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(project.title);
                      setEditingTitle(true);
                    }}
                    className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-300"
                    title="Edit nama proyek (langsung tersinkron ke database)"
                    aria-label="Edit nama proyek"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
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
              5. Konfirmasi Upload (Owner)
            </span>
          </div>

          {/* 4. AI QC Checklist & 5. AI Konfirmasi Upload Greeting */}
          {(project.geminiAnalysis?.qcReport ||
            project.geminiAnalysis?.ownerConfirmationMessage) && (
            <div className="mt-3.5 space-y-2.5">
              {project.geminiAnalysis?.qcReport && (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-300">
                      4. AI QC &mdash; Keputusan: {project.geminiAnalysis.qcReport.decision}
                    </span>
                    <span className="font-mono text-[10px] text-emerald-200">
                      Audio {project.geminiAnalysis.qcReport.audio} | Safe Zone{" "}
                      {project.geminiAnalysis.qcReport.visualSafeZone} | Typo{" "}
                      {project.geminiAnalysis.qcReport.textTypo} | Pedoman{" "}
                      {project.geminiAnalysis.qcReport.communityGuidelines}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">
                    {project.geminiAnalysis.qcReport.notes}
                  </p>
                </div>
              )}

              {project.geminiAnalysis?.ownerConfirmationMessage && (
                <div className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3 text-[11px] text-amber-100">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-amber-300">
                    5. AI Konfirmasi Upload (Rara &mdash; Asisten Owner)
                  </p>
                  <pre className="whitespace-pre-wrap font-sans leading-relaxed text-amber-50">
                    {project.geminiAnalysis.ownerConfirmationMessage}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Klip Video Mentah dari Galeri Manager */}
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Film className="h-3.5 w-3.5 text-sky-400" />
                <span>Video Mentah dari Galeri ({galleryClips.length} Klip)</span>
              </span>
              {!readOnly && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/50">
                  {uploadingGalleryClips ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Upload className="h-3 w-3" />
                  )}
                  <span>
                    {uploadingGalleryClips ? "Mengunggah..." : "+ Tambah Video Galeri"}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="video/*,.mp4,.mov,.webm,.m4v,.3gp,.mkv"
                    className="hidden"
                    disabled={uploadingGalleryClips || renderingHdPct !== null}
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      if (files.length > 0) void handleUploadMoreClips(files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            {galleryClips.length > 0 ? (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {galleryClips.map((_, idx) => {
                  const isActive = !generatedHdVideo && activeClipIndex === idx;
                  return (
                    <div
                      key={idx}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] ${
                        isActive
                          ? "border-sky-500 bg-sky-500/20 text-sky-200"
                          : "border-slate-800 bg-slate-900 text-slate-300"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setGeneratedHdVideo(null);
                          setActiveClipIndex(idx);
                        }}
                        className="font-medium hover:text-white"
                      >
                        Klip {idx + 1}
                      </button>
                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => void handleRemoveGalleryClip(idx)}
                          className="ml-0.5 text-slate-500 hover:text-rose-400"
                          aria-label={`Hapus Klip ${idx + 1}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {generatedHdVideo && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/50 bg-emerald-950/50 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    Hasil Gabung HD ({galleryClips.length} Klip + Suara)
                  </span>
                )}
              </div>
            ) : (
              <p className="mt-1.5 text-[11px] text-slate-400">
                Belum ada video mentah dari galeri (opsional). Klik{" "}
                <strong className="text-slate-200">+ Tambah Video Galeri</strong> jika
                ingin menggabungkan klip Anda, atau langsung render dari naskah AI.
              </p>
            )}
          </div>

          {/* Video Preview Player OR Storyboard 9:16 + Instant HD Video Preview Renderer */}
          {effectiveVideoSrc ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
              <video
                ref={videoRef}
                key={effectiveVideoSrc}
                src={effectiveVideoSrc}
                controls
                playsInline
                className="max-h-80 w-full bg-black object-contain"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-3 py-2 text-[11px] text-slate-400">
                <span className="flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5 text-sky-400" />
                  <span>
                    {generatedHdVideo
                      ? `Hasil Edit MP4 Gaya CapCut (${galleryClips.length || "Stok/AI"} Klip + Auto-Ducking)`
                      : project.editedVideoUrl &&
                          project.editedVideoUrl !== project.rawVideoUrl
                        ? "Video Hasil Render Editor"
                        : `Pratinjau Klip Galeri ${activeClipIndex + 1}`}
                  </span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadHdVideo(false, true)}
                    disabled={renderingHdPct !== null}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-950/30 px-2.5 py-1 font-semibold text-amber-200 hover:bg-amber-900/40 disabled:opacity-60"
                  >
                    {renderingHdPct !== null ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" />
                        <span>{renderingHdLabel || `${renderingHdPct}%`}</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3 w-3" />
                        <span>
                          {galleryClips.length > 1
                            ? `Gabung & Edit ${galleryClips.length} Klip (${fullScript?.durationSeconds ?? project.geminiAnalysis?.targetDurationSeconds ?? 45}s + Suara)`
                            : `Edit + Teks & Suara (${fullScript?.durationSeconds ?? project.geminiAnalysis?.targetDurationSeconds ?? 45}s)`}
                        </span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadHdVideo(true)}
                    disabled={renderingHdPct !== null}
                    className="inline-flex items-center gap-1 rounded-lg bg-sky-600/20 px-2.5 py-1 font-medium text-sky-300 hover:bg-sky-600/30"
                  >
                    <Download className="h-3 w-3" />
                    <span>Download Video HD</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/90 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-200">
                <span className="flex items-center gap-1.5">
                  <Film className="h-4 w-4 text-amber-400" />
                  <span>Pratinjau Paket Produksi Naskah &amp; Adegan (9:16)</span>
                </span>
                <button
                  type="button"
                  disabled={renderingHdPct !== null}
                  onClick={() => void handleDownloadHdVideo(false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
                >
                  {renderingHdPct !== null ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>
                        {renderingHdLabel || `Merender HD ${renderingHdPct}%`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Video className="h-3.5 w-3.5" />
                      <span>
                        Render &amp; Putar Video HD (
                        {fullScript?.durationSeconds ??
                          project.geminiAnalysis?.targetDurationSeconds ??
                          45}
                        s + Suara)
                      </span>
                    </>
                  )}
                </button>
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

          {/* Review & Evaluasi Kekurangan Sebelum Publish */}
          <div className="mt-4 space-y-3 rounded-xl border border-amber-500/35 bg-slate-950/90 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                <ClipboardList className="h-4 w-4 text-amber-400" />
                <span>Review Video &amp; Evaluasi Kekurangan Sebelum Publish</span>
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  missingAuditCount === 0
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                {missingAuditCount === 0
                  ? `${auditItems.length}/${auditItems.length} Siap Publish`
                  : `${missingAuditCount} Hal Perlu Dicek`}
              </span>
            </div>

            <div className="space-y-1.5">
              {auditItems.map((item) => (
                <div
                  key={item.label}
                  className="flex flex-col gap-0.5 rounded-lg border border-slate-800/80 bg-slate-900/70 px-2.5 py-2 text-[11px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-200">{item.label}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
                        item.ok
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {item.ok ? "OK" : "KURANG"}
                    </span>
                  </div>
                  {!item.ok && (
                    <p className="text-[10px] text-amber-300/90">
                      &bull; {item.missingNote}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {!readOnly && isPendingApproval && (
              <div className="space-y-2 border-t border-slate-800 pt-2.5">
                <p className="text-[11px] font-medium text-slate-300">
                  Tandai Kekurangan yang Anda Temukan Setelah Review Video:
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    "Audio / VO kurang jelas",
                    "Hook 3 detik kurang kuat",
                    "Tempo editing terlalu lambat",
                    "Teks / Subtitle terlalu kecil",
                    "Visual / B-roll perlu diganti",
                    "Caption / CTA kurang menarik",
                  ].map((tag) => {
                    const active = selectedDeficiencies.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleDeficiencyTag(tag)}
                        className={`rounded-lg border px-2 py-1 text-[10px] font-medium transition-colors ${
                          active
                            ? "border-rose-500/60 bg-rose-950/60 text-rose-200"
                            : "border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                        }`}
                      >
                        {active ? `✓ ${tag}` : `+ ${tag}`}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    value={revisionNotes}
                    onChange={(e) => setRevisionNotes(e.target.value)}
                    placeholder="Tulis catatan evaluasi Anda jika ada yang kurang sebelum publish..."
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                  {revisionNotes.trim() && (
                    <button
                      type="button"
                      disabled={submittingAction || Boolean(busyStage)}
                      onClick={() => void onRequestRevision(project.id, revisionNotes.trim())}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-950/40 px-3 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Kirim Evaluasi Ini ke Editor (Revisi)</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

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

          {/* Paket Siap Upload & Download Video HD */}
          <div className="mt-5 space-y-2.5 rounded-xl border border-sky-500/30 bg-sky-950/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                <Share2 className="h-3.5 w-3.5 text-sky-400" />
                <span>Paket Siap Upload &amp; Download Video HD</span>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={renderingHdPct !== null}
                onClick={() => void handleDownloadHdVideo(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
              >
                {renderingHdPct !== null ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Render HD {renderingHdPct}%</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Download Video HD</span>
                  </>
                )}
              </button>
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

          {/* Owner Manual Decision & Destination Picker */}
          {isPendingApproval && !readOnly && (
            <div className="mt-5 space-y-3 border-t border-slate-800 pt-4">
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Mau Publish Video ke Mana? (Pilih Satu atau Beberapa)</span>
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(
                    [
                      {
                        id: "tiktok",
                        label: `TikTok (${socialSummary?.tiktokMode === "direct" ? "Direct" : "Draft"})`,
                        sub: "Akun TikTok Anda",
                        connected: Boolean(socialSummary?.tiktokConnected),
                        badgeOff: "Manual",
                      },
                      {
                        id: "facebook",
                        label: "Facebook",
                        sub: "Facebook Page / Reels",
                        connected: Boolean(socialSummary?.facebookConnected),
                        badgeOff: "Manual",
                      },
                      {
                        id: "instagram",
                        label: "Instagram",
                        sub: "Instagram Reels",
                        connected: Boolean(socialSummary?.instagramConnected),
                        badgeOff: "Manual",
                      },
                      {
                        id: "download_hd",
                        label: "Download Video HD",
                        sub: "Simpan ke HP / Laptop",
                        connected: true,
                        badgeOff: "Siap HD",
                      },
                    ] as const
                  ).map((item) => {
                    const checked = selectedPlatforms.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                          checked
                            ? "border-emerald-500/60 bg-emerald-950/30 text-slate-100"
                            : "border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700"
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePlatform(item.id)}
                            className="h-4 w-4 rounded accent-emerald-500"
                          />
                          <span className="flex flex-col">
                            <span className="font-semibold text-slate-100">
                              {item.label}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {item.sub}
                            </span>
                          </span>
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                            item.connected
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {item.id === "download_hd"
                            ? "Siap HD"
                            : item.connected
                              ? "Aktif"
                              : item.badgeOff}
                        </span>
                      </label>
                    );
                  })}
                </div>

                {socialSummary?.webhookConnected && (
                  <label className="mt-2 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-[11px] text-slate-300">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedPlatforms.includes("webhook")}
                        onChange={() => togglePlatform("webhook")}
                        className="h-3.5 w-3.5 rounded accent-emerald-500"
                      />
                      <span>Webhook Otomatis (n8n / Make)</span>
                    </span>
                    <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
                      Aktif
                    </span>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={
                    submittingAction ||
                    Boolean(busyStage) ||
                    renderingHdPct !== null
                  }
                  onClick={() => void handleApproveClick()}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:opacity-50"
                >
                  {submittingAction ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>
                    Setujui &amp; Publish ({selectedPlatforms.length} Tujuan)
                  </span>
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

          {project.geminiAnalysis?.agentHandoffs &&
            project.geminiAnalysis.agentHandoffs.length > 0 && (
              <details className="mt-4 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-[11px]">
                <summary className="cursor-pointer font-semibold text-slate-300 hover:text-sky-300">
                  Protokol JSON Komunikasi Antar-Agen (1 &rarr; 7) &bull;{" "}
                  {project.geminiAnalysis.agentHandoffs.length} Handoff
                </summary>
                <div className="mt-2 space-y-1.5 font-mono text-[10px] text-cyan-300">
                  {project.geminiAnalysis.agentHandoffs.map((h, i) => (
                    <div
                      key={`${h.agent_step}-${i}`}
                      className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-900 p-2"
                    >
                      {JSON.stringify({
                        agent_step: h.agent_step,
                        agent_key: h.agent_key,
                        status: h.status,
                        next_agent: h.next_agent,
                        summary: h.summary,
                      })}
                    </div>
                  ))}
                </div>
              </details>
            )}
        </div>
      )}
    </div>
  );
}
