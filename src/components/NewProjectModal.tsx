"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Film,
  Link2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { uploadGalleryVideoFile } from "@/lib/client-video-upload";

interface ClipEntry {
  id: string;
  name: string;
  url: string;
  sizeMb?: string;
}

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitBrief: (payload: {
    title?: string;
    rawVideoUrl: string;
    rawVideoUrls?: string[];
    targetInstruction: string;
  }) => Promise<void>;
}

async function createDemoWebmBlob(): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak didukung di browser.");

  const stream = canvas.captureStream(24);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
    ? "video/webm;codecs=vp8"
    : "video/webm";
  const recorder = new MediaRecorder(stream, { mimeType });
  const chunks: BlobPart[] = [];

  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
  });

  recorder.start();
  const totalFrames = 72;
  for (let frame = 0; frame < totalFrames; frame++) {
    const progress = frame / totalFrames;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 360, 640);

    ctx.fillStyle = "#0284c7";
    ctx.fillRect(24, 90, Math.round(312 * progress), 10);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 22px sans-serif";
    ctx.fillText("AGEN AI BG DYAN", 28, 165);
    ctx.font = "16px sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("Raw Clip Sample (9:16)", 28, 196);

    const boxY = 260 + Math.sin(progress * Math.PI * 3) * 42;
    ctx.fillStyle = frame < 24 ? "#f59e0b" : "#10b981";
    ctx.fillRect(60, boxY, 240, 140);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 18px sans-serif";
    ctx.fillText(
      frame < 24 ? "00:00 HOOK" : frame < 48 ? "00:01 DEMO" : "00:02 CTA",
      96,
      boxY + 76
    );

    ctx.fillStyle = "#e2e8f0";
    ctx.font = "14px monospace";
    ctx.fillText(
      `Frame ${String(frame + 1).padStart(2, "0")} / ${totalFrames}`,
      28,
      560
    );

    await new Promise((r) => setTimeout(r, 40));
  }
  recorder.stop();
  return stopped;
}

