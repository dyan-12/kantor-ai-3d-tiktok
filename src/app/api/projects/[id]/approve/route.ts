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

    await updateManyAgentsState([
      {
        id: "qc-approval-officer",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `QC disetujui Owner untuk ${id} — membuka kunci Zeta`,
      },
      {
        id: "tiktok-publisher",
        status: "WORKING",
        activity: "Kerja",
        currentTask: `Terminal TERBUKA — menyiapkan rilis TikTok untuk ${id}`,
        role: "TikTok Publisher [Terbuka]",
      },
    ]);

    await createMemo({
      projectId: id,
      fromAgent: "Owner",
      toAgent: "Zeta (TikTok Publisher)",
      message: `PERSETUJUAN MANUAL DITERIMA: Kunci TikTok Publisher dibuka untuk ${id}. Jalankan tahapan akhir publikasi.`,
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyetujui proyek.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
