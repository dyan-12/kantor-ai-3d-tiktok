import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runWorkflowStep } from "@/lib/agents/orchestrator";
import {
  createWorkflowProjectState,
  isAuthorizedWorkflowCaller,
} from "@/lib/agents/store";
import { resolveGeminiApiKey } from "@/lib/gemini-service";

const StartWorkflowRequestSchema = z.object({
  title: z.string().max(120).optional(),
  creative_brief: z.string().min(3).max(4000).optional(),
  instruction: z.string().min(3).max(4000).optional(),
  raw_video_url: z.string().optional(),
  raw_video_urls: z.array(z.string()).optional(),
  target_duration_seconds: z.number().int().min(5).max(600).optional(),
  target_platforms: z
    .array(z.enum(["tiktok", "facebook", "instagram", "download_hd", "webhook"]))
    .optional(),
  edited_video_url: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

/**
 * POST /api/workflow/start
 *
 * Titik masuk awal orkestrasi multi-agen kustom (dari WhatsApp webhook masuk atau Dashboard Owner):
 * 1. Menerima video mentah / URL klip galeri + instruksi kreatif (`creative_brief` / `instruction`).
 * 2. Membuat `project_id` di database Neon (`video_projects`) melalui state store.
 * 3. Menjalankan `runWorkflowStep()` dimulai dari agen CEO -> eksekusi paralel SCRIPTWRITER + EDITOR (rough cut)
 *    -> EDITOR (finishing) -> QC -> CONFIRMATION, lalu berhenti otomatis di status `WAITING_OWNER_ACC`.
 */
export async function POST(request: NextRequest) {
  const auth = isAuthorizedWorkflowCaller(request, "OWNER_WEBHOOK_SECRET");
  if (!auth.ok) return auth.response;

  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = StartWorkflowRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Payload /api/workflow/start tidak valid.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const creativeBrief =
      input.creative_brief?.trim() ||
      input.instruction?.trim() ||
      "Buat video konten pendek 9:16 yang engaging dan siap tayang untuk TikTok, Facebook, & Instagram.";

    const resolvedApiKey = resolveGeminiApiKey(
      input.apiKey?.trim() || request.headers.get("x-gemini-api-key")
    );
    const resolvedModel =
      input.model?.trim() || "gemini-3.1-flash-lite-preview";

    const { project, initialState } = await createWorkflowProjectState({
      title: input.title,
      rawVideoUrl: input.raw_video_url,
      rawVideoUrls: input.raw_video_urls,
      creativeBrief,
      modelUsed: resolvedModel,
      targetDurationSeconds: input.target_duration_seconds,
      targetPlatforms: input.target_platforms,
    });

    const result = await runWorkflowStep(initialState, {
      apiKey: resolvedApiKey,
      model: resolvedModel,
      defaultPlatforms: input.target_platforms,
      editedVideoUrl: input.edited_video_url,
    });

    return NextResponse.json({
      ok: true,
      project_id: project.id,
      paused_for_owner_approval: result.pausedForOwnerApproval,
      steps_executed: result.stepsExecuted,
      final_state: result.finalState,
      history_count: result.history.length,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memulai alur orkestrasi agen.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
