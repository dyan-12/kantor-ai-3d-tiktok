import { NextRequest, NextResponse } from "next/server";
import { attachSessionCookie, verifyOwnerLogin } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: "owner" | "guest";
      username?: string;
      password?: string;
    };

    if (body.mode === "guest") {
      const response = NextResponse.json({
        authenticated: true,
        role: "guest",
        username: "Tamu",
      });
      attachSessionCookie(response, "guest", "Tamu");
      return response;
    }

    const result = await verifyOwnerLogin(
      body.username ?? "",
      body.password ?? ""
    );
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 401 });
    }

    const response = NextResponse.json({
      authenticated: true,
      role: "owner",
      username: result.username,
    });
    attachSessionCookie(response, "owner", result.username);
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal memproses login.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
