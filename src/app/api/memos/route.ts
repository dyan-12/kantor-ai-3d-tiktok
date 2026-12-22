import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { createMemo, listMemos } from "@/db/repository";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const projectId = sp.get("projectId") ?? undefined;
    const search = sp.get("search") ?? "";
    const limit = Number(sp.get("limit") ?? "30");
    const offset = Number(sp.get("offset") ?? "0");

    const result = await listMemos({ projectId, search, limit, offset });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat memo kantor.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const body = (await request.json()) as {
      projectId?: string;
      fromAgent?: string;
      toAgent?: string;
      message?: string;
    };

    if (!body.projectId || !body.fromAgent || !body.toAgent || !body.message?.trim()) {
      return NextResponse.json(
        { error: "projectId, fromAgent, toAgent, dan message wajib diisi." },
        { status: 400 }
      );
    }

    const memo = await createMemo({
      projectId: body.projectId.trim(),
      fromAgent: body.fromAgent.trim(),
      toAgent: body.toAgent.trim(),
      message: body.message.trim(),
    });
    return NextResponse.json({ memo }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyimpan memo kantor.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
