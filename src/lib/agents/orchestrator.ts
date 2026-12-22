import { getProjectById } from "@/db/repository";
import { buildOwnerConfirmationMessage, suggestBestPublishSlotWib } from "@/lib/agent-sop";
import { generateAndSaveDailyAnalyticsReport } from "@/lib/analytics-engine";
import { publishToSelectedPlatforms } from "@/lib/social-publisher";
import type { SocialPlatformId, SocialPublishResult } from "@/types/agency";
import { callAgent, type CallAgentOptions } from "./runner";
import {
  type AgentMessage,
  AgentMessageSchema,
  type OrchestrationRunResult,
} from "./schemas";
import {
  loadWorkflowProjectState,
  saveWorkflowTransition,
} from "./store";

const MAX_ORCHESTRATION_STEPS = 12;
const MAX_QC_RETRIES = 2;

export interface RunWorkflowOptions extends CallAgentOptions {
  /** Platform tujuan default saat PUBLISHER dijalankan setelah Owner ACC. */
  defaultPlatforms?: SocialPlatformId[];
  /** Opsional: URL video yang sudah dirender FFmpeg/Blob jika tersedia. */
  editedVideoUrl?: string;
}

/**
 * Mengirim pratinjau + draf pesan konfirmasi ke Owner melalui WhatsApp Business Cloud API
 * (atau menaruhnya di antrean Dashboard Owner jika kredensial WhatsApp belum diisi).
 *
 * Titik Integrasi WhatsApp Cloud API:
 * - Set `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, dan `OWNER_WHATSAPP_NUMBER` di .env.
 * - Balasan Owner ("ACC" / catatan revisi) diterima oleh endpoint POST `/api/webhook/owner`.
 */
