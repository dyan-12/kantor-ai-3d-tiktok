import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json({
      authenticated: false,
      role: null,
      username: null,
    });
  }
  return NextResponse.json({
    authenticated: true,
    role: session.role,
    username: session.username,
  });
}
