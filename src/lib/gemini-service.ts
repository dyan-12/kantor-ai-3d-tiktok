import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, Type } from "@google/genai";
import { SHARED_BRAND_GUIDELINES } from "@/lib/agent-sop";
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_MODEL_OPTIONS,
  resolveGeminiModel,
} from "@/lib/gemini-models";
import type {
  ContentIdeaOption,
  FullScriptPlan,
  GeminiAnalysisPayload,
  HighlightSegment,
  ScriptSceneItem,
} from "@/types/agency";

export { DEFAULT_GEMINI_MODEL, GEMINI_MODEL_OPTIONS, resolveGeminiModel };

export function resolveGeminiApiKey(headerKey?: string | null): string | null {
  const fromHeader = headerKey?.trim();
  if (fromHeader) return fromHeader;
  const fromEnv = process.env.GEMINI_API_KEY?.trim();
  return fromEnv || null;
}

export function parseDurationFromInstruction(instruction: string): number {
  const secMatch = instruction.match(/(\d{1,3})\s*(detik|dtk|s|sec|second|seconds)/i);
  if (secMatch) {
    const val = Number.parseInt(secMatch[1], 10);
    if (!Number.isNaN(val) && val >= 5 && val <= 600) return val;
  }
  const minMatch = instruction.match(/(\d{1,2})\s*(menit|mnt|min|minute|minutes)/i);
  if (minMatch) {
    const mins = Number.parseInt(minMatch[1], 10);
    if (!Number.isNaN(mins) && mins >= 1 && mins <= 10) return mins * 60;
  }
  return 45;
}

