import { NextRequest, NextResponse } from "next/server";
import {
  createMemo,
  getProjectById,
  updateAgentStatus,
  updateProject,
} from "@/db/repository";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { revisionNotes?: string };
    const revisionNotes = body.revisionNotes?.trim() ?? "";

    if (!revisionNotes) {
      return NextResponse.json(
        { error: "Catatan revisi wajib diisi sebelum dikembalikan ke Video Editor." },
        { status: 400 }
      );
    }

    const project = await getProjectById(id);
    if (!project) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    const updated = await updateProject(id, {
      status: "REVISION",
      revisionNotes,
    });

    await updateAgentStatus("qc-approval-officer", "IDLE");
    await updateAgentStatus("video-editor", "WORKING");
    await updateAgentStatus(
      "tiktok-publisher",
      "IDLE",
      "TikTok Publisher [Terkunci]"
    );

    await createMemo({
      projectId: id,
      fromAgent: "QC & Approval Officer",
      toAgent: "Video Editor",
      message: `REVISI OWNER untuk ${id}: "${revisionNotes}". Segera kerjakan ulang lalu kirim kembali ke QC.`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal meminta revisi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
