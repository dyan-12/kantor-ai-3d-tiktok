import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { getResolvedSocialCredentials } from "@/lib/social-settings";

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      webhookUrl?: string;
    };
    const creds = await getResolvedSocialCredentials();
    const targetUrl = (body.webhookUrl?.trim() || creds.webhookUrl).trim();

    if (!targetUrl || !targetUrl.startsWith("http")) {
      return NextResponse.json(
        { ok: false, error: "URL Webhook tidak valid (wajib diawali http/https)." },
        { status: 400 }
      );
    }

    const res = await fetch(targetUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "agen_ai.webhook_test",
        source: "Agen AI Bg Dyan",
        timestamp: new Date().toISOString(),
        sampleCaption: "Tes koneksi Webhook dari Kantor AI 3D Bos Dyan",
      }),
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Webhook mengembalikan status HTTP ${res.status}.`,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: `Webhook terhubung! Server merespons HTTP ${res.status}.`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Gagal menghubungi URL Webhook.",
      },
      { status: 500 }
    );
  }
}
