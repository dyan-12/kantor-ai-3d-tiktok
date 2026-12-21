export type AgentStatus = "IDLE" | "WORKING" | "WAITING_APPROVAL" | "DONE";

export type AgentActivity =
  | "Kerja"
  | "Ngobrol"
  | "Makan"
  | "Ngopi"
  | "Istirahat"
  | "Main Game"
  | "Jalan";

export type ProjectStatus =
  | "ANALYZING"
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

export interface GeminiAnalysisPayload {
  targetInstruction: string;
  modelUsed: string;
  summary: string;
  hookIdea: string;
  highlights: HighlightSegment[];
  ffmpegPlan?: FfmpegCutPlan;
  analyzedAt: string;
  mode: "gemini-api" | "local-fallback";
}

export interface AgentRecord {
  id: string;
  name: string;
  role: string;
  floor: number;
  room: string;
  status: AgentStatus;
  activity: AgentActivity;
  currentTask: string;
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

export interface AgencySnapshot {
  storageMode: "neon" | "local-dev";
  agents: AgentRecord[];
  projects: VideoProjectRecord[];
  totalProjects: number;
  memos: OfficeMemoRecord[];
  totalMemos: number;
}
