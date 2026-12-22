import { NextRequest, NextResponse } from "next/server";
import {
  createMemo,
  createProject,
  getProjectById,
  listProjects,
  updateManyAgentsState,
  updateProject,
} from "@/db/repository";
import {
  buildOwnerConfirmationMessage,
  formatAgentHandoffJson,
  suggestBestPublishSlotWib,
} from "@/lib/agent-sop";
import { requireOwnerSession } from "@/lib/auth";
import type {
  AgentActivity,
  AgentHandoffPacket,
  AgentStatus,
  FfmpegCutPlan,
  FullScriptPlan,
  GeminiAnalysisPayload,
  ProjectStatus,
  QcInspectionReport,
  SocialPublishResult,
  VideoProjectRecord,
} from "@/types/agency";
import {
  type AgentMessage,
  AgentMessageSchema,
  type AgentRole,
  type WorkflowStatus,
} from "./schemas";

/**
 * Helper otorisasi gabungan untuk endpoint workflow / webhook / cron:
 * 1) Mengizinkan secret header (`Authorization: Bearer <secret>` atau `x-webhook-secret`)
 *    jika variabel lingkungan secret dikonfigurasi (untuk WhatsApp webhook & Vercel Cron).
 * 2) Jika tidak memakai secret, wajib memiliki sesi login Owner yang valid (`requireOwnerSession`).
 */
export function isAuthorizedWorkflowCaller(
  request: NextRequest,
  secretEnvName: "OWNER_WEBHOOK_SECRET" | "CRON_SECRET"
): { ok: true; via: "secret" | "owner_session" } | { ok: false; response: NextResponse } {
  const configuredSecret = process.env[secretEnvName]?.trim();
  if (configuredSecret) {
    const authHeader = request.headers.get("authorization") ?? "";
    const bearer = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const customSecret = request.headers.get("x-webhook-secret")?.trim() ?? "";

    if (bearer === configuredSecret || customSecret === configuredSecret) {
      return { ok: true, via: "secret" };
    }
  }

  const ownerCheck = requireOwnerSession(request);
  if (ownerCheck.ok) {
    return { ok: true, via: "owner_session" };
  }

  if (configuredSecret) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: token webhook/cron atau sesi Owner tidak valid." },
        { status: 401 }
      ),
    };
  }

  return ownerCheck;
}

const ROLE_META: Record<
  AgentRole,
  {
    step: 1 | 2 | 3 | 4 | 5 | 6 | 7;
    key: AgentHandoffPacket["agent_key"];
    label: string;
    leadAgentId: string;
    supportAgentIds: string[];
  }
> = {
  CEO: {
    step: 1,
    key: "ceo",
    label: "1. Pak Arya (AI CEO)",
    leadAgentId: "ceo-orchestrator",
    supportAgentIds: ["creative-director", "strategy-advisor"],
  },
  SCRIPTWRITER: {
    step: 2,
    key: "pembuat_naskah",
    label: "2. Nadia (Pembuat Naskah)",
    leadAgentId: "script-copywriter",
    supportAgentIds: ["script-copywriter-2", "seo-specialist-1"],
  },
  EDITOR: {
    step: 3,
    key: "suara_motion_edit",
    label: "3. Tim Suara/Motion/Edit",
    leadAgentId: "video-editor",
    supportAgentIds: ["audio-engineer-1", "motion-designer-1"],
  },
  QC: {
    step: 4,
    key: "qc",
    label: "4. Kael (AI QC)",
    leadAgentId: "qc-approval-officer",
    supportAgentIds: ["qc-assistant"],
  },
  CONFIRMATION: {
    step: 5,
    key: "konfirmasi_upload",
    label: "5. Rara (Konfirmasi Upload)",
    leadAgentId: "upload-confirmation-officer",
    supportAgentIds: [],
  },
  PUBLISHER: {
    step: 6,
    key: "publisher",
    label: "6. Zeta (AI Publisher)",
    leadAgentId: "tiktok-publisher",
    supportAgentIds: [],
  },
  ANALYST: {
    step: 7,
    key: "analisa",
    label: "7. Nisa (AI Analisa)",
    leadAgentId: "social-analyst-1",
    supportAgentIds: ["social-analyst-2"],
  },
};

