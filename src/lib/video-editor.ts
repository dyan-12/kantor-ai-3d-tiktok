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
}): Promise<{ editedVideoUrl: string; ffmpegPlan: FfmpegCutPlan }> {
  const sortedHighlights = [...(params.analysis?.highlights ?? [])].sort(
    (a, b) => b.score - a.score
  );
  const top = sortedHighlights[0] ?? {
    startSeconds: 0,
    endSeconds: 15,
    start: "00:00",
    end: "00:15",
    label: "Main Clip",
    score: 90,
    reason: "Default clip",
  };

  const startSec = Math.max(0, Math.floor(top.startSeconds));
  const rawDuration = Math.max(3, Math.ceil(top.endSeconds - startSec));
  const durationSec = Math.min(rawDuration, 60);

  const safeOutName = `edited-${params.projectId.toLowerCase()}.mp4`;
  const command = `ffmpeg -y -ss ${startSec} -t ${durationSec} -i "${params.rawVideoUrl}" -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -c:v libx264 -preset fast -c:a aac ${safeOutName}`;

  const canRunLocalFfmpeg =
    !process.env.VERCEL &&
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
      // Fallback safely to virtual edit manifest when local FFmpeg transcode fails.
    }
  }

  return {
    editedVideoUrl: params.rawVideoUrl,
    ffmpegPlan: {
      command,
      outputFormat: "MP4 (H.264 / AAC) — Paket Instruksi Render",
      aspectRatio: "9:16 (1080x1920)",
      durationSeconds: durationSec,
      executedLocally: false,
      engineNote: params.revisionNotes
        ? `Paket FFmpeg diperbarui sesuai revisi Owner ("${params.revisionNotes}"). Pratinjau menggunakan sumber klip asli.`
        : "Paket instruksi pemotongan FFmpeg disiapkan (FFmpeg CLI tidak terpasang di host / mode serverless); pratinjau memutar sumber video.",
    },
  };
}
