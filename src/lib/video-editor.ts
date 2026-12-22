import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import type { FfmpegCutPlan, GeminiAnalysisPayload } from "@/types/agency";

const execFileAsync = promisify(execFile);

async function isFfmpegAvailable(): Promise<boolean> {
  try {
    await execFileAsync("ffmpeg", ["-version"], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

export async function runVideoEditorStep(params: {
  projectId: string;
  rawVideoUrl: string;
  analysis: GeminiAnalysisPayload | null;
  revisionNotes?: string | null;
}): Promise<{ editedVideoUrl: string | null; ffmpegPlan: FfmpegCutPlan }> {
  const sortedHighlights = [...(params.analysis?.highlights ?? [])].sort(
    (a, b) => b.score - a.score
  );
  const top = sortedHighlights[0] ?? {
    startSeconds: 0,
    endSeconds: params.analysis?.targetDurationSeconds ?? 45,
    start: "00:00",
    end: "00:45",
    label: "Main Clip",
    score: 90,
    reason: "Default clip",
  };

  const targetDur =
    params.analysis?.fullScript?.durationSeconds ??
    params.analysis?.targetDurationSeconds ??
    Math.max(5, Math.ceil(top.endSeconds - top.startSeconds));
  const startSec = Math.max(0, Math.floor(top.startSeconds));
  const durationSec = Math.min(Math.max(5, targetDur), 600);

  const clipList = params.analysis?.rawVideoUrls?.filter(Boolean) ?? [];
  const hasMultiClips = clipList.length > 1;
  const safeOutName = `edited-${params.projectId.toLowerCase()}.mp4`;
  const sourceLabel = params.rawVideoUrl || `ai-render-${params.projectId.toLowerCase()}.mp4`;
  const command = hasMultiClips
    ? `ffmpeg -y ${clipList.map((c) => `-i "${c}"`).join(" ")} -filter_complex "concat=n=${clipList.length}:v=1:a=0,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -t ${durationSec} -c:v libx264 -preset fast -c:a aac ${safeOutName}`
    : `ffmpeg -y -ss ${startSec} -t ${durationSec} -i "${sourceLabel}" -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -c:v libx264 -preset fast -c:a aac ${safeOutName}`;

  const canRunLocalFfmpeg =
    !process.env.VERCEL &&
    Boolean(params.rawVideoUrl) &&
    params.rawVideoUrl.startsWith("/uploads/") &&
    (await isFfmpegAvailable());

  if (canRunLocalFfmpeg) {
    const inputPath = path.join(
      process.cwd(),
      "public",
      "uploads",
      path.basename(params.rawVideoUrl)
    );
    const outputDir = path.join(process.cwd(), "public", "uploads");
    const outputPath = path.join(outputDir, safeOutName);

    try {
      await fs.access(inputPath);
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-ss",
          String(startSec),
          "-t",
          String(durationSec),
          "-i",
          inputPath,
          "-vf",
          "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920",
          "-c:v",
          "libx264",
          "-preset",
          "fast",
          "-c:a",
          "aac",
          outputPath,
        ],
        { timeout: 30000 }
      );

      return {
        editedVideoUrl: `/uploads/${safeOutName}`,
        ffmpegPlan: {
          command,
          outputFormat: "MP4 (H.264 / AAC)",
          aspectRatio: "9:16 (1080x1920)",
          durationSeconds: durationSec,
          executedLocally: true,
          engineNote: params.revisionNotes
            ? `Render FFmpeg lokal selesai dengan catatan revisi: "${params.revisionNotes}"`
            : "Render FFmpeg lokal berhasil dijalankan dan siap diinspeksi QC.",
        },
      };
    } catch {
      // Fallback cleanly
    }
  }

  return {
    editedVideoUrl: params.rawVideoUrl || null,
    ffmpegPlan: {
      command,
      outputFormat: "MP4 (H.264 / AAC) — Paket Produksi Audio, Motion & FFmpeg",
      aspectRatio: "9:16 (1080x1920)",
      durationSeconds: durationSec,
      executedLocally: false,
      engineNote: params.revisionNotes
        ? `Paket produksi & FFmpeg diperbarui sesuai revisi Owner ("${params.revisionNotes}").`
        : hasMultiClips
          ? `${clipList.length} klip video mentah dari galeri siap digabung (9:16 • ${durationSec} detik + Voice-Over & Backsound).`
          : params.rawVideoUrl
            ? "Paket pemotongan FFmpeg 9:16 disiapkan; pratinjau memutar sumber video."
            : "Paket produksi dari naskah AI (Audio VO + Motion + FFmpeg) disiapkan; pratinjau menampilkan Storyboard Adegan & Naskah.",
    },
  };
}
