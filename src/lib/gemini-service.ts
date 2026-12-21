import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, Type } from "@google/genai";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_OPTIONS,
  resolveGeminiModel,
} from "@/lib/gemini-models";
import type { GeminiAnalysisPayload, HighlightSegment } from "@/types/agency";

export { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, resolveGeminiModel };

export function resolveGeminiApiKey(headerKey?: string | null): string | null {
  const fromHeader = headerKey?.trim();
  if (fromHeader) return fromHeader;
  const fromEnv = process.env.GEMINI_API_KEY?.trim();
  return fromEnv || null;
}

function guessMimeType(urlOrPath: string): string {
  const lower = urlOrPath.toLowerCase().split("?")[0];
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".ogg") || lower.endsWith(".ogv")) return "video/ogg";
  return "video/mp4";
}

async function tryLoadVideoInlineBase64(
  rawVideoUrl: string
): Promise<{ data: string; mimeType: string } | null> {
  const MAX_INLINE_BYTES = 14 * 1024 * 1024;
  try {
    if (rawVideoUrl.startsWith("/uploads/")) {
      const safeRel = path.basename(rawVideoUrl);
      const fullPath = path.join(process.cwd(), "public", "uploads", safeRel);
      const stat = await fs.stat(fullPath);
      if (stat.size > 0 && stat.size <= MAX_INLINE_BYTES) {
        const buffer = await fs.readFile(fullPath);
        return {
          data: buffer.toString("base64"),
          mimeType: guessMimeType(fullPath),
        };
      }
      return null;
    }

    if (rawVideoUrl.startsWith("http://") || rawVideoUrl.startsWith("https://")) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(rawVideoUrl, { signal: controller.signal });
        if (!res.ok) return null;
        const lenHeader = res.headers.get("content-length");
        if (lenHeader && Number(lenHeader) > MAX_INLINE_BYTES) return null;
        const arr = await res.arrayBuffer();
        if (arr.byteLength === 0 || arr.byteLength > MAX_INLINE_BYTES) return null;
        return {
          data: Buffer.from(arr).toString("base64"),
          mimeType: res.headers.get("content-type")?.split(";")[0] || guessMimeType(rawVideoUrl),
        };
      } finally {
        clearTimeout(timer);
      }
    }
  } catch {
    return null;
  }
  return null;
}

function buildFallbackAnalysis(params: {
  title: string;
  rawVideoUrl: string;
  targetInstruction: string;
  modelUsed: string;
  note?: string;
}): GeminiAnalysisPayload {
  const baseHighlights: HighlightSegment[] = [
    {
      start: "00:00",
      end: "00:03",
      startSeconds: 0,
      endSeconds: 3,
      label: "Hook Visual Pembuka",
      score: 95,
      reason: "3 detik krusial pertama untuk menahan scroll audiens TikTok.",
    },
    {
      start: "00:03",
      end: "00:12",
      startSeconds: 3,
      endSeconds: 12,
      label: "Inti Value & Demo",
      score: 91,
      reason: `Menjawab target instruksi: ${params.targetInstruction.slice(0, 70)}`,
    },
    {
      start: "00:12",
      end: "00:20",
      startSeconds: 12,
      endSeconds: 20,
      label: "Punchline & Call-To-Action",
      score: 88,
      reason: "Mendorong komentar, save, dan share di akhir klip.",
    },
  ];

  return {
    targetInstruction: params.targetInstruction,
    modelUsed: params.modelUsed,
    summary:
      params.note ??
      `Analisis terstruktur lokal untuk "${params.title}". Klip direkomendasikan dipotong vertikal 9:16 dengan pacing cepat pada 3 detik awal.`,
    hookIdea: `Jangan skip! Ini cara tercepat ${params.title.toLowerCase()} biar langsung masuk FYP.`,
    highlights: baseHighlights,
    analyzedAt: new Date().toISOString(),
    mode: "local-fallback",
  };
}

