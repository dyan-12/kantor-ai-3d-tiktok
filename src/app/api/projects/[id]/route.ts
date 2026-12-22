import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  deleteProject,
  getProjectById,
  updateProject,
} from "@/db/repository";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const project = await getProjectById(id);
    if (!project) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ project });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengambil detail proyek.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      caption?: string;
      hashtags?: string;
      rawVideoUrls?: string[];
      editedVideoUrl?: string;
    };

    const existing = await getProjectById(id);
    if (!existing) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    const patch: Partial<{
      title: string;
      caption: string;
      hashtags: string;
      rawVideoUrl: string;
      editedVideoUrl: string;
      geminiAnalysis: typeof existing.geminiAnalysis;
    }> = {};
    if (typeof body.title === "string" && body.title.trim()) {
      patch.title = body.title.trim();
    }
    if (typeof body.caption === "string") {
      patch.caption = body.caption;
    }
    if (typeof body.hashtags === "string") {
      patch.hashtags = body.hashtags;
    }
    if (typeof body.editedVideoUrl === "string" && body.editedVideoUrl.trim()) {
      patch.editedVideoUrl = body.editedVideoUrl.trim();
    }
    if (Array.isArray(body.rawVideoUrls)) {
      const cleanedUrls = body.rawVideoUrls
        .map((u) => String(u).trim())
        .filter(Boolean);
      patch.rawVideoUrl = cleanedUrls[0] ?? "";
      if (existing.geminiAnalysis) {
        patch.geminiAnalysis = {
          ...existing.geminiAnalysis,
          rawVideoUrls: cleanedUrls,
        };
      }
    }

    const updated = await updateProject(id, patch);
    return NextResponse.json({ project: updated });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memperbarui proyek.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const ok = await deleteProject(id);
    if (!ok) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghapus proyek.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
