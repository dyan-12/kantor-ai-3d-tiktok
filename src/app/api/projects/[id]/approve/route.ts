import { NextRequest, NextResponse } from "next/server";
import { formatAgentHandoffJson } from "@/lib/agent-sop";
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

    const [updated] = await Promise.all([
      updateProject(id, {
        status: "APPROVED",
      }),
      updateManyAgentsState([
        {
          id: "upload-confirmation-officer",
          status: "DONE",
          activity: "Kerja",
          currentTask: `ACC eksplisit Owner diterima untuk ${id} -> meneruskan token ke 6. Publisher`,
        },
        {
          id: "qc-approval-officer",
          status: "DONE",
          activity: "Ngobrol",
          currentTask: `QC disetujui Owner untuk ${id} — kunci 6. Publisher terbuka`,
        },
        {
          id: "tiktok-publisher",
          status: "WORKING",
          activity: "Kerja",
          currentTask: `Token ACC valid diterima — menyiapkan unggahan medsos untuk ${id}`,
          role: "6. AI Publisher [Terbuka]",
        },
      ]),
      createMemo({
        projectId: id,
        fromAgent: "5. Konfirmasi Upload",
        toAgent: "6. AI Publisher",
        message: `ACC OWNER DITERIMA: Token persetujuan valid dibuka untuk ${id}. Lanjutkan publikasi ke platform terpilih! ${formatAgentHandoffJson({
          agent_step: 5,
          agent_key: "konfirmasi_upload",
          status: "APPROVED",
          next_agent: "publisher",
          summary: `Owner ACC proyek ${id} — buka kunci Publisher`,
        })}`,
      }),
    ]);

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyetujui proyek.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
