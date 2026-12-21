import { NextRequest, NextResponse } from "next/server";
import {
  createMemo,
  createProject,
  listProjects,
  resetAllAgentsToIdle,
  updateManyAgentsState,
} from "@/db/repository";
import { resolveGeminiModel } from "@/lib/gemini-service";
import type { ProjectStatus } from "@/types/agency";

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
  try {
    const body = (await request.json()) as {
      title?: string;
      rawVideoUrl?: string;
      targetInstruction?: string;
      model?: string;
    };

    const title = body.title?.trim() ?? "";
    const rawVideoUrl = body.rawVideoUrl?.trim() ?? "";
    const targetInstruction =
      body.targetInstruction?.trim() ||
      "Potong bagian paling menarik berdurasi 15-30 detik dengan hook kuat di 3 detik pertama.";

    if (!title || title.length < 3) {
      return NextResponse.json(
        { error: "Judul proyek minimal 3 karakter." },
        { status: 400 }
      );
    }

    if (!rawVideoUrl) {
      return NextResponse.json(
        { error: "URL atau file video mentah wajib diisi." },
        { status: 400 }
      );
    }

    await resetAllAgentsToIdle();
    await updateManyAgentsState([
      {
        id: "ceo-orchestrator",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Menerima brief "${title}" & mendelegasikan ke tim`,
      },
      {
        id: "creative-director",
        status: "WORKING",
        activity: "Ngobrol",
        currentTask: `Menyusun arahan kreatif untuk "${title}"`,
      },
      {
        id: "lobby-admin",
        status: "DONE",
        activity: "Kerja",
        currentTask: `Mencatat brief masuk "${title}" ke sistem kantor`,
      },
      {
        id: "tiktok-publisher",
        status: "IDLE",
        activity: "Istirahat",
        currentTask: "Terminal TERKUNCI — menunggu persetujuan Owner",
        role: "TikTok Publisher [Terkunci]",
      },
    ]);

    const project = await createProject({
      title,
      rawVideoUrl,
      status: "ANALYZING",
      geminiAnalysis: {
        targetInstruction,
        modelUsed: resolveGeminiModel(body.model),
        summary: "Brief diterima CEO (Orchestrator). Menunggu Tim Riset & Video Analyst...",
        hookIdea: "",
        highlights: [],
        analyzedAt: new Date().toISOString(),
        mode: "local-fallback",
      },
    });

    await createMemo({
      projectId: project.id,
      fromAgent: "Owner",
      toAgent: "Pak Arya (CEO)",
      message: `Brief baru "${title}": ${targetInstruction}`,
    });

    await createMemo({
      projectId: project.id,
      fromAgent: "Pak Arya (CEO)",
      toAgent: "Dina (Creative Director) & Raka (Analyst)",
      message: `Delegasi proyek ${project.id}: Segera riset tren, analisis video mentah, dan susun timestamp highlight terbaik.`,
    });

    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal membuat proyek baru.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
