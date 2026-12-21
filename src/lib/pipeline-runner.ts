import {
  createMemo,
  getProjectById,
  updateManyAgentsState,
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
    await updateManyAgentsState([
      {
        id: "ceo-orchestrator",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Memantau riset & analisis klip ${existing.id}`,
      },
      {
        id: "creative-director",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Menyetujui arahan visual untuk tim produksi",
      },
      {
        id: "video-analyst",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Memindai video "${existing.title}" via Gemini Multimodal`,
      },
      {
        id: "research-analyst-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Mengumpulkan referensi tren FYP & durasi ideal",
      },
    ]);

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

    await updateManyAgentsState([
      {
        id: "video-analyst",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Selesai tandai ${analysis.highlights.length} highlight timestamp`,
      },
      {
        id: "research-analyst-2",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Menyerahkan data tren audiens ke tim SEO & Naskah",
      },
    ]);

    await createMemo({
      projectId: existing.id,
      fromAgent: "Raka (Video Analyst)",
      toAgent: "Maya (Tim Riset) & Nadia (Penulis Naskah)",
      message: `Highlight ketemu! (${analysis.highlights.length} segmen, mode ${analysis.mode}). Hook utama di ${analysis.highlights[0]?.start ?? "00:00"}: "${analysis.hookIdea}"`,
    });

    return { project: updated!, warning };
  }

  if (params.stage === "COPYWRITER") {
    await updateManyAgentsState([
      {
        id: "seo-specialist-1",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Riset kata kunci TikTok untuk "${existing.title}"`,
      },
      {
        id: "seo-specialist-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyusun kombinasi hashtag niche & broad FYP",
      },
      {
        id: "script-copywriter",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menulis naskah, caption & call-to-action",
      },
      {
        id: "script-copywriter-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Meracik variasi kalimat hook 3 detik pertama",
      },
    ]);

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

    await updateManyAgentsState([
      {
        id: "seo-specialist-1",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Keyword pencarian TikTok terkunci",
      },
      {
        id: "seo-specialist-2",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Hashtag final: ${copy.hashtags}`,
      },
      {
        id: "script-copywriter",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Naskah & caption dikirim ke Lantai 2",
      },
      {
        id: "script-copywriter-2",
        status: "DONE",
        activity: "Ngopi",
        currentTask: "Hook selesai — rehat sejenak menunggu render",
      },
    ]);

    await createMemo({
      projectId: existing.id,
      fromAgent: "Nadia (Penulis Naskah) & Ilham (SEO)",
      toAgent: "Tim Lantai 2 (Suara, Motion, Editing)",
      message: `Naskah & tagar (${copy.hashtags}) beres! Tio & Fajar silakan masuk Studio Suara & Motion, lalu Bima finalisasi cut 9:16.`,
    });

    return { project: updated! };
  }

  if (params.stage === "EDITOR") {
    await updateManyAgentsState([
      {
        id: "audio-engineer-1",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Merekam & membersihkan vokal VO untuk ${existing.id}`,
      },
      {
        id: "audio-engineer-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyelaraskan SFX transisi whoosh & musik latar",
      },
      {
        id: "motion-designer-1",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menganimasikan judul hook 3 detik pertama",
      },
      {
        id: "motion-designer-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menempelkan subtitle dinamis & lower-third",
      },
      {
        id: "video-editor",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyusun paket FFmpeg 9:16 (1080x1920)",
      },
      {
        id: "video-editor-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Memotong jeda hening & merapikan pacing klip",
      },
    ]);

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

    await updateManyAgentsState([
      {
        id: "audio-engineer-1",
        status: "DONE",
        activity: "Istirahat",
        currentTask: "Track audio VO selesai dimixing",
      },
      {
        id: "audio-engineer-2",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "SFX sinkron dengan beat transisi",
      },
      {
        id: "motion-designer-1",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Layer motion hook telah digabungkan",
      },
      {
        id: "motion-designer-2",
        status: "DONE",
        activity: "Istirahat",
        currentTask: "Subtitle TikTok terpasang rapi",
      },
      {
        id: "video-editor",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Paket ${ffmpegPlan.aspectRatio} dikirim ke QC Sinta`,
      },
      {
        id: "video-editor-2",
        status: "DONE",
        activity: "Ngopi",
        currentTask: "Rough-cut selesai — menunggu review QC",
      },
    ]);

    await createMemo({
      projectId: existing.id,
      fromAgent: "Bima (Video Editor) & Tim Lantai 2",
      toAgent: "Sinta (QC & Approval Officer)",
      message: `${ffmpegPlan.engineNote} Durasi target: ${ffmpegPlan.durationSeconds} detik (${ffmpegPlan.aspectRatio}). Siap diinspeksi QC!`,
    });

    return { project: updated! };
  }

  // Stage === "QC": HUMAN-IN-THE-LOOP MANDATORY GATE
  await updateManyAgentsState([
    {
      id: "qc-approval-officer",
      status: "WAITING_APPROVAL",
      activity: "Kerja",
      currentTask: `Menahan rilis ${existing.id} — menunggu keputusan Owner`,
    },
    {
      id: "tiktok-publisher",
      status: "IDLE",
      activity: "Istirahat",
      currentTask: "Terminal TERKUNCI — menunggu persetujuan Owner",
      role: "TikTok Publisher [Terkunci]",
    },
  ]);

  const updated = await updateProject(existing.id, {
    status: "PENDING_APPROVAL",
  });

  await createMemo({
    projectId: existing.id,
    fromAgent: "Sinta (QC & Approval Officer)",
    toAgent: "Owner",
    message: `Laporan Pratinjau Siap Upload tersedia untuk ${existing.id}. Terminal Zeta tetap TERKUNCI sampai Owner klik "Setujui & Buka Kunci Publisher".`,
  });

  return { project: updated! };
}
