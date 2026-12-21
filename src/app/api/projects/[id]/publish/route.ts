import { NextRequest, NextResponse } from "next/server";
import {
  createMemo,
  getProjectById,
  updateAgentStatus,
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

    await updateAgentStatus(
      "tiktok-publisher",
      "DONE",
      "TikTok Publisher [Terbuka]"
    );

    await createMemo({
      projectId: id,
      fromAgent: "TikTok Publisher",
      toAgent: "CEO (Orchestrator)",
      message: `Konten ${id} ("${project.title}") selesai dipaketkan & dirilis ke antrean TikTok dengan caption final yang disetujui Owner.`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyelesaikan tahap publisher.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
