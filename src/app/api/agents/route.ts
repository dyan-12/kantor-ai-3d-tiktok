import { NextRequest, NextResponse } from "next/server";
import {
  listAgents,
  resetAllAgentsToIdle,
  updateAgentStatus,
} from "@/db/repository";
import type { AgentStatus } from "@/types/agency";

const VALID_STATUSES: AgentStatus[] = [
  "IDLE",
  "WORKING",
  "WAITING_APPROVAL",
  "DONE",
];

export async function GET() {
  try {
    const agents = await listAgents();
    return NextResponse.json({ agents });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat daftar agen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      action?: string;
      id?: string;
      status?: AgentStatus;
    };

    if (body.action === "reset_all") {
      const agents = await resetAllAgentsToIdle();
      return NextResponse.json({ agents });
    }

    if (!body.id || !body.status || !VALID_STATUSES.includes(body.status)) {
      return NextResponse.json(
        { error: "Parameter id dan status agen tidak valid." },
        { status: 400 }
      );
    }

    const updated = await updateAgentStatus(body.id, body.status);
    if (!updated) {
      return NextResponse.json({ error: "Agen tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ agent: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui agen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