export async function analyzeVideoWithGemini(params: {
  title: string;
  rawVideoUrl: string;
  targetInstruction: string;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ analysis: GeminiAnalysisPayload; warning?: string }> {
  const modelUsed = resolveGeminiModel(params.model);

  if (!params.apiKey) {
    return {
      analysis: buildFallbackAnalysis({
        ...params,
        modelUsed,
        note: "Mode Simulasi Lokal: GEMINI_API_KEY belum diisi di Pengaturan API. Masukkan API Key untuk analisis Gemini Multimodal live.",
      }),
      warning: "GEMINI_API_KEY kosong — menggunakan hasil analisis terstruktur lokal.",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: params.apiKey });
    const videoInline = await tryLoadVideoInlineBase64(params.rawVideoUrl);

    const promptText = [
      `Anda adalah Video Analyst profesional untuk agensi konten TikTok.`,
      `Judul Proyek: ${params.title}`,
      `Sumber Video: ${params.rawVideoUrl}`,
      `Instruksi Target Owner: ${params.targetInstruction}`,
      videoInline
        ? `Tonton video terlampir secara menyeluruh dan identifikasi 3 segmen timestamp highlight terbaik berdurasi pendek untuk TikTok.`
        : `Video tidak dapat diunduh sebagai inline binary (<14MB). Berdasarkan judul, URL, dan instruksi target Owner, susun estimasi 3 segmen timestamp highlight terbaik untuk klip TikTok berdurasi 15-30 detik.`,
      `Kembalikan JSON valid berbahasa Indonesia.`,
    ].join("\n");

    const parts: Array<
      | { text: string }
      | { inlineData: { data: string; mimeType: string } }
    > = [];

    if (videoInline) {
      parts.push({
        inlineData: {
          data: videoInline.data,
          mimeType: videoInline.mimeType,
        },
      });
    }
    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: modelUsed,
      contents: [{ role: "user", parts }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            hookIdea: { type: Type.STRING },
            highlights: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  start: { type: Type.STRING },
                  end: { type: Type.STRING },
                  startSeconds: { type: Type.NUMBER },
                  endSeconds: { type: Type.NUMBER },
                  label: { type: Type.STRING },
                  score: { type: Type.NUMBER },
                  reason: { type: Type.STRING },
                },
                required: [
                  "start",
                  "end",
                  "startSeconds",
                  "endSeconds",
                  "label",
                  "score",
                  "reason",
                ],
              },
            },
          },
          required: ["summary", "hookIdea", "highlights"],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) {
      throw new Error("Respons kosong dari Gemini API.");
    }

    const parsed = JSON.parse(rawText) as {
      summary: string;
      hookIdea: string;
      highlights: HighlightSegment[];
    };

    const sanitizedHighlights =
      Array.isArray(parsed.highlights) && parsed.highlights.length > 0
        ? parsed.highlights.map((h) => ({
            start: String(h.start || "00:00"),
            end: String(h.end || "00:05"),
            startSeconds: Math.max(0, Number(h.startSeconds) || 0),
            endSeconds: Math.max(1, Number(h.endSeconds) || 5),
            label: String(h.label || "Highlight"),
            score: Math.min(100, Math.max(1, Number(h.score) || 85)),
            reason: String(h.reason || "Momen menarik untuk TikTok."),
          }))
        : buildFallbackAnalysis({ ...params, modelUsed }).highlights;

    return {
      analysis: {
        targetInstruction: params.targetInstruction,
        modelUsed,
        summary: String(parsed.summary || "Analisis Gemini selesai."),
        hookIdea: String(parsed.hookIdea || "Tonton sampai selesai!"),
        highlights: sanitizedHighlights,
        analyzedAt: new Date().toISOString(),
        mode: "gemini-api",
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memanggil Gemini API";
    return {
      analysis: buildFallbackAnalysis({
        ...params,
        modelUsed,
        note: `Fallback lokal aktif karena kendala Gemini API: ${msg}`,
      }),
      warning: `Gemini API fallback: ${msg}`,
    };
  }
}

export async function generateTikTokCopyWithGemini(params: {
  title: string;
  analysis: GeminiAnalysisPayload;
  revisionNotes?: string | null;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ caption: string; hashtags: string; mode: "gemini-api" | "local-fallback" }> {
  const modelUsed = resolveGeminiModel(params.model);
  const fallbackCaption = `${params.analysis.hookIdea}\n\n${params.analysis.summary}\nSimak highlight di ${params.analysis.highlights[0]?.start ?? "00:00"} — tulis pendapatmu di komentar!`;
  const fallbackHashtags = "#TikTokIndonesia #FYP #KontenKreator #ViralVideo #TipsHarian";

  if (!params.apiKey) {
    return {
      caption: fallbackCaption,
      hashtags: fallbackHashtags,
      mode: "local-fallback",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: params.apiKey });
    const prompt = [
      "Anda adalah Script & Copywriter TikTok.",
      `Judul: ${params.title}`,
      `Target Instruksi: ${params.analysis.targetInstruction}`,
      `Ide Hook: ${params.analysis.hookIdea}`,
      `Ringkasan Video: ${params.analysis.summary}`,
      params.revisionNotes ? `Catatan Revisi Owner: ${params.revisionNotes}` : "",
      "Buat caption TikTok yang natural, singkat, memancing interaksi komentar, dan 5 hashtag relevan.",
    ]
      .filter(Boolean)
      .join("\n");

    const response = await ai.models.generateContent({
      model: modelUsed,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            caption: { type: Type.STRING },
            hashtags: { type: Type.STRING },
          },
          required: ["caption", "hashtags"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}") as {
      caption?: string;
      hashtags?: string;
    };

    return {
      caption: parsed.caption?.trim() || fallbackCaption,
      hashtags: parsed.hashtags?.trim() || fallbackHashtags,
      mode: "gemini-api",
    };
  } catch {
    return {
      caption: fallbackCaption,
      hashtags: fallbackHashtags,
      mode: "local-fallback",
    };
  }
}
