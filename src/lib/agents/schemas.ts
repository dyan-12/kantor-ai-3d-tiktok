import { z } from "zod";

/**
 * Standar peran 7 Karyawan AI sesuai urutan operasional agensi:
 * 1. CEO -> 2. SCRIPTWRITER -> 3. EDITOR -> 4. QC -> 5. CONFIRMATION -> 6. PUBLISHER -> 7. ANALYST
 */
export const AgentRoleSchema = z.enum([
  "CEO",
  "SCRIPTWRITER",
  "EDITOR",
  "QC",
  "CONFIRMATION",
  "PUBLISHER",
  "ANALYST",
]);

export type AgentRole = z.infer<typeof AgentRoleSchema>;

/**
 * Status alur kerja state-machine orkestrasi multi-agen.
 * Mapping ke status UI/Neon DB:
 * - IN_PROGRESS -> ANALYZING / EDITING
 * - REVISION_NEEDED -> REVISION
 * - WAITING_OWNER_ACC -> PENDING_APPROVAL (gerbang wajib persetujuan Owner)
 * - APPROVED -> APPROVED
 * - PUBLISHED -> PUBLISHED
 */
export const WorkflowStatusSchema = z.enum([
  "IN_PROGRESS",
  "REVISION_NEEDED",
  "WAITING_OWNER_ACC",
  "APPROVED",
  "PUBLISHED",
]);

export type WorkflowStatus = z.infer<typeof WorkflowStatusSchema>;

export const ScriptSceneSchema = z.object({
  time_range: z.string(),
  visual_direction: z.string(),
  voice_over: z.string(),
  on_screen_text: z.string(),
});

export const ScriptAndCaptionSchema = z.object({
  concept_title: z.string(),
  hook_0_3s: z.string(),
  body_narration: z.string(),
  cta_closing: z.string(),
  on_screen_texts: z.array(z.string()),
  caption: z.string(),
  hashtags: z.array(z.string()),
  target_duration_seconds: z.number().int().min(5).max(600),
  scenes: z.array(ScriptSceneSchema),
});

export type ScriptAndCaptionPayload = z.infer<typeof ScriptAndCaptionSchema>;

export const EditParametersSchema = z.object({
  mode: z.enum(["rough_cut", "finishing"]),
  aspect_ratio: z.literal("9:16"),
  resolution: z.string(),
  fps: z.number().int().min(24).max(60),
  safe_zone_compliant: z.boolean(),
  bgm_level_db: z.number(),
  vo_level_db: z.number(),
  transition_style: z.string(),
  jump_cut_silence_removal: z.boolean(),
  subtitle_style: z.string(),
  ffmpeg_command: z.string(),
  technical_notes: z.string(),
});

export type EditParametersPayload = z.infer<typeof EditParametersSchema>;

export const AgentPayloadSchema = z.object({
  raw_video_url: z.string().optional(),
  raw_video_urls: z.array(z.string()).optional(),
  creative_brief: z.string().optional(),
  script_and_caption: ScriptAndCaptionSchema.optional(),
  edited_video_url: z.string().optional(),
  edit_parameters: EditParametersSchema.optional(),
  revision_notes: z.string().optional(),
  owner_message_draft: z.string().optional(),
  published_url: z.string().optional(),
  published_urls: z.record(z.string(), z.string()).optional(),
  published_at: z.string().optional(),
  analytics_summary: z.string().optional(),
  recommended_publish_time: z.string().optional(),
  qc_retries: z.number().int().min(0).max(5).optional(),
  target_platforms: z
    .array(z.enum(["tiktok", "facebook", "instagram", "download_hd", "webhook"]))
    .optional(),
});

export type AgentPayload = z.infer<typeof AgentPayloadSchema>;

/**
 * Kontrak komunikasi JSON standar antar-agen (divalidasi ketat dengan Zod).
 */
export const AgentMessageSchema = z.object({
  project_id: z.string().min(1),
  sender_agent: AgentRoleSchema,
  next_agent: AgentRoleSchema.nullable(),
  status: WorkflowStatusSchema,
  payload: AgentPayloadSchema,
});

export type AgentMessage = z.infer<typeof AgentMessageSchema>;

export interface OrchestrationRunResult {
  finalState: AgentMessage;
  history: AgentMessage[];
  stepsExecuted: number;
  pausedForOwnerApproval: boolean;
}
