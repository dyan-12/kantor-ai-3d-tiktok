"use client";

import { useState } from "react";
import { Film, Link2, Loader2, Sparkles, Upload, X } from "lucide-react";

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onSubmitBrief: (payload: {
    title: string;
    rawVideoUrl: string;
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
  const totalFrames = 72; // 3 seconds at 24fps
  for (let frame = 0; frame < totalFrames; frame++) {
    const progress = frame / totalFrames;
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, 360, 640);

    // Subtle accent bar
    ctx.fillStyle = "#0284c7";
    ctx.fillRect(24, 90, Math.round(312 * progress), 10);

    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("KANTOR AI 3D", 28, 165);
    ctx.font = "16px sans-serif";
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("Raw Clip Sample (9:16)", 28, 196);

    // Moving subject box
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
    ctx.fillText(`Frame ${String(frame + 1).padStart(2, "0")} / ${totalFrames}`, 28, 560);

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
  const [rawVideoUrl, setRawVideoUrl] = useState("");
  const [targetInstruction, setTargetInstruction] = useState(
    "Cari 3 detik hook terkuat, potong menjadi video vertikal 9:16 siap FYP dengan CTA komentar."
  );
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadSourceInfo, setUploadSourceInfo] = useState<string | null>(null);

  if (!open) return null;

  async function uploadFileToServer(file: File) {
    setUploading(true);
    setErrorMsg(null);
    setUploadSourceInfo(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        url?: string;
        storage?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Gagal mengunggah video.");
      }
      setRawVideoUrl(data.url);
      setUploadSourceInfo(`Video diunggah (${data.storage}): ${data.url}`);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, ""));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload video gagal.");
    } finally {
      setUploading(false);
    }
  }

  async function handleGenerateDemoClip() {
    setUploading(true);
    setErrorMsg(null);
    try {
      const blob = await createDemoWebmBlob();
      const file = new File([blob], "demo-tiktok-clip.webm", {
        type: "video/webm",
      });
      await uploadFileToServer(file);
      if (!title.trim()) {
        setTitle("Demo Review Produk AI");
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal membuat klip sampel di browser."
      );
      setUploading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (title.trim().length < 3) {
      setErrorMsg("Judul proyek minimal 3 karakter.");
      return;
    }
    if (!rawVideoUrl.trim()) {
      setErrorMsg("Unggah file video atau masukkan URL video mentah terlebih dahulu.");
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitBrief({
        title: title.trim(),
        rawVideoUrl: rawVideoUrl.trim(),
        targetInstruction: targetInstruction.trim(),
      });
      setTitle("");
      setRawVideoUrl("");
      setUploadSourceInfo(null);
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
      <div className="w-full max-w-xl rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <Film className="h-5 w-5" />
            </div>
            <div>
              <h2 id="new-project-title" className="text-base font-semibold">
                Brief Proyek Baru ke CEO (Lantai 2)
              </h2>
              <p className="text-xs text-slate-400">
                Pipeline otomatis berhenti di QC (PENDING_APPROVAL) untuk persetujuan Owner.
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
              htmlFor="project-title-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Judul Proyek Konten
            </label>
            <input
              id="project-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Unboxing Setup Meja Kerja Minimalis"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 bg-slate-950/70 px-3.5 py-3 text-xs font-medium text-slate-200 transition-colors hover:border-sky-500 hover:bg-slate-900">
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              ) : (
                <Upload className="h-4 w-4 text-sky-400" />
              )}
              <span>{uploading ? "Mengunggah..." : "Upload File Video (MP4/WebM)"}</span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/ogg"
                className="hidden"
                disabled={uploading || submitting}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadFileToServer(file);
                }}
              />
            </label>

            <button
              type="button"
              onClick={handleGenerateDemoClip}
              disabled={uploading || submitting}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3.5 py-3 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span>Buat Video Sampel WebM (3s)</span>
            </button>
          </div>

          <div>
            <label
              htmlFor="raw-video-url-input"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <Link2 className="h-3.5 w-3.5 text-slate-400" />
              <span>Atau Masukkan URL Video Mentah</span>
            </label>
            <input
              id="raw-video-url-input"
              type="text"
              value={rawVideoUrl}
              onChange={(e) => setRawVideoUrl(e.target.value)}
              placeholder="https://... atau /uploads/video.mp4"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
            {uploadSourceInfo && (
              <p className="mt-1.5 text-[11px] text-emerald-400">{uploadSourceInfo}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="target-instruction-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Instruksi Target untuk CEO (Orchestrator)
            </label>
            <textarea
              id="target-instruction-input"
              rows={3}
              value={targetInstruction}
              onChange={(e) => setTargetInstruction(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            />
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
              <span>Kirim Brief & Jalankan Tim AI</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
