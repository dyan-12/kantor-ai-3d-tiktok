import crypto from "node:crypto";
import type {
  SocialPlatformId,
  SocialPublishResult,
  VideoProjectRecord,
} from "@/types/agency";
import { getResolvedSocialCredentials } from "./social-settings";

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isPublicHttpsUrl(url: string): boolean {
  return url.startsWith("https://") && !url.includes("localhost") && !url.includes("127.0.0.1");
}

function buildCaptionWithTags(project: VideoProjectRecord): string {
  const cap = project.caption.trim();
  const tags = project.hashtags.trim();
  return [cap, tags].filter(Boolean).join("\n\n").slice(0, 2200);
}

async function publishToTikTok(
  project: VideoProjectRecord,
  videoUrl: string,
  accessToken: string,
  mode: "draft" | "direct"
): Promise<SocialPublishResult> {
  const now = new Date().toISOString();
  if (!accessToken) {
    return {
      platform: "tiktok",
      label: "TikTok",
      status: "manual_ready",
      message:
        "Token TikTok belum terhubung — gunakan Paket Siap Upload (Unduh Video + Salin Caption) untuk upload aman via TikTok Studio.",
      publishedAt: now,
    };
  }
  if (!isPublicHttpsUrl(videoUrl)) {
    return {
      platform: "tiktok",
      label: "TikTok",
      status: "manual_ready",
      message:
        "TikTok API membutuhkan URL video HTTPS publik (upload file MP4 via Vercel Blob / URL publik). Paket Siap Upload tersedia untuk posting manual.",
      publishedAt: now,
    };
  }

  try {
    const endpoint =
      mode === "direct"
        ? "https://open.tiktokapis.com/v2/post/publish/video/init/"
        : "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/";

    const bodyPayload =
      mode === "direct"
        ? {
            post_info: {
              title: buildCaptionWithTags(project).slice(0, 150) || project.title,
              privacy_level: "PUBLIC_TO_EVERYONE",
              disable_duet: false,
              disable_comment: false,
              disable_stitch: false,
            },
            source_info: {
              source: "PULL_FROM_URL",
              video_url: videoUrl,
            },
          }
        : {
            source_info: {
              source: "PULL_FROM_URL",
              video_url: videoUrl,
            },
          };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify(bodyPayload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      data?: { publish_id?: string };
      error?: { code?: string; message?: string };
    };

    if (!res.ok || (data.error?.code && data.error.code !== "ok")) {
      // Fallback automatically to FILE_UPLOAD if domain ownership for video URL isn't verified yet (e.g. external Blob / Sandbox)
      const errCode = (data.error?.code || "").toLowerCase();
      const errMsg = (data.error?.message || "").toLowerCase();
      if (
        errCode.includes("url") ||
        errMsg.includes("ownership") ||
        errMsg.includes("domain")
      ) {
        const vidRes = await fetch(videoUrl);
        if (vidRes.ok) {
          const arrBuf = await vidRes.arrayBuffer();
          const videoBytes = Buffer.from(arrBuf);
          const initUploadPayload =
            mode === "direct"
              ? {
                  post_info: {
                    title:
                      buildCaptionWithTags(project).slice(0, 150) ||
                      project.title,
                    privacy_level: "PUBLIC_TO_EVERYONE",
                    disable_duet: false,
                    disable_comment: false,
                    disable_stitch: false,
                  },
                  source_info: {
                    source: "FILE_UPLOAD",
                    video_size: videoBytes.length,
                    chunk_size: videoBytes.length,
                    total_chunk_count: 1,
                  },
                }
              : {
                  source_info: {
                    source: "FILE_UPLOAD",
                    video_size: videoBytes.length,
                    chunk_size: videoBytes.length,
                    total_chunk_count: 1,
                  },
                };

          const initUpRes = await fetch(endpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json; charset=UTF-8",
            },
            body: JSON.stringify(initUploadPayload),
          });
          const initUpData = (await initUpRes.json().catch(() => ({}))) as {
            data?: { publish_id?: string; upload_url?: string };
            error?: { code?: string; message?: string };
          };
          if (
            initUpRes.ok &&
            initUpData.data?.upload_url &&
            (!initUpData.error?.code || initUpData.error.code === "ok")
          ) {
            const putRes = await fetch(initUpData.data.upload_url, {
              method: "PUT",
              headers: {
                "Content-Range": `bytes 0-${videoBytes.length - 1}/${videoBytes.length}`,
                "Content-Type": "video/mp4",
              },
              body: videoBytes,
            });
            if (putRes.ok) {
              return {
                platform: "tiktok",
                label: "TikTok",
                status: "sent",
                externalId: initUpData.data.publish_id,
                message:
                  mode === "direct"
                    ? "Berhasil dikirim ke TikTok Direct Post (via File Upload)!"
                    : "Berhasil dikirim ke Draft/Inbox TikTok Anda (via File Upload)! Buka aplikasi TikTok di HP untuk tambah musik & tekan Post.",
                publishedAt: now,
              };
            }
          }
        }
      }

      return {
        platform: "tiktok",
        label: "TikTok",
        status: "error",
        message:
          data.error?.message ||
          `TikTok API menolak (${res.status}). Pastikan token valid & domain URL video terverifikasi di TikTok Developer.`,
        publishedAt: now,
      };
    }

    return {
      platform: "tiktok",
      label: "TikTok",
      status: "sent",
      externalId: data.data?.publish_id,
      message:
        mode === "direct"
          ? "Berhasil dikirim ke TikTok Direct Post!"
          : "Berhasil dikirim ke Draft/Inbox TikTok Anda! Buka aplikasi TikTok di HP untuk tambah musik & tekan Post.",
      publishedAt: now,
    };
  } catch (err) {
    return {
      platform: "tiktok",
      label: "TikTok",
      status: "error",
      message: err instanceof Error ? err.message : "Gagal menghubungi TikTok API.",
      publishedAt: now,
    };
  }
}