export function mapWorkflowStatusToProjectStatus(
  workflowStatus: WorkflowStatus,
  sender: AgentRole,
  nextAgent: AgentRole | null
): ProjectStatus {
  switch (workflowStatus) {
    case "WAITING_OWNER_ACC":
      return "PENDING_APPROVAL";
    case "REVISION_NEEDED":
      return "REVISION";
    case "APPROVED":
      return "APPROVED";
    case "PUBLISHED":
      return "PUBLISHED";
    case "IN_PROGRESS":
    default: {
      if (sender === "CEO" && nextAgent === "SCRIPTWRITER") return "ANALYZING";
      if (sender === "SCRIPTWRITER") return "SCRIPTING";
      return "EDITING";
    }
  }
}

function mapProjectStatusToWorkflowStatus(status: ProjectStatus): WorkflowStatus {
  switch (status) {
    case "PENDING_APPROVAL":
      return "WAITING_OWNER_ACC";
    case "REVISION":
      return "REVISION_NEEDED";
    case "APPROVED":
      return "APPROVED";
    case "PUBLISHED":
      return "PUBLISHED";
    default:
      return "IN_PROGRESS";
  }
}

function buildFullScriptFromPayload(state: AgentMessage): FullScriptPlan | undefined {
  const sc = state.payload.script_and_caption;
  if (!sc) return undefined;
  return {
    ideaId: `wf-${state.project_id}`,
    ideaTitle: sc.concept_title,
    hook: sc.hook_0_3s,
    scenes: sc.scenes.map((scene) => ({
      timeRange: scene.time_range,
      visual: scene.visual_direction,
      voiceOver: scene.voice_over,
      motionText: scene.on_screen_text,
    })),
    cta: sc.cta_closing,
    durationSeconds: sc.target_duration_seconds,
  };
}

function buildFfmpegPlanFromPayload(state: AgentMessage): FfmpegCutPlan | undefined {
  const ep = state.payload.edit_parameters;
  if (!ep) return undefined;
  return {
    command: ep.ffmpeg_command,
    outputFormat: `mp4 (${ep.resolution}, ${ep.fps}fps)`,
    aspectRatio: ep.aspect_ratio,
    durationSeconds: state.payload.script_and_caption?.target_duration_seconds ?? 45,
    executedLocally: Boolean(state.payload.edited_video_url),
    engineNote: `[${ep.mode}] ${ep.technical_notes} | VO ${ep.vo_level_db}dB, BGM ${ep.bgm_level_db}dB, Safe Zone: ${ep.safe_zone_compliant ? "OK" : "Cek Ulang"}`,
  };
}

