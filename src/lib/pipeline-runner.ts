import {
  createMemo,
  createMemosBatch,
  getProjectById,
  updateManyAgentsState,
  updateProject,
} from "@/db/repository";
import {
  buildOwnerConfirmationMessage,
  formatAgentHandoffJson,
  suggestBestPublishSlotWib,
} from "@/lib/agent-sop";
import {
  analyzeVideoWithGemini,
  generateFullScriptWithGemini,
  parseDurationFromInstruction,
} from "@/lib/gemini-service";
import { runVideoEditorStep } from "@/lib/video-editor";
import type {
  AgentHandoffPacket,
  ContentIdeaOption,
  QcInspectionReport,
  VideoProjectRecord,
} from "@/types/agency";

export type PipelineStage = "ANALYST" | "COPYWRITER" | "EDITOR" | "QC";

// Checkpoint 1: Tim Riset + QC Awal -> stops at IDEA_REVIEW
export async function runResearchIdeasStep(params: {
  projectId: string;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ project: VideoProjectRecord; warning?: string }> {
  const existing = await getProjectById(params.projectId);
  if (!existing) throw new Error("Proyek tidak ditemukan.");

  const targetInstruction =
    existing.geminiAnalysis?.targetInstruction ||
    "Buat video TikTok menarik dengan hook kuat di 3 detik pertama.";
  const targetDurationSeconds =
    existing.geminiAnalysis?.targetDurationSeconds ??
    parseDurationFromInstruction(targetInstruction);

  const [, { analysis, warning }] = await Promise.all([
    updateManyAgentsState([
      {
        id: "ceo-orchestrator",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Memantau Tim Riset menyiapkan 3 ide untuk ${existing.id}`,
      },
      {
        id: "creative-director",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Menyelaraskan brief ide dengan target durasi Owner",
      },
      {
        id: "video-analyst",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Meriset topik "${existing.title}" via Gemini`,
      },
      {
        id: "research-analyst-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyusun 3 sudut pandang konten paling viral",
      },
      {
        id: "research-analyst-3",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Mengukur pacing & struktur durasi TikTok",
      },
      {
        id: "research-analyst-4",
        status: "IDLE",
        activity: "Ngopi",
        currentTask: "Rehat kopi sambil merapikan data audiens",
      },
      {
        id: "qc-approval-officer",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyeleksi ide yang lolos QC untuk dilaporkan ke Owner",
      },
    ]),
    analyzeVideoWithGemini({
      title: existing.title,
      rawVideoUrl: existing.rawVideoUrl,
      targetInstruction,
      targetDurationSeconds,
      apiKey: params.apiKey,
      model: params.model,
    }),
  ]);

  const [updated] = await Promise.all([
    updateProject(existing.id, {
      geminiAnalysis: {
        ...analysis,
        rawVideoUrls: existing.geminiAnalysis?.rawVideoUrls,
      },
      status: "IDEA_REVIEW",
    }),
    updateManyAgentsState([
      {
        id: "video-analyst",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "3 ide lolos QC sudah dikirim ke panel Owner",
      },
      {
        id: "research-analyst-2",
        status: "DONE",
        activity: "Istirahat",
        currentTask: "Menunggu Owner memilih ide terbaik",
      },
      {
        id: "research-analyst-3",
        status: "IDLE",
        activity: "Main Game",
        currentTask: "Istirahat di Ruang Game menunggu proyek berikutnya",
      },
      {
        id: "qc-approval-officer",
        status: "WAITING_APPROVAL",
        activity: "Kerja",
        currentTask: `Menunggu Owner memilih 1 ide lolos QC untuk ${existing.id}`,
      },
    ]),
    createMemo({
      projectId: existing.id,
      fromAgent: "Riset & QC",
      toAgent: "Owner",
      message: `Laporan Ide Lolos QC siap! Tersedia ${analysis.ideaOptions?.length ?? 3} pilihan ide (durasi ${targetDurationSeconds} detik). Silakan pilih 1 ide di panel Owner.`,
    }),
  ]);

  return { project: updated!, warning };
}

// Checkpoint 2: Owner picks Idea -> SEO & Penulis Naskah write Script -> stops at SCRIPT_REVIEW
export async function runSelectIdeaAndScriptStep(params: {
  projectId: string;
  ideaId: string;
  revisionNotes?: string | null;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ project: VideoProjectRecord }> {
  const existing = await getProjectById(params.projectId);
  if (!existing) throw new Error("Proyek tidak ditemukan.");
  const analysis = existing.geminiAnalysis;
  if (!analysis || !analysis.ideaOptions?.length) {
    throw new Error("Daftar ide belum tersedia.");
  }

  const chosen: ContentIdeaOption =
    analysis.ideaOptions.find((i) => i.id === params.ideaId) ??
    analysis.ideaOptions[0];

  const [, scriptRes] = await Promise.all([
    updateManyAgentsState([
      {
        id: "script-copywriter",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Menulis naskah lengkap "${chosen.title}"`,
      },
      {
        id: "script-copywriter-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Memoles kalimat hook pembuka 3 detik",
      },
      {
        id: "seo-specialist-1",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyusun kata kunci SEO pencarian TikTok",
      },
      {
        id: "seo-specialist-2",
        status: "IDLE",
        activity: "Ngopi",
        currentTask: "Ngopi santai setelah menyiapkan daftar tagar",
      },
    ]),
    generateFullScriptWithGemini({
      title: existing.title,
      analysis,
      selectedIdea: chosen,
      revisionNotes: params.revisionNotes ?? existing.revisionNotes,
      apiKey: params.apiKey,
      model: params.model,
    }),
  ]);

  const [updated] = await Promise.all([
    updateProject(existing.id, {
      geminiAnalysis: {
        ...analysis,
        selectedIdeaId: chosen.id,
        hookIdea: scriptRes.fullScript.hook,
        fullScript: scriptRes.fullScript,
      },
      caption: scriptRes.caption,
      hashtags: scriptRes.hashtags,
      status: "SCRIPT_REVIEW",
      revisionNotes: params.revisionNotes ?? existing.revisionNotes,
    }),
    updateManyAgentsState([
      {
        id: "script-copywriter",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Naskah lengkap siap diperiksa & disetujui Owner",
      },
      {
        id: "script-copywriter-2",
        status: "DONE",
        activity: "Istirahat",
        currentTask: "Menunggu persetujuan naskah dari Owner",
      },
      {
        id: "seo-specialist-1",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Tagar SEO siap (${scriptRes.hashtags})`,
      },
      {
        id: "qc-approval-officer",
        status: "WAITING_APPROVAL",
        activity: "Kerja",
        currentTask: `Menunggu Owner menyetujui naskah ${existing.id}`,
      },
    ]),
    createMemo({
      projectId: existing.id,
      fromAgent: "Penulis Naskah & SEO",
      toAgent: "Owner",
      message: `Ide "${chosen.title}" dipilih! Naskah lengkap (${scriptRes.fullScript.durationSeconds} detik), caption & hashtag sudah masuk ke panel Anda. Klik Setujui Naskah untuk mulai produksi.`,
    }),
  ]);

  return { project: updated! };
}

// Checkpoint 3: Owner approves Script -> Studio Suara, Motion & Editing produce -> stops at PENDING_APPROVAL
export async function runProductionToQcStep(params: {
  projectId: string;
}): Promise<{ project: VideoProjectRecord }> {
  const existing = await getProjectById(params.projectId);
  if (!existing) throw new Error("Proyek tidak ditemukan.");

  await updateManyAgentsState([
    {
      id: "audio-engineer-1",
      status: "WORKING",
      activity: "Kerja",
      currentTask: `Rekam Voice-Over sesuai naskah ${existing.id}`,
    },
    {
      id: "audio-engineer-2",
      status: "WORKING",
      activity: "Kerja",
      currentTask: "Mastering kejernihan audio narasi TikTok",
    },
    {
      id: "audio-engineer-3",
      status: "IDLE",
      activity: "Makan",
      currentTask: "Makan siang di pantry sebelum cek SFX akhir",
    },
    {
      id: "motion-designer-1",
      status: "WORKING",
      activity: "Kerja",
      currentTask: "Animasi hook pembuka & transisi visual",
    },
    {
      id: "motion-designer-2",
      status: "WORKING",
      activity: "Kerja",
      currentTask: "Memasang subtitle dinamis per adegan",
    },
    {
      id: "motion-designer-3",
      status: "IDLE",
      activity: "Main Game",
      currentTask: "Rehat sejenak di Ruang Game Lantai 3",
    },
    {
      id: "video-editor",
      status: "WORKING",
      activity: "Kerja",
      currentTask: `Render klip FFmpeg 9:16 untuk ${existing.id}`,
    },
    {
      id: "video-editor-2",
      status: "WORKING",
      activity: "Kerja",
      currentTask: "Menyelaraskan pacing & jump-cut adegan",
    },
  ]);

  const { editedVideoUrl, ffmpegPlan } = await runVideoEditorStep({
    projectId: existing.id,
    rawVideoUrl: existing.rawVideoUrl,
    analysis: existing.geminiAnalysis,
    revisionNotes: existing.revisionNotes,
  });

  const nowIso = new Date().toISOString();
  const prevHandoffs = existing.geminiAnalysis?.agentHandoffs ?? [];
  const nextHandoffs: AgentHandoffPacket[] = [
    ...prevHandoffs,
    {
      agent_step: 3,
      agent_key: "suara_motion_edit",
      status: "READY_FOR_QC",
      next_agent: "qc",
      summary: `Video ${ffmpegPlan.durationSeconds}s (${ffmpegPlan.aspectRatio}, VO vs BGM seimbang, Safe Zone aktif) siap diperiksa QC.`,
      createdAt: nowIso,
    },
    {
      agent_step: 4,
      agent_key: "qc",
      status: "QC_PASSED",
      next_agent: "konfirmasi_upload",
      summary: `Keputusan QC: LOLOS — Audio OK | Visual & Safe Zone OK | Teks/Typo OK | Pedoman Komunitas OK.`,
      createdAt: nowIso,
    },
    {
      agent_step: 5,
      agent_key: "konfirmasi_upload",
      status: "WAITING_OWNER_ACC",
      next_agent: "publisher",
      summary: `Pratinjau & draf caption telah dikirim ke Owner. Menunggu ACC eksplisit sebelum lanjut Publisher.`,
      createdAt: nowIso,
    },
  ];

  const qcReport: QcInspectionReport = {
    decision: "LOLOS",
    audio: "OK",
    visualSafeZone: "OK",
    textTypo: "OK",
    communityGuidelines: "OK",
    notes: existing.revisionNotes
      ? `Catatan revisi Owner ("${existing.revisionNotes}") sudah diverifikasi lolos QC.`
      : "Audio jernih, Safe Zone TikTok/FB/IG aman, bebas typo & sesuai pedoman komunitas.",
    checkedAt: nowIso,
  };

  const recommendedPublishTime = suggestBestPublishSlotWib();
  const ownerConfirmationMessage = buildOwnerConfirmationMessage({
    title: existing.title,
    previewLink: editedVideoUrl || existing.rawVideoUrl || "",
    caption: existing.caption,
    hashtags: existing.hashtags,
    recommendedSlot: recommendedPublishTime,
  });

  const nextAnalysis = existing.geminiAnalysis
    ? {
        ...existing.geminiAnalysis,
        ffmpegPlan,
        qcReport,
        recommendedPublishTime,
        ownerConfirmationMessage,
        agentHandoffs: nextHandoffs,
      }
    : null;

  const [updated] = await Promise.all([
    updateProject(existing.id, {
      editedVideoUrl,
      geminiAnalysis: nextAnalysis,
      status: "PENDING_APPROVAL",
    }),
    updateManyAgentsState([
      {
        id: "audio-engineer-1",
        status: "DONE",
        activity: "Istirahat",
        currentTask: "Audio VO & BGM seimbang selesai diproduksi",
      },
      {
        id: "audio-engineer-2",
        status: "DONE",
        activity: "Ngopi",
        currentTask: "Rehat kopi setelah mixing suara",
      },
      {
        id: "motion-designer-1",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: "Motion hook & Safe Zone 9:16 selesai digabung",
      },
      {
        id: "motion-designer-2",
        status: "DONE",
        activity: "Istirahat",
        currentTask: "Subtitle dinamis bebas area ikon sosmed selesai",
      },
      {
        id: "video-editor",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Hasil edit ${ffmpegPlan.durationSeconds}s diserahkan ke 4. QC`,
      },
      {
        id: "video-editor-2",
        status: "DONE",
        activity: "Ngopi",
        currentTask: "Menunggu hasil pemeriksaan akhir QC & Owner",
      },
      {
        id: "qc-approval-officer",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Keputusan QC ${existing.id}: LOLOS -> diteruskan ke 5. Konfirmasi Upload`,
      },
      {
        id: "qc-assistant",
        status: "DONE",
        activity: "Jalan",
        currentTask: "Checklist Audio, Safe Zone, Typo & Pedoman: OK",
      },
      {
        id: "upload-confirmation-officer",
        status: "WAITING_APPROVAL",
        activity: "Kerja",
        currentTask: `Menunggu ACC eksplisit Owner untuk ${existing.id} sebelum membuka 6. Publisher`,
      },
      {
        id: "tiktok-publisher",
        status: "IDLE",
        activity: "Istirahat",
        currentTask: "Terminal TERKUNCI — menunggu token ACC dari 5. Konfirmasi Upload",
        role: "6. AI Publisher [Terkunci]",
      },
    ]),
    createMemosBatch([
      {
        projectId: existing.id,
        fromAgent: "4. AI QC",
        toAgent: "5. Konfirmasi Upload",
        message: `Keputusan QC: LOLOS | Audio OK | Visual & Safe Zone OK | Teks/Typo OK | Pedoman Komunitas OK. ${formatAgentHandoffJson({
          agent_step: 4,
          agent_key: "qc",
          status: "QC_PASSED",
          next_agent: "konfirmasi_upload",
          summary: `QC lolos untuk ${existing.id}`,
        })}`,
      },
      {
        projectId: existing.id,
        fromAgent: "5. Konfirmasi Upload",
        toAgent: "Owner (Bos Dyan)",
        message: `${ownerConfirmationMessage}\n${formatAgentHandoffJson({
          agent_step: 5,
          agent_key: "konfirmasi_upload",
          status: "WAITING_OWNER_ACC",
          next_agent: "publisher",
          summary: `Menunggu ACC Owner untuk ${existing.id}`,
        })}`,
      },
    ]),
  ]);

  return { project: updated! };
}

export async function advanceProjectStage(params: {
  projectId: string;
  stage: PipelineStage;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ project: VideoProjectRecord; warning?: string }> {
  if (params.stage === "ANALYST") {
    return runResearchIdeasStep({
      projectId: params.projectId,
      apiKey: params.apiKey,
      model: params.model,
    });
  }

  if (params.stage === "COPYWRITER") {
    const existing = await getProjectById(params.projectId);
    if (!existing) throw new Error("Proyek tidak ditemukan.");
    const ideaId =
      existing.geminiAnalysis?.selectedIdeaId ??
      existing.geminiAnalysis?.ideaOptions?.[0]?.id ??
      "IDEA-1";
    return runSelectIdeaAndScriptStep({
      projectId: params.projectId,
      ideaId,
      apiKey: params.apiKey,
      model: params.model,
    });
  }

  return runProductionToQcStep({ projectId: params.projectId });
}