async function publishToInstagram(
  project: VideoProjectRecord,
  videoUrl: string,
  metaToken: string,
  igUserId: string
): Promise<SocialPublishResult> {
  const now = new Date().toISOString();
  if (!metaToken || !igUserId) {
    return {
      platform: "instagram",
      label: "Instagram Reels",
      status: "manual_ready",
      message:
        "Instagram Business API belum diisi Token/ID — silakan upload lewat Paket Siap Upload & Meta Business Suite.",
      publishedAt: now,
    };
  }
  if (!isPublicHttpsUrl(videoUrl)) {
    return {
      platform: "instagram",
      label: "Instagram Reels",
      status: "manual_ready",
      message:
        "Instagram Graph API membutuhkan URL video HTTPS publik. Gunakan Paket Siap Upload untuk posting langsung.",
      publishedAt: now,
    };
  }

  try {
    const createUrl = new URL(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media`
    );
    const params = new URLSearchParams({
      media_type: "REELS",
      video_url: videoUrl,
      caption: buildCaptionWithTags(project),
      access_token: metaToken,
    });

    const createRes = await fetch(createUrl.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    const createData = (await createRes.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!createRes.ok || !createData.id) {
      return {
        platform: "instagram",
        label: "Instagram Reels",
        status: "error",
        message:
          createData.error?.message ||
          `Gagal membuat container Reels (${createRes.status}).`,
        publishedAt: now,
      };
    }

    const containerId = createData.id;
    let ready = false;
    for (let i = 0; i < 6; i++) {
      await delay(2000);
      const statusRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(containerId)}?fields=status_code&access_token=${encodeURIComponent(metaToken)}`
      );
      const st = (await statusRes.json().catch(() => ({}))) as {
        status_code?: string;
      };
      if (st.status_code === "FINISHED") {
        ready = true;
        break;
      }
      if (st.status_code === "ERROR") {
        return {
          platform: "instagram",
          label: "Instagram Reels",
          status: "error",
          message: "Instagram gagal memproses format video Reels.",
          publishedAt: now,
        };
      }
    }

    if (!ready) {
      return {
        platform: "instagram",
        label: "Instagram Reels",
        status: "sent",
        externalId: containerId,
        message:
          "Video sedang diproses di antrean server Instagram (Container ID terbuat).",
        publishedAt: now,
      };
    }

    const pubParams = new URLSearchParams({
      creation_id: containerId,
      access_token: metaToken,
    });
    const pubRes = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}/media_publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: pubParams.toString(),
      }
    );
    const pubData = (await pubRes.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!pubRes.ok || !pubData.id) {
      return {
        platform: "instagram",
        label: "Instagram Reels",
        status: "error",
        message:
          pubData.error?.message ||
          `Gagal publish container IG (${pubRes.status}).`,
        publishedAt: now,
      };
    }

    return {
      platform: "instagram",
      label: "Instagram Reels",
      status: "sent",
      externalId: pubData.id,
      message: "Berhasil dipublikasikan ke Instagram Reels!",
      publishedAt: now,
    };
  } catch (err) {
    return {
      platform: "instagram",
      label: "Instagram Reels",
      status: "error",
      message:
        err instanceof Error ? err.message : "Gagal menghubungi Instagram Graph API.",
      publishedAt: now,
    };
  }
}

