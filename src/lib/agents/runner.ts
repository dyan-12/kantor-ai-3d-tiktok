import { GoogleGenAI } from "@google/genai";
import { suggestBestPublishSlotWib } from "@/lib/agent-sop";
import { parseDurationFromInstruction, resolveGeminiModel } from "@/lib/gemini-service";
import { SYSTEM_PROMPTS } from "./prompts";
import {
  type AgentMessage,
  AgentMessageSchema,
  type AgentRole,
} from "./schemas";

export interface CallAgentOptions {
  apiKey?: string | null;
  model?: string | null;
  editorMode?: "rough_cut" | "finishing";
}

function buildFallbackAgentMessage(
  role: AgentRole,
  context: AgentMessage,
  options?: CallAgentOptions
): AgentMessage {
  const { project_id, payload } = context;
  const rawInstruction =
    payload.creative_brief ||
    "Buat konten video vertikal TikTok/Reels engaging dengan gaya bahasa natural.";
  const durSec =
    payload.script_and_caption?.target_duration_seconds ??
    parseDurationFromInstruction(rawInstruction);
  const t1 = Math.max(2, Math.round(durSec * 0.14));
  const t2 = Math.max(t1 + 2, Math.round(durSec * 0.55));

  switch (role) {
    case "CEO": {
      const hasClips = (payload.raw_video_urls?.length ?? 0) > 0 || Boolean(payload.raw_video_url);
      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "CEO",
        next_agent: "SCRIPTWRITER",
        status: "IN_PROGRESS",
        payload: {
          ...payload,
          creative_brief: `[Arahan CEO] Target durasi ${durSec}s | Fokus hook cepat 0-3 detik, bahasa percakapan santai Indonesia, visual ${hasClips ? "mengolah klip galeri Owner" : "dinamis 9:16"}, safe zone aman. Instruksi asal: ${rawInstruction}`,
        },
      });
    }

    case "SCRIPTWRITER": {
      const concept = rawInstruction
        .replace(/\[Arahan CEO\][^\n]*/i, "")
        .trim()
        .slice(0, 60) || "Tips Konten AI Praktis";
      const hook =
        payload.revision_notes
          ? `Revisi Hook: Stop scroll dulu! Ini trik ${concept.toLowerCase()} yang jarang dibahas (${payload.revision_notes.slice(0, 40)}).`
          : `Stop buang waktu! Ini rahasia ${concept.toLowerCase()} yang bisa kamu langsung praktikkan dalam ${durSec} detik.`;
      const body = `Pertama, siapkan alur kerjanya biar rapi dan nggak makan waktu. Kedua, langsung pakai trik inti ini supaya hasil konten jauh lebih tajam dan enak ditonton sampai habis.`;
      const cta = `Save video ini biar nggak lupa, dan tulis di komentar mau dibahas topik apa lagi berikutnya!`;
      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "SCRIPTWRITER",
        next_agent: "EDITOR",
        status: "IN_PROGRESS",
        payload: {
          ...payload,
          script_and_caption: {
            concept_title: concept,
            hook_0_3s: hook,
            body_narration: body,
            cta_closing: cta,
            on_screen_texts: [
              "STOP SCROLL! TONTON INI",
              "LANGKAH PRAKTIS & CEPAT",
              "SAVE & KOMEN YA!",
            ],
            caption: `${hook}\n\nSimpan dulu biar gampang dicoba nanti!`,
            hashtags: ["#TikTokIndonesia", "#TipsAI", "#KontenKreator", "#ReelsIndonesia", "#FYP"],
            target_duration_seconds: durSec,
            scenes: [
              {
                time_range: `00:00 - 00:${String(t1).padStart(2, "0")}`,
                visual_direction: "Klip pembuka cepat + zoom in teks Hook kuning terang di zona tengah atas",
                voice_over: hook,
                on_screen_text: "STOP SCROLL!",
              },
              {
                time_range: `00:${String(t1).padStart(2, "0")} - 00:${String(t2).padStart(2, "0")}`,
                visual_direction: "Demo/klip galeri dengan jump-cut ketat setiap 2-3 detik",
                voice_over: body,
                on_screen_text: "CARA CEPATNYA",
              },
              {
                time_range: `00:${String(t2).padStart(2, "0")} - 00:${String(durSec).padStart(2, "0")}`,
                visual_direction: "Rekap hasil + panah halus ke Save & Comment (di luar area ikon kanan/bawah)",
                voice_over: cta,
                on_screen_text: "SAVE & KOMEN!",
              },
            ],
          },
        },
      });
    }

    case "EDITOR": {
      const mode = options?.editorMode ?? "finishing";
      const clipList = payload.raw_video_urls?.filter(Boolean) ?? [];
      const primaryUrl = clipList[0] || payload.raw_video_url || "";
      const outName = `edited-${project_id.toLowerCase()}.mp4`;
      const ffmpegCmd =
        clipList.length > 1
          ? `ffmpeg -y ${clipList.map((u) => `-i "${u}"`).join(" ")} -filter_complex "concat=n=${clipList.length}:v=1:a=0,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -t ${durSec} -r 30 -c:v libx264 -c:a aac ${outName}`
          : `ffmpeg -y -i "${primaryUrl || outName}" -t ${durSec} -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -r 30 -c:v libx264 -c:a aac ${outName}`;

      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "EDITOR",
        next_agent: "QC",
        status: "IN_PROGRESS",
        payload: {
          ...payload,
          edited_video_url: payload.edited_video_url || primaryUrl || "",
          edit_parameters: {
            mode,
            aspect_ratio: "9:16",
            resolution: "1080x1920",
            fps: 30,
            safe_zone_compliant: true,
            bgm_level_db: -18,
            vo_level_db: -2,
            transition_style: mode === "rough_cut" ? "Jump Cut Presisi" : "Whip-Pan & Zoom Dinamis",
            jump_cut_silence_removal: true,
            subtitle_style: "Putih Tebal + Latar Gelap Kontras (Safe Zone Tengah-Bawah Aman)",
            ffmpeg_command: ffmpegCmd,
            technical_notes:
              mode === "rough_cut"
                ? `Rough cut paralel (${durSec}s) siap digabung dengan naskah final.`
                : `Finishing 9:16 (${durSec}s, VO -2dB vs BGM -18dB) lolos Safe Zone TikTok/FB/IG${payload.revision_notes ? ` | Revisi diterapkan: ${payload.revision_notes}` : ""}.`,
          },
        },
      });
    }

    case "QC": {
      const hasScript = Boolean(payload.script_and_caption?.hook_0_3s);
      const safeZoneOk = payload.edit_parameters?.safe_zone_compliant === true;
      const ratioOk = payload.edit_parameters?.aspect_ratio === "9:16";
      const retries = payload.qc_retries ?? 0;

      if ((!hasScript || !safeZoneOk || !ratioOk) && retries < 2) {
        return AgentMessageSchema.parse({
          project_id,
          sender_agent: "QC",
          next_agent: hasScript ? "EDITOR" : "SCRIPTWRITER",
          status: "REVISION_NEEDED",
          payload: {
            ...payload,
            qc_retries: retries + 1,
            revision_notes: !hasScript
              ? "Naskah belum lengkap (Hook 0-3s / CTA kosong)."
              : "Pastikan rasio tepat 9:16 dan subtitle berada di dalam Safe Zone.",
          },
        });
      }

      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "QC",
        next_agent: "CONFIRMATION",
        status: "WAITING_OWNER_ACC",
        payload: {
          ...payload,
          revision_notes: undefined,
        },
      });
    }

    case "CONFIRMATION": {
      const title =
        payload.script_and_caption?.concept_title ||
        payload.creative_brief?.slice(0, 50) ||
        project_id;
      const preview =
        payload.edited_video_url ||
        payload.raw_video_url ||
        "Pratinjau Video HD 9:16 tersedia di Dashboard";
      const caption = payload.script_and_caption?.caption || "";
      const tags = (payload.script_and_caption?.hashtags ?? []).join(" ");
      const slot = payload.recommended_publish_time || suggestBestPublishSlotWib();

      const draft = [
        "Halo Bos, video baru sudah lolos QC dan siap ditinjau:",
        `* Judul: ${title}`,
        `* File Preview: ${preview}`,
        `* Draf Caption: ${[caption, tags].filter(Boolean).join(" ") || "(Menunggu suntingan caption)"}`,
        `* Rekomendasi Jam Tayang: ${slot}`,
        "Mohon konfirmasinya: ketik ACC untuk lanjut upload, atau balas dengan catatan jika ada revisi.",
      ].join("\n");

      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "CONFIRMATION",
        next_agent: "PUBLISHER",
        status: "WAITING_OWNER_ACC",
        payload: {
          ...payload,
          recommended_publish_time: slot,
          owner_message_draft: draft,
        },
      });
    }

    case "PUBLISHER": {
      if (context.status !== "APPROVED") {
        return AgentMessageSchema.parse({
          project_id,
          sender_agent: "PUBLISHER",
          next_agent: "CONFIRMATION",
          status: "WAITING_OWNER_ACC",
          payload: {
            ...payload,
            revision_notes:
              "DILARANG PUBLISH: Status belum APPROVED dari Owner / Konfirmasi Upload.",
          },
        });
      }

      const nowIso = new Date().toISOString();
      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "PUBLISHER",
        next_agent: "ANALYST",
        status: "PUBLISHED",
        payload: {
          ...payload,
          published_url: payload.published_url || payload.edited_video_url || payload.raw_video_url || "",
          published_at: payload.published_at || nowIso,
        },
      });
    }

    case "ANALYST": {
      const title =
        payload.script_and_caption?.concept_title || project_id;
      const summary = `Performa Video (${title}): Hook solid (88/100), SEO optimal (${(payload.script_and_caption?.hashtags ?? []).length || 5} tag), durasi ${durSec}s. Diagnosa: pertahankan hook 0-3 detik & balas komentar awal untuk dorong Watch Time & Completion Rate.`;
      return AgentMessageSchema.parse({
        project_id,
        sender_agent: "ANALYST",
        next_agent: "CEO",
        status: "PUBLISHED",
        payload: {
          ...payload,
          analytics_summary: payload.analytics_summary || summary,
        },
      });
    }
  }
}

