import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  createMemo,
  getProjectById,
  updateManyAgentsState,
  updateProject,
} from "@/db/repository";
import { publishToSelectedPlatforms } from "@/lib/social-publisher";
import type { SocialPlatformId } from "@/types/agency";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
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

    const body = (await request.json().catch(() => ({}))) as {
      platforms?: SocialPlatformId[];
    };

    const rawOrEdited = (project.editedVideoUrl || project.rawVideoUrl || "").trim();
    const resolvedVideoUrl =
      rawOrEdited && !rawOrEdited.startsWith("http")
        ? `${request.nextUrl.origin}${rawOrEdited.startsWith("/") ? "" : "/"}${rawOrEdited}`
        : rawOrEdited;

    const publishResults = await publishToSelectedPlatforms({
      project,
      resolvedVideoUrl,
      platforms: body.platforms,
    });

    const updated = await updateProject(id, {
      status: "PUBLISHED",
      geminiAnalysis: project.geminiAnalysis
        ? {
            ...project.geminiAnalysis,
            publishResults,
          }
        : undefined,
    });

    const sentCount = publishResults.filter((r) => r.status === "sent").length;
    const summaryText = publishResults
      .map((r) => `${r.label}: ${r.status === "sent" ? "Terkirim" : r.status === "manual_ready" ? "Siap Upload" : `Gagal (${r.message})`}`)
      .join(" | ");

    await updateManyAgentsState([
      {
        id: "tiktok-publisher",
        status: "DONE",
        activity: "Kerja",
        currentTask: `Selesai proses rilis ${id} (${sentCount > 0 ? `${sentCount} API terkirim` : "Paket Siap Upload"})`,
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
      message: `Publikasi ${id} selesai diproses -> ${summaryText}`,
    });

    return NextResponse.json({ project: updated, publishResults });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyelesaikan tahap publisher.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