async function publishToFacebook(
  project: VideoProjectRecord,
  videoUrl: string,
  metaToken: string,
  fbPageId: string
): Promise<SocialPublishResult> {
  const now = new Date().toISOString();
  if (!metaToken || !fbPageId) {
    return {
      platform: "facebook",
      label: "Facebook Page / Reels",
      status: "manual_ready",
      message:
        "Facebook Page API belum diisi Token/Page ID — silakan upload via Paket Siap Upload & Meta Business Suite.",
      publishedAt: now,
    };
  }
  if (!isPublicHttpsUrl(videoUrl)) {
    return {
      platform: "facebook",
      label: "Facebook Page / Reels",
      status: "manual_ready",
      message:
        "Facebook Graph API membutuhkan URL video HTTPS publik. Gunakan Paket Siap Upload untuk posting manual.",
      publishedAt: now,
    };
  }

  try {
    // Resolve Page Access Token from User Access Token if available (required by /{pageId}/videos)
    let pageToken = metaToken;
    try {
      const ptRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(fbPageId)}?fields=access_token&access_token=${encodeURIComponent(metaToken)}`
      );
      const ptData = (await ptRes.json().catch(() => ({}))) as {
        access_token?: string;
      };
      if (ptRes.ok && ptData.access_token) {
        pageToken = ptData.access_token;
      }
    } catch {
      // Fallback cleanly to supplied token
    }

    const params = new URLSearchParams({
      file_url: videoUrl,
      title: project.title,
      description: buildCaptionWithTags(project),
      access_token: pageToken,
    });
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(fbPageId)}/videos`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      }
    );
    const data = (await res.json().catch(() => ({}))) as {
      id?: string;
      error?: { message?: string };
    };
    if (!res.ok || !data.id) {
      return {
        platform: "facebook",
        label: "Facebook Page / Reels",
        status: "error",
        message:
          data.error?.message || `Facebook API gagal (${res.status}).`,
        publishedAt: now,
      };
    }

    return {
      platform: "facebook",
      label: "Facebook Page / Reels",
      status: "sent",
      externalId: data.id,
      message: "Berhasil diunggah ke Facebook Page!",
      publishedAt: now,
    };
  } catch (err) {
    return {
      platform: "facebook",
      label: "Facebook Page / Reels",
      status: "error",
      message:
        err instanceof Error ? err.message : "Gagal menghubungi Facebook Graph API.",
      publishedAt: now,
    };
  }
}

