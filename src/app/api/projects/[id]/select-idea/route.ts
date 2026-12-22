import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { resolveGeminiApiKey } from "@/lib/gemini-service";
import {
  runResearchIdeasStep,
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
      action?: "select" | "regenerate";
      ideaId?: string;
      model?: string;
    };

    const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));

    if (body.action === "regenerate") {
      const result = await runResearchIdeasStep({
        projectId: id,
        apiKey,
        model: body.model,
      });
      return NextResponse.json(result);
    }

    if (!body.ideaId) {
      return NextResponse.json(
        { error: "Pilih salah satu ID ide yang lolos QC terlebih dahulu." },
        { status: 400 }
      );
    }

    const result = await runSelectIdeaAndScriptStep({
      projectId: id,
      ideaId: body.ideaId,
      apiKey,
      model: body.model,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses pilihan ide.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
