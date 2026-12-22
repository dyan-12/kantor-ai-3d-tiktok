import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { resolveGeminiApiKey } from "@/lib/gemini-service";
import { advanceProjectStage, type PipelineStage } from "@/lib/pipeline-runner";

const VALID_STAGES: PipelineStage[] = ["ANALYST", "COPYWRITER", "EDITOR", "QC"];

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      stage?: PipelineStage;
      model?: string;
    };

    if (!body.stage || !VALID_STAGES.includes(body.stage)) {
      return NextResponse.json(
        { error: "Tahap pipeline tidak valid. Gunakan ANALYST, COPYWRITER, EDITOR, atau QC." },
        { status: 400 }
      );
    }

    const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));
    const result = await advanceProjectStage({
      projectId: id,
      stage: body.stage,
      apiKey,
      model: body.model,
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses tahap pipeline.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
