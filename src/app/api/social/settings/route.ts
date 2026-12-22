import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  getSocialConnectionSummary,
  saveSocialSettings,
} from "@/lib/social-settings";
import type { TikTokPublishMode } from "@/types/agency";

export async function GET() {
  try {
    const summary = await getSocialConnectionSummary();
    return NextResponse.json({ summary });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat pengaturan koneksi sosmed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      tiktokAccessToken?: string;
      clearTiktokToken?: boolean;
      tiktokMode?: TikTokPublishMode;
      metaAccessToken?: string;
      clearMetaToken?: boolean;
      instagramAccountId?: string;
      facebookPageId?: string;
      webhookUrl?: string;
    };

    const summary = await saveSocialSettings(body);
    return NextResponse.json({ summary });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyimpan koneksi sosmed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
