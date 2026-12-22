import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  createMemosBatch,
  createProject,
  listProjects,
  resetAllAgentsToIdle,
  updateManyAgentsState,
} from "@/db/repository";
import { formatAgentHandoffJson } from "@/lib/agent-sop";
import {
  parseDurationFromInstruction,
  resolveGeminiApiKey,
  resolveGeminiModel,
} from "@/lib/gemini-service";
import { runResearchIdeasStep } from "@/lib/pipeline-runner";
import type { ProjectStatus } from "@/types/agency";

function deriveTitleFromInstruction(instruction: string): string {
  const cleaned = instruction.replace(/\s+/g, " ").trim();
  if (cleaned.length <= 54) return cleaned;
  return `${cleaned.slice(0, 51)}...`;
}

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const search = sp.get("search") ?? "";
    const status = (sp.get("status") ?? "ALL") as ProjectStatus | "ALL";
    const limit = Number(sp.get("limit") ?? "20");
    const offset = Number(sp.get("offset") ?? "0");

    const result = await listProjects({ search, status, limit, offset });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat proyek video.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const body = (await request.json()) as {
      title?: string;
      rawVideoUrl?: string;
      rawVideoUrls?: string[];
      targetInstruction?: string;
      model?: string;
      autoRunIdeas?: boolean;
    };

    const targetInstruction =
      body.targetInstruction?.trim() ||
      body.title?.trim() ||
      "Buatkan video TikTok menarik dengan hook kuat di 3 detik pertama.";

    const title = body.title?.trim() || deriveTitleFromInstruction(targetInstruction);
    const clipList = Array.isArray(body.rawVideoUrls)
      ? body.rawVideoUrls.map((u) => String(u).trim()).filter(Boolean)
      : [];
    const singleRaw = body.rawVideoUrl?.trim() ?? "";
    if (singleRaw && !clipList.includes(singleRaw)) {
      clipList.unshift(singleRaw);
    }
    const rawVideoUrl = clipList[0] ?? "";

    if (title.length < 3) {
      return NextResponse.json(
        { error: "Perintah atau judul proyek minimal 3 karakter." },
        { status: 400 }
      );
    }

    const durationSec = parseDurationFromInstruction(targetInstruction);

    const nowIso = new Date().toISOString();
    const initialWorkingAgents = [
      {
        id: "ceo-orchestrator",
        status: "WORKING" as const,
        activity: "Kerja" as const,
        currentTask: `Menerima perintah "${title}" (${durationSec}s)`,
      },
      {
        id: "creative-director",
        status: "WORKING" as const,
        activity: "Ngobrol" as const,
        currentTask: `Membahas konsep "${title}" bersama CEO`,
      },
      {
        id: "lobby-admin",
        status: "DONE" as const,
        activity: "Jalan" as const,
        currentTask: `Mengantar perintah baru "${title}" ke Tim Riset`,
      },
      {
        id: "tiktok-publisher",
        status: "IDLE" as const,
        activity: "Istirahat" as const,
        currentTask: "Terminal TERKUNCI — menunggu konfirmasi Owner",
        role: "6. AI Publisher [Terkunci]",
      },
    ];

    const [, project] = await Promise.all([
      resetAllAgentsToIdle(initialWorkingAgents.map((a) => a.id)).then(() =>
        updateManyAgentsState(initialWorkingAgents)
      ),
      createProject({
        title,
        rawVideoUrl,
        status: "ANALYZING",
        geminiAnalysis: {
          targetInstruction,
          targetDurationSeconds: durationSec,
          rawVideoUrls: clipList,
          modelUsed: resolveGeminiModel(body.model),
          summary:
            "Perintah diterima 1. AI CEO (Lantai 3). Didelegasikan ke 2. Pembuat Naskah & Riset...",
          hookIdea: "",
          highlights: [],
          agentHandoffs: [
            {
              agent_step: 1,
              agent_key: "ceo",
              status: "IN_PROGRESS",
              next_agent: "pembuat_naskah",
              summary: `Delegasi "${title}" (${durationSec}s${clipList.length > 0 ? `, ${clipList.length} klip galeri` : ""}) ke 2. Pembuat Naskah.`,
              createdAt: nowIso,
            },
          ],
          analyzedAt: nowIso,
          mode: "local-fallback",
        },
      }),
    ]);

    await createMemosBatch([
      {
        projectId: project.id,
        fromAgent: "Owner",
        toAgent: "1. AI CEO",
        message: `Perintah baru: "${targetInstruction}" (Target durasi: ${durationSec} detik${clipList.length > 0 ? ` • ${clipList.length} video mentah dari galeri` : ""}).`,
      },
      {
        projectId: project.id,
        fromAgent: "1. AI CEO",
        toAgent: "2. Pembuat Naskah",
        message: `Status Proyek: In Progress | Delegasi Tugas: 2. Pembuat Naskah -> Susun konsep & naskah (${durationSec}s) untuk ${project.id}. ${formatAgentHandoffJson({
          agent_step: 1,
          agent_key: "ceo",
          status: "IN_PROGRESS",
          next_agent: "pembuat_naskah",
          summary: `Delegasi proyek ${project.id} ke Pembuat Naskah`,
        })}`,
      },
    ]);

    if (body.autoRunIdeas !== false) {
      const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));
      const ideaResult = await runResearchIdeasStep({
        projectId: project.id,
        apiKey,
        model: body.model,
      });
      return NextResponse.json(
        { project: ideaResult.project, warning: ideaResult.warning },
        { status: 201 }
      );
    }

    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuat proyek baru.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