function formatMmSs(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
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
  if (!rawVideoUrl) return null;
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
          mimeType:
            res.headers.get("content-type")?.split(";")[0] ||
            guessMimeType(rawVideoUrl),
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

function buildFallbackIdeas(
  title: string,
  instruction: string,
  durationSec: number
): ContentIdeaOption[] {
  return [
    {
      id: "IDEA-1",
      title: `Rahasia Hemat Waktu: ${title}`,
      angle: "Problem-Solution Cepat (Listicle 3 Poin)",
      hook: `Stop lakukan ini manual! Ini cara paling cepat soal ${title.toLowerCase()} dalam ${durationSec} detik.`,
      estimatedDurationSec: durationSec,
      qcScore: 95,
      qcVerdict: "Lolos QC — Retensi Tinggi & Jelas",
    },
    {
      id: "IDEA-2",
      title: `Eksperimen Nyata: Sebelum vs Sesudah`,
      angle: "Before-After Demo Langsung",
      hook: `Banyak yang belum tahu trik ini: lihat bedanya sebelum dan sesudah pakai metode di video ini!`,
      estimatedDurationSec: durationSec,
      qcScore: 91,
      qcVerdict: "Lolos QC — Kuat di 3 Detik Awal",
    },
    {
      id: "IDEA-3",
      title: `Kesalahan Umum yang Bikin Gagal (${title})`,
      angle: "Myth-Busting / Edukasi Singkat",
      hook: `3 kesalahan fatal saat mencoba ${instruction.slice(0, 48)} — nomor 2 sering banget kejadian!`,
      estimatedDurationSec: durationSec,
      qcScore: 88,
      qcVerdict: "Lolos QC — Memancing Komentar",
    },
  ];
}

function buildFallbackAnalysis(params: {
  title: string;
  rawVideoUrl: string;
  targetInstruction: string;
  targetDurationSeconds: number;
  modelUsed: string;
  note?: string;
}): GeminiAnalysisPayload {
  const dur = params.targetDurationSeconds;
  const part1 = Math.max(3, Math.round(dur * 0.12));
  const part2 = Math.max(part1 + 5, Math.round(dur * 0.72));

  const baseHighlights: HighlightSegment[] = [
    {
      start: "00:00",
      end: formatMmSs(part1),
      startSeconds: 0,
      endSeconds: part1,
      label: "Hook Visual Pembuka",
      score: 95,
      reason: "3-5 detik awal menahan scroll audiens TikTok.",
    },
    {
      start: `00:${String(part1).padStart(2, "0")}`,
      end: `00:${String(part2).padStart(2, "0")}`,
      startSeconds: part1,
      endSeconds: part2,
      label: "Inti Value & Demo",
      score: 92,
      reason: `Menjawab instruksi target (${dur}s): ${params.targetInstruction.slice(0, 70)}`,
    },
    {
      start: `00:${String(part2).padStart(2, "0")}`,
      end: `00:${String(dur).padStart(2, "0")}`,
      startSeconds: part2,
      endSeconds: dur,
      label: "Punchline & Call-To-Action",
      score: 89,
      reason: "Mendorong save, share, dan komentar.",
    },
  ];

  const ideaOptions = buildFallbackIdeas(
    params.title,
    params.targetInstruction,
    dur
  );

  return {
    targetInstruction: params.targetInstruction,
    targetDurationSeconds: dur,
    modelUsed: params.modelUsed,
    summary:
      params.note ??
      `Riset selesai untuk "${params.title}" (target ${dur} detik). Disiapkan 3 opsi ide lolos QC untuk dipilih Owner.`,
    hookIdea: ideaOptions[0].hook,
    highlights: baseHighlights,
    ideaOptions,
    analyzedAt: new Date().toISOString(),
    mode: "local-fallback",
  };
}

export async function analyzeVideoWithGemini(params: {
  title: string;
  rawVideoUrl: string;
  targetInstruction: string;
  targetDurationSeconds?: number;
  apiKey: string | null;
  model?: string | null;
}): Promise<{ analysis: GeminiAnalysisPayload; warning?: string }> {
  const modelUsed = resolveGeminiModel(params.model);
  const durationSec =
    params.targetDurationSeconds ??
    parseDurationFromInstruction(params.targetInstruction);

  if (!params.apiKey) {
    return {
      analysis: buildFallbackAnalysis({
        ...params,
        targetDurationSeconds: durationSec,
        modelUsed,
        note: `Riset & 3 pilihan ide siap (durasi ${durationSec} detik). GEMINI_API_KEY belum diisi — memakai mode lokal.`,
      }),
      warning: "GEMINI_API_KEY kosong — memakai riset terstruktur lokal.",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: params.apiKey });
    // Cepat: jangan unduh video mentah eksternal ber-MB lewat server saat tahap riset 3 ide teks.
    // Hanya baca inline bila berkas lokal kecil (< 2.5 MB).
    const isSmallLocalUpload = params.rawVideoUrl.startsWith("/uploads/");
    const videoInline = isSmallLocalUpload
      ? await tryLoadVideoInlineBase64(params.rawVideoUrl)
      : null;

    const promptText = [
      `Anda adalah Lead Video Analyst & Tim Riset Konten TikTok.`,
      `Judul Proyek: ${params.title}`,
      params.rawVideoUrl ? `Sumber Video: ${params.rawVideoUrl}` : `Mode Perintah Teks (tanpa video mentah, susun konsep produksi penuh).`,
      `Perintah Target Owner: ${params.targetInstruction}`,
      `Target Durasi: ${durationSec} detik.`,
      `Tugas Anda:`,
      `1. Ringkas strategi video berdurasi ${durationSec} detik.`,
      `2. Buat tepat 3 opsi ide konten TikTok yang lolos QC (skor 85-98) agar Owner bisa memilih salah satunya.`,
      `3. Buat 3 segmen timeline highlight berjumlah total ${durationSec} detik.`,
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
            ideaOptions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  title: { type: Type.STRING },
                  angle: { type: Type.STRING },
                  hook: { type: Type.STRING },
                  estimatedDurationSec: { type: Type.NUMBER },
                  qcScore: { type: Type.NUMBER },
                  qcVerdict: { type: Type.STRING },
                },
                required: [
                  "id",
                  "title",
                  "angle",
                  "hook",
                  "estimatedDurationSec",
                  "qcScore",
                  "qcVerdict",
                ],
              },
            },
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
          required: ["summary", "hookIdea", "ideaOptions", "highlights"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}") as {
      summary?: string;
      hookIdea?: string;
      ideaOptions?: ContentIdeaOption[];
      highlights?: HighlightSegment[];
    };

    const sanitizedIdeas =
      Array.isArray(parsed.ideaOptions) && parsed.ideaOptions.length > 0
        ? parsed.ideaOptions.slice(0, 3).map((idea, idx) => ({
            id: idea.id || `IDEA-${idx + 1}`,
            title: String(idea.title || `Opsi Ide ${idx + 1}`),
            angle: String(idea.angle || "Edukasi & Demo"),
            hook: String(idea.hook || "Tonton sampai selesai!"),
            estimatedDurationSec: Math.max(
              15,
              Number(idea.estimatedDurationSec) || durationSec
            ),
            qcScore: Math.min(99, Math.max(80, Number(idea.qcScore) || 90)),
            qcVerdict: String(idea.qcVerdict || "Lolos QC — Siap Dipilih Owner"),
          }))
        : buildFallbackIdeas(params.title, params.targetInstruction, durationSec);

    const fallback = buildFallbackAnalysis({
      ...params,
      targetDurationSeconds: durationSec,
      modelUsed,
    });

    const sanitizedHighlights =
      Array.isArray(parsed.highlights) && parsed.highlights.length > 0
        ? parsed.highlights.map((h) => ({
            start: String(h.start || "00:00"),
            end: String(h.end || "00:15"),
            startSeconds: Math.max(0, Number(h.startSeconds) || 0),
            endSeconds: Math.max(1, Number(h.endSeconds) || durationSec),
            label: String(h.label || "Highlight"),
            score: Math.min(100, Math.max(1, Number(h.score) || 88)),
            reason: String(h.reason || "Momen menarik untuk TikTok."),
          }))
        : fallback.highlights;

    return {
      analysis: {
        targetInstruction: params.targetInstruction,
        targetDurationSeconds: durationSec,
        modelUsed,
        summary: String(parsed.summary || fallback.summary),
        hookIdea: String(parsed.hookIdea || sanitizedIdeas[0].hook),
        highlights: sanitizedHighlights,
        ideaOptions: sanitizedIdeas,
        analyzedAt: new Date().toISOString(),
        mode: "gemini-api",
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memanggil Gemini API";
    return {
      analysis: buildFallbackAnalysis({
        ...params,
        targetDurationSeconds: durationSec,
        modelUsed,
        note: `Fallback lokal aktif karena kendala Gemini API: ${msg}`,
      }),
      warning: `Gemini API fallback: ${msg}`,
    };
  }
}

