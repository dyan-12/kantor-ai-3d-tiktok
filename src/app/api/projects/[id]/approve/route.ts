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

    if (project.status !== "PENDING_APPROVAL") {
      return NextResponse.json(
        {
          error: `Proyek harus berstatus PENDING_APPROVAL sebelum disetujui Owner (status saat ini: ${project.status}).`,
        },
        { status: 409 }
      );
    }

    const updated = await updateProject(id, {
      status: "APPROVED",
    });

    await updateAgentStatus("qc-approval-officer", "DONE");
    await updateAgentStatus(
      "tiktok-publisher",
      "WORKING",
      "TikTok Publisher [Terbuka]"
    );

    await createMemo({
      projectId: id,
      fromAgent: "Owner",
      toAgent: "TikTok Publisher",
      message: `PERSETUJUAN MANUAL DITERIMA: Kunci TikTok Publisher dibuka untuk ${id}. Jalankan tahapan akhir publikasi.`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyetujui proyek.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
