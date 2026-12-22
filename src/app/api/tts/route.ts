import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";

function splitTtsChunks(text: string, maxLen = 170): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const words = clean.split(" ");
  const chunks: string[] = [];
  let current = "";
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (candidate.length > maxLen && current) {
      chunks.push(current);
      current = w;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      text?: string;
      lang?: string;
    };
    const text = (body.text ?? "").trim();
    const lang = (body.lang ?? "id").trim() || "id";

    if (!text) {
      return NextResponse.json({ error: "Teks TTS kosong." }, { status: 400 });
    }

    const chunks = splitTtsChunks(text, 170).slice(0, 6);
    const buffers: Buffer[] = [];

    for (const chunk of chunks) {
      const url = new URL("https://translate.google.com/translate_tts");
      url.searchParams.set("ie", "UTF-8");
      url.searchParams.set("client", "tw-ob");
      url.searchParams.set("tl", lang);
      url.searchParams.set("q", chunk);

      const res = await fetch(url.toString(), {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
      });
      if (!res.ok) {
        return new NextResponse(null, { status: 204 });
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength > 0) {
        buffers.push(Buffer.from(arr));
      }
    }

    if (buffers.length === 0) {
      return new NextResponse(null, { status: 204 });
    }

    const combined = Buffer.concat(buffers);
    return new NextResponse(combined, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new NextResponse(null, { status: 204 });
  }
}
