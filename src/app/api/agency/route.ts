import { NextRequest, NextResponse } from "next/server";
import {
  getStorageMode,
  listAgents,
  listMemos,
  listProjects,
} from "@/db/repository";
import type { ProjectStatus } from "@/types/agency";

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const search = sp.get("search") ?? "";
    const statusParam = (sp.get("status") ?? "ALL") as ProjectStatus | "ALL";
    const projectId = sp.get("projectId") ?? undefined;
    const limit = Number(sp.get("limit") ?? "20");
    const offset = Number(sp.get("offset") ?? "0");

    const [agents, projectsRes, memosRes] = await Promise.all([
      listAgents(),
      listProjects({ search, status: statusParam, limit, offset }),
      listMemos({ projectId, limit: 40, offset: 0 }),
    ]);

    return NextResponse.json({
      storageMode: getStorageMode(),
      agents,
      projects: projectsRes.items,
      totalProjects: projectsRes.total,
      memos: memosRes.items,
      totalMemos: memosRes.total,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memuat snapshot agensi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