async function dispatchWebhook(
  project: VideoProjectRecord,
  videoUrl: string,
  requestedPlatforms: SocialPlatformId[],
  webhookUrl: string,
  webhookSecret: string
): Promise<SocialPublishResult> {
  const now = new Date().toISOString();
  if (!webhookUrl) {
    return {
      platform: "webhook",
      label: "Webhook (n8n / Make)",
      status: "manual_ready",
      message: "Webhook URL belum diatur di Pengaturan API.",
      publishedAt: now,
    };
  }

  try {
    const payloadStr = JSON.stringify({
      event: "agen_ai.ready_to_publish",
      approvedByOwner: true,
      timestamp: now,
      projectId: project.id,
      title: project.title,
      videoUrl,
      caption: project.caption,
      hashtags: project.hashtags,
      fullCaption: buildCaptionWithTags(project),
      platforms: requestedPlatforms,
    });

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (webhookSecret) {
      const sig = crypto
        .createHmac("sha256", webhookSecret)
        .update(payloadStr)
        .digest("hex");
      headers["x-agen-signature"] = sig;
    }

    const res = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: payloadStr,
    });
    if (!res.ok) {
      return {
        platform: "webhook",
        label: "Webhook (n8n / Make)",
        status: "error",
        message: `Webhook merespons status HTTP ${res.status}.`,
        publishedAt: now,
      };
    }

    return {
      platform: "webhook",
      label: "Webhook (n8n / Make)",
      status: "sent",
      message: "Payload video & caption berhasil dikirim ke Webhook!",
      publishedAt: now,
    };
  } catch (err) {
    return {
      platform: "webhook",
      label: "Webhook (n8n / Make)",
      status: "error",
      message: err instanceof Error ? err.message : "Gagal mengirim ke Webhook.",
      publishedAt: now,
    };
  }
}

async function runWithRetryMax3(
  fn: () => Promise<SocialPublishResult>
): Promise<SocialPublishResult> {
  const MAX_RETRIES = 3;
  let lastResult = await fn();
  if (lastResult.status !== "error") return lastResult;

  for (let attempt = 2; attempt <= MAX_RETRIES; attempt++) {
    await delay(attempt * 500);
    lastResult = await fn();
    if (lastResult.status !== "error") {
      return {
        ...lastResult,
        message: `${lastResult.message} (Berhasil pada percobaan ke-${attempt}/${MAX_RETRIES})`,
      };
    }
  }

  return {
    ...lastResult,
    message: `[Gagal setelah ${MAX_RETRIES}x retry API] ${lastResult.message}`,
  };
}

export async function publishToSelectedPlatforms(params: {
  project: VideoProjectRecord;
  resolvedVideoUrl: string;
  platforms?: SocialPlatformId[];
}): Promise<SocialPublishResult[]> {
  const creds = await getResolvedSocialCredentials();
  const chosen: SocialPlatformId[] =
    params.platforms && params.platforms.length > 0
      ? params.platforms
      : ["manual_pack"];

  const results: SocialPublishResult[] = [];
  const now = new Date().toISOString();

  if (chosen.includes("download_hd")) {
    results.push({
      platform: "download_hd",
      label: "Download Video HD",
      status: "manual_ready",
      message:
        "File video HD siap diunduh langsung ke perangkat Anda.",
      publishedAt: now,
    });
  }

  if (chosen.includes("manual_pack") && !chosen.includes("download_hd")) {
    results.push({
      platform: "manual_pack",
      label: "Paket Siap Upload (100% Aman)",
      status: "manual_ready",
      message:
        "Video, caption, dan hashtag siap diunduh/disalin untuk upload aman ke TikTok, Instagram & Facebook.",
      publishedAt: now,
    });
  }

  if (chosen.includes("tiktok")) {
    results.push(
      await runWithRetryMax3(() =>
        publishToTikTok(
          params.project,
          params.resolvedVideoUrl,
          creds.tiktokAccessToken,
          creds.tiktokMode
        )
      )
    );
  }

  if (chosen.includes("instagram")) {
    results.push(
      await runWithRetryMax3(() =>
        publishToInstagram(
          params.project,
          params.resolvedVideoUrl,
          creds.metaAccessToken,
          creds.instagramAccountId
        )
      )
    );
  }

  if (chosen.includes("facebook")) {
    results.push(
      await runWithRetryMax3(() =>
        publishToFacebook(
          params.project,
          params.resolvedVideoUrl,
          creds.metaAccessToken,
          creds.facebookPageId
        )
      )
    );
  }

  if (chosen.includes("webhook")) {
    results.push(
      await runWithRetryMax3(() =>
        dispatchWebhook(
          params.project,
          params.resolvedVideoUrl,
          chosen,
          creds.webhookUrl,
          creds.webhookSecret
        )
      )
    );
  }

  return results;
}