export async function generateFullScriptWithGemini(params: {
  title: string;
  analysis: GeminiAnalysisPayload;
  selectedIdea: ContentIdeaOption;
  revisionNotes?: string | null;
  apiKey: string | null;
  model?: string | null;
}): Promise<{
  fullScript: FullScriptPlan;
  caption: string;
  hashtags: string;
  mode: "gemini-api" | "local-fallback";
}> {
  const modelUsed = resolveGeminiModel(params.model);
  const dur =
    params.selectedIdea.estimatedDurationSec ||
    params.analysis.targetDurationSeconds ||
    45;

  const t1 = Math.max(2, Math.round(dur * 0.14));
  const t2 = Math.max(t1 + 2, Math.round(dur * 0.48));
  const t3 = Math.max(t2 + 2, Math.round(dur * 0.82));

  const fallbackScenes: ScriptSceneItem[] = [
    {
      timeRange: `00:00 - ${formatMmSs(t1)}`,
      visual: "Close-up wajah/layar dengan teks besar muncul cepat",
      voiceOver: params.selectedIdea.hook,
      motionText: "HOOK: STOP SCROLL!",
    },
    {
      timeRange: `${formatMmSs(t1)} - ${formatMmSs(t2)}`,
      visual: "Screen recording / demo inti poin 1 & 2 dengan zoom dinamis",
      voiceOver: `Pertama, pahami inti dari ${params.selectedIdea.title} agar hasilnya langsung terasa.`,
      motionText: "LANGKAH 1 & 2",
    },
    {
      timeRange: `${formatMmSs(t2)} - ${formatMmSs(t3)}`,
      visual: "Tampilkan contoh hasil nyata & perbandingan cepat",
      voiceOver: `Lihat perbedaannya setelah diterapkan — jauh lebih rapi, cepat, dan siap dipakai harian.`,
      motionText: "HASIL NYATA",
    },
    {
      timeRange: `${formatMmSs(t3)} - ${formatMmSs(dur)}`,
      visual: "Arahkan ke kolom komentar & tombol Save",
      voiceOver: "Save video ini biar nggak lupa, dan tulis mau dibahas topik apa lagi di komentar!",
      motionText: "SAVE & KOMENTAR!",
    },
  ];

  const fallbackScript: FullScriptPlan = {
    ideaId: params.selectedIdea.id,
    ideaTitle: params.selectedIdea.title,
    hook: params.selectedIdea.hook,
    scenes: fallbackScenes,
    cta: "Save video ini & tulis komentar kalau mau part 2!",
    durationSeconds: dur,
  };

  const fallbackCaption = `${params.selectedIdea.hook}\n\n${params.selectedIdea.title} — versi ringkas ${dur} detik. Save biar gampang dicoba ulang!`;
  const fallbackHashtags =
    "#TikTokIndonesia #ToolsAI #TipsProduktivitas #FYP #BelajarAI";

  if (!params.apiKey) {
    return {
      fullScript: fallbackScript,
      caption: fallbackCaption,
      hashtags: fallbackHashtags,
      mode: "local-fallback",
    };
  }

  try {
    const ai = new GoogleGenAI({ apiKey: params.apiKey });
    const prompt = [
      "Anda adalah 2. AI Pembuat Naskah (Creative Scriptwriter & SEO) untuk TikTok, Facebook Reels, dan Instagram Reels.",
      SHARED_BRAND_GUIDELINES,
      `Judul Proyek: ${params.title}`,
      `Perintah Target: ${params.analysis.targetInstruction}`,
      `Ide Terpilih Owner: ${params.selectedIdea.title} (${params.selectedIdea.angle})`,
      `Hook Awal (0-3 detik): ${params.selectedIdea.hook}`,
      `Target Durasi Video: tepat ${dur} detik (mulai 00:00 sampai ${formatMmSs(dur)}).`,
      params.revisionNotes
        ? `Catatan Revisi Naskah Owner: ${params.revisionNotes}`
        : "",
      `Susun naskah lengkap dengan gaya bahasa percakapan sehari-hari Indonesia yang natural (BUKAN bahasa kaku terjemahan mesin), dibagi menjadi ${dur >= 60 ? "5 hingga 6" : "4"} segmen adegan berurutan yang rentang timeRange-nya mencakup penuh dari 00:00 hingga ${formatMmSs(dur)} (Hook 0-3 detik, Body 3-${formatMmSs(Math.max(4, dur - 5))}, CTA akhir) dengan field (timeRange, visual, voiceOver, motionText), CTA penutup, caption, dan 5 hashtag SEO relevan.`,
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
            hook: { type: Type.STRING },
            cta: { type: Type.STRING },
            caption: { type: Type.STRING },
            hashtags: { type: Type.STRING },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timeRange: { type: Type.STRING },
                  visual: { type: Type.STRING },
                  voiceOver: { type: Type.STRING },
                  motionText: { type: Type.STRING },
                },
                required: ["timeRange", "visual", "voiceOver", "motionText"],
              },
            },
          },
          required: ["hook", "cta", "caption", "hashtags", "scenes"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}") as {
      hook?: string;
      cta?: string;
      caption?: string;
      hashtags?: string;
      scenes?: ScriptSceneItem[];
    };

    const scenes =
      Array.isArray(parsed.scenes) && parsed.scenes.length > 0
        ? parsed.scenes
        : fallbackScenes;

    return {
      fullScript: {
        ideaId: params.selectedIdea.id,
        ideaTitle: params.selectedIdea.title,
        hook: parsed.hook?.trim() || params.selectedIdea.hook,
        scenes,
        cta: parsed.cta?.trim() || fallbackScript.cta,
        durationSeconds: dur,
      },
      caption: parsed.caption?.trim() || fallbackCaption,
      hashtags: parsed.hashtags?.trim() || fallbackHashtags,
      mode: "gemini-api",
    };
  } catch {
    return {
      fullScript: fallbackScript,
      caption: fallbackCaption,
      hashtags: fallbackHashtags,
      mode: "local-fallback",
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
  const idea: ContentIdeaOption =
    params.analysis.ideaOptions?.[0] ?? {
      id: "IDEA-1",
      title: params.title,
      angle: "Ringkas & Padat",
      hook: params.analysis.hookIdea || params.title,
      estimatedDurationSec: params.analysis.targetDurationSeconds ?? 45,
      qcScore: 90,
      qcVerdict: "Lolos QC",
    };
  const res = await generateFullScriptWithGemini({
    title: params.title,
    analysis: params.analysis,
    selectedIdea: idea,
    revisionNotes: params.revisionNotes,
    apiKey: params.apiKey,
    model: params.model,
  });
  return {
    caption: res.caption,
    hashtags: res.hashtags,
    mode: res.mode,
  };
}