export async function sendWhatsAppPreview(state: AgentMessage): Promise<{
  delivered: boolean;
  channel: "whatsapp_cloud" | "dashboard_queue";
  messagePreview: string;
}> {
  const draft =
    state.payload.owner_message_draft ||
    buildOwnerConfirmationMessage({
      title:
        state.payload.script_and_caption?.concept_title ||
        `Proyek ${state.project_id}`,
      previewLink:
        state.payload.edited_video_url ||
        state.payload.raw_video_url ||
        "/api/demo-video",
      caption: state.payload.script_and_caption?.caption || "",
      hashtags: (state.payload.script_and_caption?.hashtags ?? []).join(" "),
      recommendedSlot:
        state.payload.recommended_publish_time || suggestBestPublishSlotWib(),
    });

  const waToken = process.env.WHATSAPP_CLOUD_API_TOKEN?.trim();
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const ownerPhone = process.env.OWNER_WHATSAPP_NUMBER?.trim();

  if (waToken && waPhoneId && ownerPhone) {
    try {
      const response = await fetch(
        `https://graph.facebook.com/v22.0/${encodeURIComponent(waPhoneId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${waToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: ownerPhone,
            type: "text",
            text: {
              preview_url: true,
              body: `${draft}\n\n[ID Proyek: ${state.project_id}] Balas "ACC" untuk publish, atau tulis catatan revisi.`,
            },
          }),
        }
      );

      if (response.ok) {
        return {
          delivered: true,
          channel: "whatsapp_cloud",
          messagePreview: draft,
        };
      }
    } catch {
      // Fallback aman ke antrean pratinjau Dashboard Owner
    }
  }

  return {
    delivered: false,
    channel: "dashboard_queue",
    messagePreview: draft,
  };
}

/**
 * Menjalankan mesin state-machine multi-agen untuk memproses proyek secara otomatis:
 * - Loop berjalan selama `next_agent` tersedia dan status bukan `WAITING_OWNER_ACC` / `PUBLISHED`.
 * - Setelah CEO selesai (`IN_PROGRESS`), mengeksekusi `SCRIPTWRITER` dan `EDITOR` (rough_cut)
 *   secara PARALEL memakai `Promise.all()`, lalu melanjutkan ke `EDITOR` (finishing).
 * - Saat mencapai `WAITING_OWNER_ACC`, memanggil `sendWhatsAppPreview()` dan menghentikan loop (`break`).
 * - `PUBLISHER` hanya dieksekusi jika `status === "APPROVED"` (validasi Human-in-the-Loop mutlak).
 */
export async function runWorkflowStep(
  initialState: AgentMessage,
  options?: RunWorkflowOptions
): Promise<OrchestrationRunResult> {
  let current = AgentMessageSchema.parse(initialState);
  const history: AgentMessage[] = [];
  let stepsExecuted = 0;

  while (
    current.next_agent !== null &&
    current.status !== "WAITING_OWNER_ACC" &&
    current.status !== "PUBLISHED" &&
    stepsExecuted < MAX_ORCHESTRATION_STEPS
  ) {
    stepsExecuted += 1;
    const targetAgent = current.next_agent;

    // GERBANG MUTLAK HUMAN-IN-THE-LOOP:
    // Dilarang keras menjalankan PUBLISHER bila status bukan APPROVED dari Owner.
    if (targetAgent === "PUBLISHER" && current.status !== "APPROVED") {
      current = AgentMessageSchema.parse({
        ...current,
        sender_agent: "CONFIRMATION",
        next_agent: "PUBLISHER",
        status: "WAITING_OWNER_ACC",
      });
      await sendWhatsAppPreview(current);
      await saveWorkflowTransition(current, {
        note: "Diblokir otomatis oleh gerbang Human-in-the-Loop: menunggu ACC Owner.",
      });
      return {
        finalState: current,
        history,
        stepsExecuted,
        pausedForOwnerApproval: true,
      };
    }

    if (targetAgent === "CEO") {
      const ceoOut = await callAgent("CEO", current, options);
      history.push(ceoOut);
      await saveWorkflowTransition(ceoOut, {
        note: ceoOut.payload.creative_brief,
      });

      if (ceoOut.status === "IN_PROGRESS") {
        // EKSEKUSI PARALEL:
        // SCRIPTWRITER dan EDITOR (mode rough cut / parameter dasar & FFmpeg plan) berjalan bersamaan.
        const [scriptRes, roughCutRes] = await Promise.all([
          callAgent("SCRIPTWRITER", ceoOut, options),
          callAgent("EDITOR", ceoOut, {
            ...options,
            editorMode: "rough_cut",
          }),
        ]);

        history.push(scriptRes, roughCutRes);

        const mergedAfterParallel = AgentMessageSchema.parse({
          project_id: ceoOut.project_id,
          sender_agent: "SCRIPTWRITER",
          next_agent: "EDITOR",
          status: "IN_PROGRESS",
          payload: {
            ...ceoOut.payload,
            ...roughCutRes.payload,
            ...scriptRes.payload,
            edit_parameters: roughCutRes.payload.edit_parameters,
            edited_video_url:
              options?.editedVideoUrl ||
              roughCutRes.payload.edited_video_url ||
              ceoOut.payload.edited_video_url ||
              ceoOut.payload.raw_video_url,
          },
        });

        await saveWorkflowTransition(mergedAfterParallel, {
          note: "Eksekusi paralel SCRIPTWRITER + EDITOR (rough_cut) selesai; diteruskan ke EDITOR (finishing).",
          editedVideoUrlOverride: mergedAfterParallel.payload.edited_video_url,
        });

        current = mergedAfterParallel;
        continue;
      }

      current = ceoOut;
      continue;
    }

    if (targetAgent === "SCRIPTWRITER") {
      const scriptOut = await callAgent("SCRIPTWRITER", current, options);
      const normalized = AgentMessageSchema.parse({
        ...scriptOut,
        next_agent: "EDITOR",
        status: "IN_PROGRESS",
      });
      history.push(normalized);
      await saveWorkflowTransition(normalized, {
        note: `Naskah diperbarui (${normalized.payload.script_and_caption?.concept_title || "revisi"}).`,
      });
      current = normalized;
      continue;
    }

    if (targetAgent === "EDITOR") {
      // TITIK INTEGRASI RENDERING FFMPEG:
      // Di mode dev lokal atau worker FFmpeg terpisah, parameter `edit_parameters.ffmpeg_command`
      // dapat dieksekusi via child_process / cloud render dan hasilnya diunggah ke Vercel Blob (`edited_video_url`).
      const editorOut = await callAgent("EDITOR", current, {
        ...options,
        editorMode: "finishing",
      });
      const resolvedUrl =
        options?.editedVideoUrl ||
        editorOut.payload.edited_video_url ||
        current.payload.edited_video_url ||
        current.payload.raw_video_url;

      const normalized = AgentMessageSchema.parse({
        ...editorOut,
        next_agent: "QC",
        status: "IN_PROGRESS",
        payload: {
          ...editorOut.payload,
          edited_video_url: resolvedUrl,
        },
      });
      history.push(normalized);
      await saveWorkflowTransition(normalized, {
        note: `Finishing 9:16 + sinkronisasi audio/subtitle siap diaudit QC.`,
        editedVideoUrlOverride: resolvedUrl,
      });
      current = normalized;
      continue;
    }

    if (targetAgent === "QC") {
      const qcOut = await callAgent("QC", current, options);
      const prevRetries = current.payload.qc_retries ?? 0;

      if (qcOut.status === "REVISION_NEEDED" && prevRetries < MAX_QC_RETRIES) {
        const nextRetryCount = prevRetries + 1;
        const retryState = AgentMessageSchema.parse({
          ...qcOut,
          next_agent:
            qcOut.next_agent === "SCRIPTWRITER" ? "SCRIPTWRITER" : "EDITOR",
          payload: {
            ...qcOut.payload,
            qc_retries: nextRetryCount,
          },
        });
        history.push(retryState);
        await saveWorkflowTransition(retryState, {
          note: `Revisi QC #${nextRetryCount}: ${retryState.payload.revision_notes || "Perbaikan teknis"}`,
        });
        current = retryState;
        continue;
      }

      // Jika lolos QC (atau batas retry QC tercapai), teruskan ke gerbang CONFIRMATION
      const escalatedToConfirmation = AgentMessageSchema.parse({
        ...qcOut,
        sender_agent: "QC",
        next_agent: "CONFIRMATION",
        status: "WAITING_OWNER_ACC",
        payload: {
          ...qcOut.payload,
          qc_retries: prevRetries,
        },
      });
      history.push(escalatedToConfirmation);
      await saveWorkflowTransition(escalatedToConfirmation, {
        note: "QC Lolos -> diteruskan ke 5. Konfirmasi Upload untuk membuat pesan preview Owner.",
      });
      current = escalatedToConfirmation;

      // Jalankan agen CONFIRMATION segera agar owner_message_draft siap sebelum pause
      stepsExecuted += 1;
      const confirmOut = await callAgent("CONFIRMATION", current, options);
      const gatedState = AgentMessageSchema.parse({
        ...confirmOut,
        sender_agent: "CONFIRMATION",
        next_agent: "PUBLISHER",
        status: "WAITING_OWNER_ACC",
      });
      history.push(gatedState);
      const waResult = await sendWhatsAppPreview(gatedState);
      await saveWorkflowTransition(gatedState, {
        note: `Menunggu ACC Owner (${waResult.channel}): ketik ACC atau kirim catatan revisi.`,
      });
      current = gatedState;
      break;
    }

    if (targetAgent === "CONFIRMATION") {
      const confirmOut = await callAgent("CONFIRMATION", current, options);
      const gatedState = AgentMessageSchema.parse({
        ...confirmOut,
        sender_agent: "CONFIRMATION",
        next_agent: "PUBLISHER",
        status: "WAITING_OWNER_ACC",
      });
      history.push(gatedState);
      const waResult = await sendWhatsAppPreview(gatedState);
      await saveWorkflowTransition(gatedState, {
        note: `Menunggu ACC Owner (${waResult.channel}) sebelum membuka kunci Publisher.`,
      });
      current = gatedState;
      break;
    }

    if (targetAgent === "PUBLISHER") {
      // TITIK INTEGRASI TIKTOK, FACEBOOK & INSTAGRAM CONTENT POSTING API:
      // Menggunakan `publishToSelectedPlatforms()` yang sudah mendukung OAuth TikTok Sandbox,
      // Meta Instagram Reels Graph API, Facebook Reels API, dan max 3x retry.
      const pubMetaOut = await callAgent("PUBLISHER", current, options);
      const projectRecord = await getProjectById(current.project_id);

      let publishResults: SocialPublishResult[] = [];
      let publishedUrl = pubMetaOut.payload.published_url || "";
      const publishedUrlsMap: Record<string, string> = {};

      if (projectRecord) {
        const chosenPlatforms: SocialPlatformId[] =
          options?.defaultPlatforms?.length
            ? options.defaultPlatforms
            : (current.payload.target_platforms as SocialPlatformId[] | undefined)
                ?.length
              ? (current.payload.target_platforms as SocialPlatformId[])
              : ["tiktok", "instagram", "facebook"];

        const resolvedVideoUrl =
          options?.editedVideoUrl ||
          current.payload.edited_video_url ||
          projectRecord.editedVideoUrl ||
          projectRecord.rawVideoUrl;

        publishResults = await publishToSelectedPlatforms({
          project: projectRecord,
          resolvedVideoUrl,
          platforms: chosenPlatforms,
        });

        for (const r of publishResults) {
          publishedUrlsMap[r.platform] =
            r.externalId ? `${r.platform}:${r.externalId}` : r.message;
        }
        const firstSuccess = publishResults.find((r) => r.externalId);
        if (firstSuccess?.externalId) {
          publishedUrl = `https://www.tiktok.com/@dyan_daulay/video/${firstSuccess.externalId}`;
        }
      }

      const publishedState = AgentMessageSchema.parse({
        ...pubMetaOut,
        sender_agent: "PUBLISHER",
        next_agent: "ANALYST",
        status: "PUBLISHED",
        payload: {
          ...pubMetaOut.payload,
          published_url:
            publishedUrl ||
            pubMetaOut.payload.published_url ||
            `published://${current.project_id}`,
          published_urls:
            Object.keys(publishedUrlsMap).length > 0
              ? publishedUrlsMap
              : pubMetaOut.payload.published_urls,
          published_at: new Date().toISOString(),
        },
      });

      history.push(publishedState);
      await saveWorkflowTransition(publishedState, {
        note: `Publikasi dieksekusi (${publishResults.map((r) => `${r.platform}:${r.status}`).join(", ") || "metadata siap"}).`,
        publishResults,
      });
      current = publishedState;
      break;
    }

    if (targetAgent === "ANALYST") {
      const analystOut = await callAgent("ANALYST", current, options);
      history.push(analystOut);
      await saveWorkflowTransition(analystOut, {
        note: analystOut.payload.analytics_summary,
      });
      await generateAndSaveDailyAnalyticsReport({
        apiKey: options?.apiKey,
        model: options?.model,
      }).catch(() => undefined);
      current = analystOut;
      continue;
    }
  }

  return {
    finalState: current,
    history,
    stepsExecuted,
    pausedForOwnerApproval: current.status === "WAITING_OWNER_ACC",
  };
}

