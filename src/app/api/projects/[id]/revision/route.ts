import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  createMemo,
  getProjectById,
  updateManyAgentsState,
  updateProject,
} from "@/db/repository";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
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

    await updateManyAgentsState([
      {
        id: "qc-approval-officer",
        status: "IDLE",
        activity: "Ngobrol",
        currentTask: `Mengirim catatan revisi "${revisionNotes}" ke Lantai 2`,
      },
      {
        id: "video-editor",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Mengerjakan revisi Owner: ${revisionNotes}`,
      },
      {
        id: "video-editor-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyesuaikan cut timeline sesuai catatan revisi",
      },
      {
        id: "motion-designer-1",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Memperkuat motion hook sesuai revisi Owner",
      },
      {
        id: "tiktok-publisher",
        status: "IDLE",
        activity: "Istirahat",
        currentTask: "Terminal TERKUNCI — menunggu persetujuan Owner",
        role: "TikTok Publisher [Terkunci]",
      },
    ]);

    await createMemo({
      projectId: id,
      fromAgent: "Sinta (QC & Approval Officer)",
      toAgent: "Bima (Editor) & Fajar (Motion)",
      message: `REVISI OWNER untuk ${id}: "${revisionNotes}". Segera kerjakan ulang di Lantai 2 lalu kirim kembali ke QC!`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal meminta revisi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
