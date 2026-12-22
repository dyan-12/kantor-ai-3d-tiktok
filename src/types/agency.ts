export type AgentStatus = "IDLE" | "WORKING" | "WAITING_APPROVAL" | "DONE";

export type AgentActivity =
  | "Kerja"
  | "Ngobrol"
  | "Makan"
  | "Ngopi"
  | "Istirahat"
  | "Main Game"
  | "Karaoke"
  | "Jalan";

export type AgentGender = "male" | "female";

export type AgentHairStyle = "short" | "ponytail" | "long" | "hijab" | "bun";

export type AgentAccessory = "none" | "headset" | "cap";

export type ProjectStatus =
  | "ANALYZING"
  | "IDEA_REVIEW"
  | "SCRIPTING"
  | "SCRIPT_REVIEW"
  | "EDITING"
  | "PENDING_APPROVAL"
  | "REVISION"
  | "APPROVED"
  | "PUBLISHED";

export interface HighlightSegment {
  start: string;
  end: string;
  startSeconds: number;
  endSeconds: number;
  label: string;
  score: number;
  reason: string;
}

export interface FfmpegCutPlan {
  command: string;
  outputFormat: string;
  aspectRatio: string;
  durationSeconds: number;
  executedLocally: boolean;
  engineNote: string;
}

export interface ContentIdeaOption {
  id: string;
  title: string;
  angle: string;
  hook: string;
  estimatedDurationSec: number;
  qcScore: number;
  qcVerdict: string;
}

export interface ScriptSceneItem {
  timeRange: string;
  visual: string;
  voiceOver: string;
  motionText: string;
}

export interface FullScriptPlan {
  ideaId: string;
  ideaTitle: string;
  hook: string;
  scenes: ScriptSceneItem[];
  cta: string;
  durationSeconds: number;
  approvedAt?: string;
}

export type SocialPlatformId =
  | "manual_pack"
  | "download_hd"
  | "tiktok"
  | "instagram"
  | "facebook"
  | "webhook";

export type TikTokPublishMode = "draft" | "direct";

export interface SocialPublishResult {
  platform: SocialPlatformId;
  label: string;
  status: "sent" | "manual_ready" | "error";
  message: string;
  externalId?: string;
  publishedAt: string;
}

export interface SocialConnectionSummary {
  tiktokConnected: boolean;
  tiktokOAuthConfigured: boolean;
  tiktokMode: TikTokPublishMode;
  instagramConnected: boolean;
  facebookConnected: boolean;
  webhookConnected: boolean;
  hasMetaToken: boolean;
  instagramAccountIdMasked: string;
  facebookPageIdMasked: string;
  webhookUrlPreview: string;
}

export interface AgentHandoffPacket {
  agent_step: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  agent_key:
    | "ceo"
    | "pembuat_naskah"
    | "suara_motion_edit"
    | "qc"
    | "konfirmasi_upload"
    | "publisher"
    | "analisa";
  status: string;
  next_agent: string;
  summary: string;
  createdAt: string;
}

export interface QcInspectionReport {
  decision: "LOLOS" | "REVISI";
  audio: "OK" | "Fail";
  visualSafeZone: "OK" | "Fail";
  textTypo: "OK" | "Fail";
  communityGuidelines: "OK" | "Fail";
  notes: string;
  checkedAt: string;
}

export interface GeminiAnalysisPayload {
  targetInstruction: string;
  targetDurationSeconds?: number;
  rawVideoUrls?: string[];
  modelUsed: string;
  summary: string;
  hookIdea: string;
  highlights: HighlightSegment[];
  ideaOptions?: ContentIdeaOption[];
  selectedIdeaId?: string;
  fullScript?: FullScriptPlan;
  ffmpegPlan?: FfmpegCutPlan;
  qcReport?: QcInspectionReport;
  ownerConfirmationMessage?: string;
  recommendedPublishTime?: string;
  agentHandoffs?: AgentHandoffPacket[];
  publishResults?: SocialPublishResult[];
  workflowState?: Record<string, unknown>;
  analyzedAt: string;
  mode: "gemini-api" | "local-fallback";
}

export interface AgentRecord {
  id: string;
  name: string;
  role: string;
  division: string;
  floor: number;
  room: string;
  status: AgentStatus;
  activity: AgentActivity;
  currentTask: string;
  gender: AgentGender;
  hairStyle: AgentHairStyle;
  hasGlasses: boolean;
  hasIdCard: boolean;
  accessory: AgentAccessory;
  shirtColor: string;
  systemPrompt: string;
}

export interface VideoProjectRecord {
  id: string;
  title: string;
  rawVideoUrl: string;
  editedVideoUrl: string | null;
  geminiAnalysis: GeminiAnalysisPayload | null;
  caption: string;
  hashtags: string;
  status: ProjectStatus;
  revisionNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OfficeMemoRecord {
  id: string;
  projectId: string;
  fromAgent: string;
  toAgent: string;
  message: string;
  createdAt: string;
}

export interface PublishedVideoAnalysis {
  projectId: string;
  title: string;
  publishedAt: string;
  platforms: SocialPlatformId[];
  windowLabel: "24 Jam" | "3 Hari" | "7 Hari";
  views: number;
  avgWatchTimeSec: number;
  completionRatePct: number;
  engagementCount: number;
  likes: number;
  comments: number;
  shares: number;
  newFollowers: number;
  hookScore: number;
  seoScore: number;
  durationSeconds: number;
  engagementPotential: "Tinggi" | "Sedang" | "Perlu Optimasi";
  diagnosis: string;
  nextContentRecommendation: string;
  strengths: string[];
  improvements: string[];
  summary: string;
}

export interface DailyAnalyticsReport {
  dateKey: string;
  dateLabel: string;
  generatedAt: string;
  analyzedBy: string;
  totalPublishedToday: number;
  totalPublishedAllTime: number;
  platformBreakdown: {
    tiktok: number;
    facebook: number;
    instagram: number;
    downloadHd: number;
  };
  avgHookScore: number;
  avgSeoScore: number;
  executiveSummary: string;
  recommendations: string[];
  videoAnalyses: PublishedVideoAnalysis[];
  mode: "gemini-api" | "structured-analyst";
}

export interface AgencySnapshot {
  storageMode: "neon" | "local-dev";
  agents: AgentRecord[];
  projects: VideoProjectRecord[];
  totalProjects: number;
  memos: OfficeMemoRecord[];
  totalMemos: number;
}
