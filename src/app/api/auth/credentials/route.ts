import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  requireOwnerSession,
  updateOwnerCredentials,
} from "@/lib/auth";

export async function PATCH(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
    };

    const result = await updateOwnerCredentials({
      currentPassword: body.currentPassword ?? "",
      newUsername: body.newUsername ?? "",
      newPassword: body.newPassword,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    const response = NextResponse.json({
      ok: true,
      role: "owner",
      username: result.username,
    });
    attachSessionCookie(response, "owner", result.username);
    return response;
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memperbarui akun Owner.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