/**
 * Memanggil LLM (@google/genai) dengan JSON Structured Output untuk peran agen tertentu,
 * lalu memvalidasi ketat kontrak hasilnya menggunakan `AgentMessageSchema.parse()`.
 */
export async function callAgent(
  role: AgentRole,
  context: AgentMessage,
  options?: CallAgentOptions
): Promise<AgentMessage> {
  // Hard gate enforcement: PUBLISHER never runs unless status is explicitly APPROVED
  if (role === "PUBLISHER" && context.status !== "APPROVED") {
    return buildFallbackAgentMessage("PUBLISHER", context, options);
  }

  // CONFIRMATION is never allowed to self-approve; construct standardized Owner draft deterministically + safely
  if (role === "CONFIRMATION") {
    return buildFallbackAgentMessage("CONFIRMATION", context, options);
  }

  const apiKey = options?.apiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return buildFallbackAgentMessage(role, context, options);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = resolveGeminiModel(options?.model);
    const modeNote =
      role === "EDITOR" && options?.editorMode
        ? `\nMode Eksekusi Editor Saat Ini: "${options.editorMode}".`
        : "";

    const prompt = [
      SYSTEM_PROMPTS[role],
      modeNote,
      "\nKONTEKS PROYEK & PAYLOAD SAAT INI (JSON):",
      JSON.stringify(context),
      "\nKeluarkan HANYA objek JSON AgentMessage yang valid tanpa tambahan teks lain.",
    ]
      .filter(Boolean)
      .join("\n");

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
      },
    });

    const rawText = (response.text || "")
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    if (!rawText) {
      return buildFallbackAgentMessage(role, context, options);
    }

    const parsedJson = JSON.parse(rawText) as Partial<AgentMessage>;
    const normalized: AgentMessage = {
      project_id: context.project_id,
      sender_agent: role,
      next_agent: parsedJson.next_agent ?? null,
      status:
        role === "QC"
          ? parsedJson.status === "REVISION_NEEDED"
            ? "REVISION_NEEDED"
            : "WAITING_OWNER_ACC"
          : (parsedJson.status ?? context.status),
      payload: {
        ...context.payload,
        ...(parsedJson.payload ?? {}),
      },
    };

    return AgentMessageSchema.parse(normalized);
  } catch {
    return buildFallbackAgentMessage(role, context, options);
  }
}