/**
 * Helper pembantu untuk cron-job `/api/cron/analyze`:
 * Mengeksekusi agen `ANALYST` untuk satu proyek berstatus PUBLISHED dan meneruskan rekomendasinya ke `CEO`.
 */
export async function analyzePublishedProjectAndFeedbackCeo(
  projectId: string,
  options?: CallAgentOptions
): Promise<{ analystState: AgentMessage; ceoFeedbackState: AgentMessage } | null> {
  const loaded = await loadWorkflowProjectState(projectId);
  if (!loaded) return null;

  const analystInput = AgentMessageSchema.parse({
    ...loaded.state,
    next_agent: "ANALYST",
  });

  const analystOut = await callAgent("ANALYST", analystInput, options);
  const analystSaved = AgentMessageSchema.parse({
    ...analystOut,
    status: "PUBLISHED",
    next_agent: "CEO",
  });
  await saveWorkflowTransition(analystSaved, {
    note: analystSaved.payload.analytics_summary,
  });

  const ceoBriefFromAnalytics = AgentMessageSchema.parse({
    ...analystSaved,
    sender_agent: "CEO",
    next_agent: null,
    status: "PUBLISHED",
    payload: {
      ...analystSaved.payload,
      creative_brief: `[Evaluasi Strategi CEO dari Laporan Analisa] ${analystSaved.payload.analytics_summary || "Optimalkan hook 3 detik pertama & pacing konten berikutnya."}`,
    },
  });
  await saveWorkflowTransition(ceoBriefFromAnalytics, {
    note: ceoBriefFromAnalytics.payload.creative_brief,
  });

  return {
    analystState: analystSaved,
    ceoFeedbackState: ceoBriefFromAnalytics,
  };
}
