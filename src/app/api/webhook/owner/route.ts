import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { runWorkflowStep } from "@/lib/agents/orchestrator";
import { AgentMessageSchema } from "@/lib/agents/schemas";
import {
  isAuthorizedWorkflowCaller,
  loadWorkflowProjectState,
  saveWorkflowTransition,
} from "@/lib/agents/store";
import { resolveGeminiApiKey } from "@/lib/gemini-service";
import type { SocialPlatformId } from "@/types/agency";

const OwnerWebhookSchema = z.object({
  project_id: z.string().min(1),
  reply_text: z.string().min(1).max(2000),
  platforms: z
    .array(z.enum(["tiktok", "facebook", "instagram", "download_hd", "webhook"]))
    .optional(),
  edited_video_url: z.string().optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

const OWNER_ACC_KEYWORDS = new Set([
  "acc",
  "setuju",
  "gas",
  "gas upload",
  "ok upload",
  "approve",
  "approved",
  "lanjut upload",
]);

/**
 * POST /api/webhook/owner
 *
 * Titik Integrasi Balasan Owner (WhatsApp Business Cloud API Webhook / Dashboard Owner):
 * - Menerima `{ project_id, reply_text, platforms? }`.
 * - Jika `reply_text` bernilai persetujuan eksplisit (misal `"ACC"`, `"Setuju"`, `"Gas upload"`)
 *   dan proyek sedang berada pada gerbang `WAITING_OWNER_ACC`:
 *   status diubah menjadi `APPROVED`, `next_agent` diarahkan ke `PUBLISHER`, lalu `runWorkflowStep()`
 *   melanjutkan unggahan ke TikTok / Facebook / Instagram Content Posting API.
 * - Jika `reply_text` berisi catatan revisi lain:
 *   status diubah menjadi `REVISION_NEEDED`, `next_agent` dikembalikan ke `CEO`, lalu `runWorkflowStep()`
 *   menjalankan ulang perbaikan otomatis hingga kembali berhenti di `WAITING_OWNER_ACC`.
 */
export async function POST(request: NextRequest) {
  const auth = isAuthorizedWorkflowCaller(request, "OWNER_WEBHOOK_SECRET");
  if (!auth.ok) return auth.response;

  try {
    const rawBody = await request.json().catch(() => null);
    const parsed = OwnerWebhookSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Payload /api/webhook/owner tidak valid.",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const { project_id, reply_text, platforms, edited_video_url, apiKey, model } =
      parsed.data;

    const loaded = await loadWorkflowProjectState(project_id);
    if (!loaded) {
      return NextResponse.json(
        { error: `Proyek ${project_id} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const normalizedReply = reply_text.trim().toLowerCase();
    const isExplicitAcc = OWNER_ACC_KEYWORDS.has(normalizedReply);

    const resolvedApiKey = resolveGeminiApiKey(
      apiKey?.trim() || request.headers.get("x-gemini-api-key")
    );
    const resolvedModel = model?.trim() || "gemini-3.1-flash-lite-preview";

    if (isExplicitAcc) {
      if (
        loaded.state.status !== "WAITING_OWNER_ACC" &&
        loaded.state.status !== "APPROVED"
      ) {
        return NextResponse.json(
          {
            error: `Proyek ${project_id} belum berada di gerbang konfirmasi Owner (status saat ini: ${loaded.state.status}).`,
          },
          { status: 409 }
        );
      }

      const approvedState = AgentMessageSchema.parse({
        ...loaded.state,
        sender_agent: "CONFIRMATION",
        next_agent: "PUBLISHER",
        status: "APPROVED",
        payload: {
          ...loaded.state.payload,
          edited_video_url:
            edited_video_url || loaded.state.payload.edited_video_url,
          target_platforms: platforms ?? loaded.state.payload.target_platforms,
        },
      });

      await saveWorkflowTransition(approvedState, {
        note: `ACC Owner diterima ("${reply_text.trim()}") -> membuka kunci PUBLISHER.`,
        editedVideoUrlOverride: edited_video_url,
      });

      const result = await runWorkflowStep(approvedState, {
        apiKey: resolvedApiKey,
        model: resolvedModel,
        defaultPlatforms: platforms as SocialPlatformId[] | undefined,
        editedVideoUrl: edited_video_url,
      });

      return NextResponse.json({
        ok: true,
        decision: "APPROVED",
        project_id,
        steps_executed: result.stepsExecuted,
        final_state: result.finalState,
      });
    }

    // Catatan revisi dari Owner -> kembalikan ke CEO untuk orkestrasi perbaikan
    const revisionNote = reply_text.trim();
    const revisionState = AgentMessageSchema.parse({
      ...loaded.state,
      sender_agent: "CONFIRMATION",
      next_agent: "CEO",
      status: "REVISION_NEEDED",
      payload: {
        ...loaded.state.payload,
        revision_notes: revisionNote,
        qc_retries: 0,
      },
    });

    await saveWorkflowTransition(revisionState, {
      note: `Catatan revisi Owner: "${revisionNote}" -> dikembalikan ke CEO.`,
    });

    const result = await runWorkflowStep(revisionState, {
      apiKey: resolvedApiKey,
      model: resolvedModel,
      editedVideoUrl: edited_video_url,
    });

    return NextResponse.json({
      ok: true,
      decision: "REVISION_NEEDED",
      project_id,
      paused_for_owner_approval: result.pausedForOwnerApproval,
      steps_executed: result.stepsExecuted,
      final_state: result.finalState,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memproses balasan Owner.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
