import { NextRequest, NextResponse } from "next/server";
import {
  createMemo,
  getProjectById,
  updateManyAgentsState,
  updateProject,
} from "@/db/repository";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const project = await getProjectById(id);
    if (!project) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    // ATURAN MUTLAK (HUMAN-IN-THE-LOOP)
    if (project.status !== "APPROVED") {
      return NextResponse.json(
        {
          error:
            "DILARANG KERAS: TikTok Publisher terkunci! Proyek wajib disetujui manual oleh Owner terlebih dahulu (status APPROVED).",
        },
        { status: 403 }
      );
    }

    const updated = await updateProject(id, {
      status: "PUBLISHED",
    });

    await updateManyAgentsState([
      {
        id: "tiktok-publisher",
        status: "DONE",
        activity: "Kerja",
        currentTask: `Selesai rilis ${id} — siap dikunci ulang untuk proyek baru`,
        role: "TikTok Publisher [Terbuka]",
      },
      {
        id: "ceo-orchestrator",
        status: "DONE",
        activity: "Ngopi",
        currentTask: `Proyek ${id} tuntas dirilis! Mengulas laporan performa`,
      },
    ]);

    await createMemo({
      projectId: id,
      fromAgent: "Zeta (TikTok Publisher)",
      toAgent: "Pak Arya (CEO) & Seluruh Tim",
      message: `Konten ${id} ("${project.title}") selesai dipaketkan & dirilis ke antrean TikTok dengan caption final yang disetujui Owner!`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyelesaikan tahap publisher.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
