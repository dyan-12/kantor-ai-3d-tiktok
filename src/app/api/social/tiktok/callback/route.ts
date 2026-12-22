import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  getResolvedSocialCredentials,
  saveSocialSettings,
} from "@/lib/social-settings";

export async function GET(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) {
    return NextResponse.redirect(new URL("/?social_error=unauthorized", request.url));
  }

  const sp = request.nextUrl.searchParams;
  const code = sp.get("code");
  const state = sp.get("state");
  const savedState = request.cookies.get("tiktok_oauth_state")?.value;

  if (!code || !state || !savedState || state !== savedState) {
    return NextResponse.redirect(new URL("/?social_error=tiktok_state", request.url));
  }

  const creds = await getResolvedSocialCredentials();
  if (!creds.tiktokClientKey || !creds.tiktokClientSecret) {
    return NextResponse.redirect(new URL("/?social_error=tiktok_env", request.url));
  }

  try {
    const redirectUri = `${request.nextUrl.origin}/api/social/tiktok/callback`;
    const body = new URLSearchParams({
      client_key: creds.tiktokClientKey,
      client_secret: creds.tiktokClientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri,
    });

    const tokenRes = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
    });
    const tokenData = (await tokenRes.json().catch(() => ({}))) as {
      access_token?: string;
    };

    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.redirect(new URL("/?social_error=tiktok_token", request.url));
    }

    await saveSocialSettings({ tiktokAccessToken: tokenData.access_token });
    const res = NextResponse.redirect(new URL("/?tiktok_connected=1", request.url));
    res.cookies.delete("tiktok_oauth_state");
    return res;
  } catch {
    return NextResponse.redirect(new URL("/?social_error=tiktok_network", request.url));
  }
}