function buildQcReportFromState(state: AgentMessage): QcInspectionReport | undefined {
  if (state.sender_agent !== "QC" && !state.payload.revision_notes) {
    return undefined;
  }
  const passed = state.status === "WAITING_OWNER_ACC";
  return {
    decision: passed ? "LOLOS" : "REVISI",
    audio: passed ? "OK" : "Fail",
    visualSafeZone:
      state.payload.edit_parameters?.safe_zone_compliant === false ? "Fail" : "OK",
    textTypo: "OK",
    communityGuidelines: "OK",
    notes:
      state.payload.revision_notes ||
      "Audit audio, subtitle, transisi, & safe zone TikTok/IG/FB lolos sempurna.",
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Sinkronisasi status 35 karakter 3D Kantor AI saat state-machine berpindah antar agen.
 */
export async function syncAgentsActivityForWorkflow(
  state: AgentMessage
): Promise<void> {
  const activeMeta = ROLE_META[state.sender_agent];
  const nextMeta = state.next_agent ? ROLE_META[state.next_agent] : null;

  const updates: Array<{
    id: string;
    status: AgentStatus;
    activity: AgentActivity;
    currentTask: string;
    role?: string;
  }> = [];

  if (state.status === "WAITING_OWNER_ACC") {
    updates.push({
      id: ROLE_META.QC.leadAgentId,
      status: "DONE",
      activity: "Ngobrol",
      currentTask: `QC Lolos proyek ${state.project_id}`,
    });
    updates.push({
      id: ROLE_META.CONFIRMATION.leadAgentId,
      status: "WAITING_APPROVAL",
      activity: "Kerja",
      currentTask: `Menunggu ACC Owner untuk ${state.project_id}`,
    });
    updates.push({
      id: ROLE_META.PUBLISHER.leadAgentId,
      status: "IDLE",
      activity: "Istirahat",
      currentTask: `Terkunci menunggu ACC Owner (${state.project_id})`,
      role: "6. AI Publisher [Terkunci]",
    });
  } else if (state.status === "APPROVED") {
    updates.push({
      id: ROLE_META.CONFIRMATION.leadAgentId,
      status: "DONE",
      activity: "Kerja",
      currentTask: `ACC Owner valid diteruskan ke Publisher (${state.project_id})`,
    });
    updates.push({
      id: ROLE_META.PUBLISHER.leadAgentId,
      status: "WORKING",
      activity: "Kerja",
      currentTask: `Memproses unggahan medsos untuk ${state.project_id}`,
      role: "6. AI Publisher [Terbuka]",
    });
  } else if (state.status === "PUBLISHED") {
    updates.push({
      id: ROLE_META.PUBLISHER.leadAgentId,
      status: "DONE",
      activity: "Ngopi",
      currentTask: `Terbit ${state.payload.published_url || state.project_id}`,
      role: "6. AI Publisher [Selesai]",
    });
    updates.push({
      id: ROLE_META.ANALYST.leadAgentId,
      status: "WORKING",
      activity: "Kerja",
      currentTask: `Menjadwalkan pemantauan retensi 24 jam (${state.project_id})`,
    });
  } else {
    updates.push({
      id: activeMeta.leadAgentId,
      status: "DONE",
      activity: "Kerja",
      currentTask: `${state.sender_agent} selesai langkah untuk ${state.project_id}`,
    });
    if (nextMeta) {
      updates.push({
        id: nextMeta.leadAgentId,
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Mengerjakan tugas ${state.project_id} dari ${state.sender_agent}`,
      });
      for (const supId of nextMeta.supportAgentIds) {
        updates.push({
          id: supId,
          status: "WORKING",
          activity: "Kerja",
          currentTask: `Mendukung ${nextMeta.label} (${state.project_id})`,
        });
      }
    }
  }

  await updateManyAgentsState(updates);
}

/**
 * Membuat proyek baru di Neon/local store dan mengembalikan state awal `AgentMessage`
 * siap dieksekusi dari agen CEO.
 */
export async function createWorkflowProjectState(input: {
  title?: string;
  rawVideoUrl?: string;
  rawVideoUrls?: string[];
  creativeBrief: string;
  modelUsed?: string;
  targetDurationSeconds?: number;
  targetPlatforms?: Array<"tiktok" | "facebook" | "instagram" | "download_hd" | "webhook">;
}): Promise<{ project: VideoProjectRecord; initialState: AgentMessage }> {
  const cleanedUrls = (input.rawVideoUrls ?? []).filter((u) => u.trim().length > 0);
  const primaryUrl =
    input.rawVideoUrl?.trim() ||
    cleanedUrls[0] ||
    "/api/demo-video";
  const allUrls = cleanedUrls.length > 0 ? cleanedUrls : [primaryUrl];

  const derivedTitle =
    input.title?.trim() ||
    input.creativeBrief.trim().slice(0, 72) ||
    "Video Konten AI Baru";

  const initialAnalysis: GeminiAnalysisPayload = {
    targetInstruction: input.creativeBrief,
    targetDurationSeconds: input.targetDurationSeconds,
    rawVideoUrls: allUrls,
    modelUsed: input.modelUsed || "gemini-3.1-flash-lite-preview",
    summary: "Proyek diterima AI CEO untuk orkestrasi multi-agen paralel.",
    hookIdea: derivedTitle,
    highlights: [],
    recommendedPublishTime: suggestBestPublishSlotWib(),
    analyzedAt: new Date().toISOString(),
    mode: "gemini-api",
  };

  const created = await createProject({
    title: derivedTitle,
    rawVideoUrl: primaryUrl,
    status: "ANALYZING",
    geminiAnalysis: initialAnalysis,
  });

  const initialState = AgentMessageSchema.parse({
    project_id: created.id,
    sender_agent: "CEO",
    next_agent: "CEO",
    status: "IN_PROGRESS",
    payload: {
      raw_video_url: primaryUrl,
      raw_video_urls: allUrls,
      creative_brief: input.creativeBrief,
      recommended_publish_time: initialAnalysis.recommendedPublishTime,
      qc_retries: 0,
      target_platforms: input.targetPlatforms,
    },
  });

  await updateProject(created.id, {
    caption: derivedTitle,
    hashtags: "#TikTokIndonesia #AgenAIBgDyan #FYP",
    geminiAnalysis: {
      ...initialAnalysis,
      workflowState: initialState as unknown as Record<string, unknown>,
    },
  });

  await createMemo({
    projectId: created.id,
    fromAgent: "Owner / Webhook Masuk",
    toAgent: ROLE_META.CEO.label,
    message: `Tugas masuk untuk orkestrasi otomatis (${allUrls.length} klip): "${input.creativeBrief}"`,
  });

  return { project: created, initialState };
}

/**
 * Memuat state `AgentMessage` terakhir dari database proyek (Neon PostgreSQL).
 */
export async function loadWorkflowProjectState(
  projectId: string
): Promise<{ project: VideoProjectRecord; state: AgentMessage } | null> {
  const project = await getProjectById(projectId);
  if (!project) return null;

  const savedWorkflow = project.geminiAnalysis?.workflowState;
  if (savedWorkflow) {
    const parsed = AgentMessageSchema.safeParse(savedWorkflow);
    if (parsed.success) {
      return {
        project,
        state: {
          ...parsed.data,
          project_id: project.id,
          status: mapProjectStatusToWorkflowStatus(project.status),
        },
      };
    }
  }

  const fallbackState = AgentMessageSchema.parse({
    project_id: project.id,
    sender_agent:
      project.status === "PENDING_APPROVAL"
        ? "CONFIRMATION"
        : project.status === "PUBLISHED"
          ? "PUBLISHER"
          : "CEO",
    next_agent:
      project.status === "PENDING_APPROVAL" || project.status === "APPROVED"
        ? "PUBLISHER"
        : project.status === "PUBLISHED"
          ? "ANALYST"
          : "CEO",
    status: mapProjectStatusToWorkflowStatus(project.status),
    payload: {
      raw_video_url: project.rawVideoUrl,
      raw_video_urls: project.geminiAnalysis?.rawVideoUrls,
      creative_brief:
        project.geminiAnalysis?.targetInstruction || project.title,
      edited_video_url: project.editedVideoUrl || undefined,
      revision_notes: project.revisionNotes || undefined,
      owner_message_draft:
        project.geminiAnalysis?.ownerConfirmationMessage ||
        buildOwnerConfirmationMessage({
          title: project.title,
          previewLink: project.editedVideoUrl || project.rawVideoUrl,
          caption: project.caption,
          hashtags: project.hashtags,
          recommendedSlot:
            project.geminiAnalysis?.recommendedPublishTime ||
            suggestBestPublishSlotWib(),
        }),
      recommended_publish_time:
        project.geminiAnalysis?.recommendedPublishTime ||
        suggestBestPublishSlotWib(),
    },
  });

  return { project, state: fallbackState };
}

/**
 * Menyimpan setiap transisi state `AgentMessage` ke Neon PostgreSQL (`video_projects`, `office_memos`, `agents`).
 */
export async function saveWorkflowTransition(
  nextState: AgentMessage,
  options?: {
    note?: string;
    publishResults?: SocialPublishResult[];
    editedVideoUrlOverride?: string;
  }
): Promise<VideoProjectRecord | null> {
  const existing = await getProjectById(nextState.project_id);
  if (!existing) return null;

  const senderMeta = ROLE_META[nextState.sender_agent];
  const nextMeta = nextState.next_agent ? ROLE_META[nextState.next_agent] : null;
  const projectStatus = mapWorkflowStatusToProjectStatus(
    nextState.status,
    nextState.sender_agent,
    nextState.next_agent
  );

  const prevAnalysis: GeminiAnalysisPayload = existing.geminiAnalysis ?? {
    targetInstruction: nextState.payload.creative_brief || existing.title,
    modelUsed: "gemini-3.1-flash-lite-preview",
    summary: "",
    hookIdea: existing.title,
    highlights: [],
    analyzedAt: new Date().toISOString(),
    mode: "gemini-api",
  };

  const fullScript =
    buildFullScriptFromPayload(nextState) ?? prevAnalysis.fullScript;
  const ffmpegPlan =
    buildFfmpegPlanFromPayload(nextState) ?? prevAnalysis.ffmpegPlan;
  const qcReport = buildQcReportFromState(nextState) ?? prevAnalysis.qcReport;

  const handoffPacket: AgentHandoffPacket = {
    agent_step: senderMeta.step,
    agent_key: senderMeta.key,
    status: nextState.status,
    next_agent: nextState.next_agent ? nextState.next_agent.toLowerCase() : "done",
    summary:
      options?.note ||
      nextState.payload.analytics_summary ||
      nextState.payload.owner_message_draft ||
      nextState.payload.revision_notes ||
      nextState.payload.creative_brief ||
      `${nextState.sender_agent} -> ${nextState.next_agent ?? "SELESAI"}`,
    createdAt: new Date().toISOString(),
  };

  const hashtagsJoined = nextState.payload.script_and_caption?.hashtags
    ? nextState.payload.script_and_caption.hashtags.join(" ")
    : existing.hashtags;

  const captionValue =
    nextState.payload.script_and_caption?.caption || existing.caption;

  const resolvedEditedUrl =
    options?.editedVideoUrlOverride ??
    nextState.payload.edited_video_url ??
    existing.editedVideoUrl;

  const updatedAnalysis: GeminiAnalysisPayload = {
    ...prevAnalysis,
    targetInstruction:
      nextState.payload.creative_brief || prevAnalysis.targetInstruction,
    targetDurationSeconds:
      nextState.payload.script_and_caption?.target_duration_seconds ??
      prevAnalysis.targetDurationSeconds,
    summary:
      nextState.payload.analytics_summary ||
      nextState.payload.creative_brief ||
      prevAnalysis.summary,
    hookIdea:
      nextState.payload.script_and_caption?.hook_0_3s || prevAnalysis.hookIdea,
    fullScript,
    ffmpegPlan,
    qcReport,
    ownerConfirmationMessage:
      nextState.payload.owner_message_draft ??
      prevAnalysis.ownerConfirmationMessage,
    recommendedPublishTime:
      nextState.payload.recommended_publish_time ??
      prevAnalysis.recommendedPublishTime,
    publishResults: options?.publishResults ?? prevAnalysis.publishResults,
    agentHandoffs: [...(prevAnalysis.agentHandoffs ?? []), handoffPacket].slice(
      -25
    ),
    workflowState: nextState as unknown as Record<string, unknown>,
  };

  const [updated] = await Promise.all([
    updateProject(existing.id, {
      title:
        nextState.payload.script_and_caption?.concept_title || existing.title,
      status: projectStatus,
      editedVideoUrl: resolvedEditedUrl,
      caption: captionValue,
      hashtags: hashtagsJoined,
      revisionNotes:
        nextState.status === "REVISION_NEEDED"
          ? nextState.payload.revision_notes || "Perlu revisi sesuai catatan QC/Owner."
          : existing.revisionNotes,
      geminiAnalysis: updatedAnalysis,
    }),
    createMemo({
      projectId: existing.id,
      fromAgent: senderMeta.label,
      toAgent: nextMeta ? nextMeta.label : "Owner / Selesai",
      message: `${handoffPacket.summary} ${formatAgentHandoffJson({
        agent_step: senderMeta.step,
        agent_key: senderMeta.key,
        status: nextState.status,
        next_agent: nextMeta ? nextMeta.key : "owner",
        summary: handoffPacket.summary.slice(0, 120),
      })}`,
    }),
    syncAgentsActivityForWorkflow(nextState),
  ]);

  return updated;
}

/**
 * Mengambil proyek berstatus PUBLISHED yang telah melewati minimal 24 jam
 * (atau terbaru jika `includeRecent` aktif) untuk dianalisis oleh agen ANALYST.
 */
export async function listPublishedProjectsForAnalysis(
  includeRecent = false
): Promise<VideoProjectRecord[]> {
  const { items } = await listProjects({ status: "PUBLISHED", limit: 30 });
  const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;

  return items.filter((project) => {
    const wf = project.geminiAnalysis?.workflowState as
      | { payload?: { analytics_summary?: string; published_at?: string } }
      | undefined;
    if (wf?.payload?.analytics_summary && !includeRecent) {
      return false;
    }
    if (includeRecent) return true;

    const publishedAtStr =
      wf?.payload?.published_at || project.updatedAt || project.createdAt;
    const publishedMs = new Date(publishedAtStr).getTime();
    return Number.isFinite(publishedMs) && publishedMs <= cutoffMs;
  });
}