export function NewProjectModal({
  open,
  onClose,
  onSubmitBrief,
}: NewProjectModalProps) {
  const [title, setTitle] = useState("");
  const [clips, setClips] = useState<ClipEntry[]>([]);
  const [urlInput, setUrlInput] = useState("");
  const [targetInstruction, setTargetInstruction] = useState(
    "bikinin vidio tiktok soal tools ai, durasi 45 detik"
  );
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const uploading = Boolean(uploadProgressText);

  async function uploadFilesFromGallery(files: File[]) {
    if (files.length === 0) return;
    setErrorMsg(null);
    const uploaded: ClipEntry[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const sizeMb = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
        setUploadProgressText(
          `Mengunggah klip ${i + 1}/${files.length}: ${file.name} (${sizeMb})`
        );
        const result = await uploadGalleryVideoFile(file, (pct) => {
          setUploadProgressText(
            `Mengunggah ${i + 1}/${files.length}: ${file.name} (${pct}%)`
          );
        });
        uploaded.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          url: result.url,
          sizeMb,
        });
      }

      setClips((prev) => [...prev, ...uploaded]);
      if (!title.trim() && uploaded[0]) {
        setTitle(uploaded[0].name.replace(/\.[^.]+$/, ""));
      }
    } catch (err) {
      if (uploaded.length > 0) {
        setClips((prev) => [...prev, ...uploaded]);
      }
      setErrorMsg(err instanceof Error ? err.message : "Upload video gagal.");
    } finally {
      setUploadProgressText(null);
    }
  }

  async function handleGenerateDemoClip() {
    setUploadProgressText("Membuat klip sampel WebM...");
    setErrorMsg(null);
    try {
      const blob = await createDemoWebmBlob();
      const file = new File([blob], "demo-tiktok-clip.webm", {
        type: "video/webm",
      });
      await uploadFilesFromGallery([file]);
      if (!title.trim()) {
        setTitle("Demo Review Tools AI");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat klip sampel di browser."
      );
      setUploadProgressText(null);
    }
  }

  function handleAddManualUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setClips((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: trimmed.split("/").pop() || "Video URL",
        url: trimmed,
      },
    ]);
    setUrlInput("");
  }

  function moveClip(idx: number, dir: -1 | 1) {
    setClips((prev) => {
      const next = [...prev];
      const swapIdx = idx + dir;
      if (swapIdx < 0 || swapIdx >= next.length) return prev;
      const tmp = next[idx];
      next[idx] = next[swapIdx];
      next[swapIdx] = tmp;
      return next;
    });
  }

  function removeClip(id: string) {
    setClips((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (targetInstruction.trim().length < 5 && title.trim().length < 3) {
      setErrorMsg("Tuliskan perintah tugas atau judul proyek minimal 5 karakter.");
      return;
    }

    const extraTyped = urlInput.trim();
    const finalUrls = [
      ...clips.map((c) => c.url),
      ...(extraTyped ? [extraTyped] : []),
    ];

    setSubmitting(true);
    try {
      await onSubmitBrief({
        ...(title.trim() ? { title: title.trim() } : {}),
        rawVideoUrl: finalUrls[0] ?? "",
        rawVideoUrls: finalUrls,
        targetInstruction: targetInstruction.trim(),
      });
      setTitle("");
      setClips([]);
      setUrlInput("");
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal memulai proyek ke CEO."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-project-title"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h2 id="new-project-title" className="text-base font-semibold">
                Perintah Tugas &amp; Upload Video Galeri
              </h2>
              <p className="text-xs text-slate-400">
                Masukkan satu atau beberapa video mentah dari galeri untuk diedit &amp;
                digabung otomatis sesuai perintah Anda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
            aria-label="Tutup modal proyek baru"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="target-instruction-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Perintah Tugas ke Tim AI (Wajib)
            </label>
            <textarea
              id="target-instruction-input"
              rows={3}
              value={targetInstruction}
              onChange={(e) => setTargetInstruction(e.target.value)}
              placeholder="Contoh: gabungkan video ini jadi konten TikTok review tools AI, durasi 45 detik"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div>
            <label
              htmlFor="project-title-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Judul Proyek (Opsional &mdash; otomatis dibuat dari perintah)
            </label>
            <input
              id="project-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Review Tools AI Gratis"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-300">
                Video Mentah dari Galeri ({clips.length} Klip Terpilih)
              </p>
              {uploadProgressText && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-sky-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>{uploadProgressText}</span>
                </span>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-sky-500/60 bg-sky-950/20 px-3.5 py-2.5 text-xs font-semibold text-sky-200 transition-colors hover:border-sky-400 hover:bg-sky-950/40">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                ) : (
                  <Upload className="h-4 w-4 text-sky-400" />
                )}
                <span>
                  {clips.length > 0
                    ? "+ Tambah Video dari Galeri"
                    : "Pilih Banyak Video Galeri"}
                </span>
                <input
                  type="file"
                  multiple
                  accept="video/*,.mp4,.mov,.webm,.m4v,.3gp,.mkv"
                  className="hidden"
                  disabled={uploading || submitting}
                  onChange={(e) => {
                    const selected = Array.from(e.target.files ?? []);
                    if (selected.length > 0) {
                      void uploadFilesFromGallery(selected);
                    }
                    e.target.value = "";
                  }}
                />
              </label>

              <button
                type="button"
                onClick={handleGenerateDemoClip}
                disabled={uploading || submitting}
                className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4 text-amber-400" />
                <span>Buat Sampel WebM (3s)</span>
              </button>
            </div>

            {clips.length > 0 && (
              <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/80 p-2.5">
                {clips[0] && (
                  <video
                    key={clips[0].url}
                    src={clips[0].url}
                    controls
                    muted
                    playsInline
                    preload="metadata"
                    className="max-h-40 w-full rounded-lg bg-black object-contain"
                  />
                )}
                {clips.map((clip, idx) => (
                  <div
                    key={clip.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                        Klip {idx + 1}
                      </span>
                      <span className="truncate text-slate-200">{clip.name}</span>
                      {clip.sizeMb && (
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">
                          {clip.sizeMb}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveClip(idx, -1)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                        aria-label="Naikkan urutan klip"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === clips.length - 1}
                        onClick={() => moveClip(idx, 1)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-30"
                        aria-label="Turunkan urutan klip"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeClip(clip.id)}
                        className="rounded p-1 text-rose-400 hover:bg-rose-950/60"
                        aria-label="Hapus klip"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label
                htmlFor="raw-video-url-input"
                className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400"
              >
                <Link2 className="h-3 w-3" />
                <span>Atau Tambah URL Video Mentah</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="raw-video-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://... (opsional)"
                  className="flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddManualUrl}
                  disabled={!urlInput.trim()}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                Perintahkan Tim AI
                {clips.length > 0 ? ` (${clips.length} Klip)` : ""}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
