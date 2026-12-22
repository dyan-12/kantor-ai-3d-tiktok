import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { getProjectById, updateProject } from "@/db/repository";
import { resolveGeminiApiKey } from "@/lib/gemini-service";
import {
  runProductionToQcStep,
  runSelectIdeaAndScriptStep,
} from "@/lib/pipeline-runner";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      action?: "approve" | "revise";
      hook?: string;
      cta?: string;
      caption?: string;
      hashtags?: string;
      revisionNotes?: string;
      model?: string;
    };

    const existing = await getProjectById(id);
    if (!existing) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    if (body.action === "revise") {
      const notes = body.revisionNotes?.trim();
      if (!notes) {
        return NextResponse.json(
          { error: "Tuliskan catatan revisi naskah terlebih dahulu." },
          { status: 400 }
        );
      }
      const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));
      const ideaId =
        existing.geminiAnalysis?.selectedIdeaId ??
        existing.geminiAnalysis?.ideaOptions?.[0]?.id ??
        "IDEA-1";
      const result = await runSelectIdeaAndScriptStep({
        projectId: id,
        ideaId,
        revisionNotes: notes,
        apiKey,
        model: body.model,
      });
      return NextResponse.json(result);
    }

    // Save any Owner edits to hook/cta/caption/hashtags before running production
    if (existing.geminiAnalysis?.fullScript) {
      const nextScript = {
        ...existing.geminiAnalysis.fullScript,
        hook: body.hook?.trim() || existing.geminiAnalysis.fullScript.hook,
        cta: body.cta?.trim() || existing.geminiAnalysis.fullScript.cta,
        approvedAt: new Date().toISOString(),
      };
      await updateProject(id, {
        geminiAnalysis: {
          ...existing.geminiAnalysis,
          hookIdea: nextScript.hook,
          fullScript: nextScript,
        },
        ...(typeof body.caption === "string" ? { caption: body.caption } : {}),
        ...(typeof body.hashtags === "string" ? { hashtags: body.hashtags } : {}),
        status: "EDITING",
      });
    }

    const result = await runProductionToQcStep({ projectId: id });
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyetujui naskah & memulai produksi.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
