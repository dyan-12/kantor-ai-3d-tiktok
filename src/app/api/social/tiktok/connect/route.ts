import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import { getResolvedSocialCredentials } from "@/lib/social-settings";

export async function GET(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  const creds = await getResolvedSocialCredentials();
  if (!creds.tiktokClientKey || !creds.tiktokClientSecret) {
    return NextResponse.json(
      {
        error:
          "TIKTOK_CLIENT_KEY dan TIKTOK_CLIENT_SECRET belum dikonfigurasi di environment server. Anda dapat memasukkan Access Token TikTok langsung di tab Pengaturan Sosmed.",
      },
      { status: 400 }
    );
  }

  const csrfState = crypto.randomBytes(16).toString("hex");
  const redirectUri = `${request.nextUrl.origin}/api/social/tiktok/callback`;

  const authUrl = new URL("https://www.tiktok.com/v2/auth/authorize/");
  authUrl.searchParams.set("client_key", creds.tiktokClientKey);
  authUrl.searchParams.set("scope", "user.info.basic,video.upload,video.publish");
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("state", csrfState);

  const response = NextResponse.redirect(authUrl.toString());
  response.cookies.set("tiktok_oauth_state", csrfState, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}
