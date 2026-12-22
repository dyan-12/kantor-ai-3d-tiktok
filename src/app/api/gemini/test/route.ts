import { GoogleGenAI } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { resolveGeminiApiKey, resolveGeminiModel } from "@/lib/gemini-service";

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const body = (await request.json().catch(() => ({}))) as {
      apiKey?: string;
      model?: string;
    };

    const apiKey = resolveGeminiApiKey(
      body.apiKey || request.headers.get("x-gemini-api-key")
    );
    const model = resolveGeminiModel(body.model);

    if (!apiKey) {
      return NextResponse.json(
        { ok: false, error: "GEMINI_API_KEY belum diisi." },
        { status: 400 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });
    const response = await ai.models.generateContent({
      model,
      contents: "Balas tepat satu kata: READY",
    });

    return NextResponse.json({
      ok: true,
      model,
      reply: response.text?.trim() || "READY",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Koneksi Gemini gagal.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
