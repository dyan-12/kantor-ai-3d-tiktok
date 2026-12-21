import {
  createMemo,
  getProjectById,
  updateAgentStatus,
  updateProject,
} from "@/db/repository";
import {
  analyzeVideoWithGemini,
  generateTikTokCopyWithGemini,
} from "@/lib/gemini-service";
import { runVideoEditorStep } from "@/lib/video-editor";
import type { VideoProjectRecord } from "@/types/agency";

export type PipelineStage = "ANALYST" | "COPYWRITER" | "EDITOR" | "QC";

export async function advanceProjectStage(params: {
  projectId: string;
  stage: PipelineStage;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ project: VideoProjectRecord; warning?: string }> {
  const existing = await getProjectById(params.projectId);
  if (!existing) {
    throw new Error("Proyek tidak ditemukan.");
  }

  if (existing.status === "APPROVED" || existing.status === "PUBLISHED") {
    throw new Error("Proyek sudah disetujui/dipublikasikan dan tidak dapat dijalankan ulang.");
  }

  if (params.stage === "ANALYST") {
    await updateAgentStatus("ceo-orchestrator", "DONE");
    await updateAgentStatus("video-analyst", "WORKING");

    const targetInstruction =
      existing.geminiAnalysis?.targetInstruction ||
      "Cari 3 detik hook paling menarik dan rangkum inti konten untuk TikTok.";

    const { analysis, warning } = await analyzeVideoWithGemini({
      title: existing.title,
      rawVideoUrl: existing.rawVideoUrl,
      targetInstruction,
      apiKey: params.apiKey,
      model: params.model,
    });

    const updated = await updateProject(existing.id, {
      geminiAnalysis: analysis,
      status: "ANALYZING",
    });

    await updateAgentStatus("video-analyst", "DONE");
    await createMemo({
      projectId: existing.id,
      fromAgent: "Video Analyst",
      toAgent: "Script & Copywriter",
      message: `Analisis selesai (${analysis.highlights.length} highlight timestamp, mode ${analysis.mode}). Ide hook: "${analysis.hookIdea}"`,
    });

    return { project: updated!, warning };
  }

  if (params.stage === "COPYWRITER") {
    await updateAgentStatus("script-copywriter", "WORKING");
    const analysis = existing.geminiAnalysis;
    if (!analysis) {
      throw new Error("Video Analyst belum menyelesaikan analisis timestamp.");
    }

    const copy = await generateTikTokCopyWithGemini({
      title: existing.title,
      analysis,
      revisionNotes: existing.revisionNotes,
      apiKey: params.apiKey,
      model: params.model,
    });

    const updated = await updateProject(existing.id, {
      caption: copy.caption,
      hashtags: copy.hashtags,
      status: "EDITING",
    });

    await updateAgentStatus("script-copywriter", "DONE");
    await createMemo({
      projectId: existing.id,
      fromAgent: "Script & Copywriter",
      toAgent: "Video Editor",
      message: `Caption & hashtag TikTok siap (${copy.hashtags}). Lanjutkan pemotongan klip sesuai highlight utama.`,
    });

    return { project: updated! };
  }

  if (params.stage === "EDITOR") {
    await updateAgentStatus("video-editor", "WORKING");
    const { editedVideoUrl, ffmpegPlan } = await runVideoEditorStep({
      projectId: existing.id,
      rawVideoUrl: existing.rawVideoUrl,
      analysis: existing.geminiAnalysis,
      revisionNotes: existing.revisionNotes,
    });

    const nextAnalysis = existing.geminiAnalysis
      ? { ...existing.geminiAnalysis, ffmpegPlan }
      : null;

    const updated = await updateProject(existing.id, {
      editedVideoUrl,
      geminiAnalysis: nextAnalysis,
      status: "EDITING",
    });

    await updateAgentStatus("video-editor", "DONE");
    await createMemo({
      projectId: existing.id,
      fromAgent: "Video Editor",
      toAgent: "QC & Approval Officer",
      message: `${ffmpegPlan.engineNote} Durasi target: ${ffmpegPlan.durationSeconds} detik (${ffmpegPlan.aspectRatio}).`,
    });

    return { project: updated! };
  }

  // Stage === "QC": HUMAN-IN-THE-LOOP MANDATORY GATE
  await updateAgentStatus("qc-approval-officer", "WAITING_APPROVAL");
  await updateAgentStatus(
    "tiktok-publisher",
    "IDLE",
    "TikTok Publisher [Terkunci]"
  );

  const updated = await updateProject(existing.id, {
    status: "PENDING_APPROVAL",
  });

  await createMemo({
    projectId: existing.id,
    fromAgent: "QC & Approval Officer",
    toAgent: "Owner",
    message: `Laporan Pratinjau Siap Upload tersedia untuk ${existing.id}. Menunggu persetujuan manual Owner sebelum TikTok Publisher dapat dibuka.`,
  });

  return { project: updated! };
}
