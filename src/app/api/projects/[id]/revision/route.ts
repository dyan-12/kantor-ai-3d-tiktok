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

    const [updated] = await Promise.all([
      updateProject(id, {
        status: "REVISION",
        revisionNotes,
      }),
      updateManyAgentsState([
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
          id: "upload-confirmation-officer",
          status: "DONE",
          activity: "Ngobrol",
          currentTask: `Meneruskan catatan revisi Owner ke 1. AI CEO: "${revisionNotes}"`,
        },
        {
          id: "ceo-orchestrator",
          status: "WORKING",
          activity: "Kerja",
          currentTask: `Mengembalikan revisi ${id} ke 3. Suara/Motion/Edit`,
        },
        {
          id: "tiktok-publisher",
          status: "IDLE",
          activity: "Istirahat",
          currentTask: "Terminal TERKUNCI — menunggu token ACC dari 5. Konfirmasi Upload",
          role: "6. AI Publisher [Terkunci]",
        },
      ]),
      createMemo({
        projectId: id,
        fromAgent: "5. Konfirmasi Upload",
        toAgent: "1. AI CEO -> 3. Suara/Motion/Edit",
        message: `REVISI OWNER untuk ${id}: "${revisionNotes}". Dikembalikan via AI CEO ke tim Suara/Motion/Edit untuk perbaikan terstruktur. ${formatAgentHandoffJson({
          agent_step: 5,
          agent_key: "konfirmasi_upload",
          status: "REVISION",
          next_agent: "ceo",
          summary: `Revisi Owner: ${revisionNotes}`,
        })}`,
      }),
    ]);

    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal meminta revisi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
