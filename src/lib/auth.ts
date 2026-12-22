import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { NextRequest, NextResponse } from "next/server";
import { isNeonConfigured } from "@/db";

export type AuthRole = "owner" | "guest";

export interface AuthSession {
  role: AuthRole;
  username: string;
  exp: number;
}

interface StoredOwnerAccount {
  username: string;
  passwordHash: string;
  updatedAt: string;
}

export const SESSION_COOKIE_NAME = "agen_bgdyan_session";
const DEFAULT_OWNER_USERNAME = "bosdyan";
const DEFAULT_OWNER_PASSWORD = "bosdyan";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

function getAuthSecret(): string {
  return (
    process.env.AUTH_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    "agen-ai-bgdyan-default-hmac-secret-2026"
  );
}

function getLocalAuthPath(): string {
  if (process.env.VERCEL) {
    return path.join("/tmp", ".local-auth-db.json");
  }
  return path.join(process.cwd(), ".local-auth-db.json");
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(candidate, original);
}

async function ensureNeonAuthAccount(): Promise<StoredOwnerAccount> {
  const sql = neon(process.env.DATABASE_URL!.trim());
  await sql`
    CREATE TABLE IF NOT EXISTS auth_accounts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  const rows = (await sql`
    SELECT username, password_hash, updated_at
    FROM auth_accounts
    WHERE id = 'owner'
    LIMIT 1
  `) as Array<{ username: string; password_hash: string; updated_at: string | Date }>;

  if (rows.length === 0) {
    const defaultHash = hashPassword(DEFAULT_OWNER_PASSWORD);
    await sql`
      INSERT INTO auth_accounts (id, username, password_hash)
      VALUES ('owner', ${DEFAULT_OWNER_USERNAME}, ${defaultHash})
      ON CONFLICT (id) DO NOTHING
    `;
    return {
      username: DEFAULT_OWNER_USERNAME,
      passwordHash: defaultHash,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    username: rows[0].username,
    passwordHash: rows[0].password_hash,
    updatedAt:
      rows[0].updated_at instanceof Date
        ? rows[0].updated_at.toISOString()
        : String(rows[0].updated_at),
  };
}

async function readLocalOwnerAccount(): Promise<StoredOwnerAccount> {
  const filePath = getLocalAuthPath();
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredOwnerAccount>;
    if (parsed.username && parsed.passwordHash) {
      return {
        username: parsed.username,
        passwordHash: parsed.passwordHash,
        updatedAt: parsed.updatedAt ?? new Date().toISOString(),
      };
    }
  } catch {
    // fallback to default seed
  }
  const initial: StoredOwnerAccount = {
    username: DEFAULT_OWNER_USERNAME,
    passwordHash: hashPassword(DEFAULT_OWNER_PASSWORD),
    updatedAt: new Date().toISOString(),
  };
  await fs.writeFile(filePath, JSON.stringify(initial, null, 2), "utf8");
  return initial;
}

export async function getOwnerAccount(): Promise<StoredOwnerAccount> {
  if (isNeonConfigured()) {
    return ensureNeonAuthAccount();
  }
  return readLocalOwnerAccount();
}

export async function verifyOwnerLogin(
  username: string,
  password: string
): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const account = await getOwnerAccount();
  const trimmedUser = username.trim();
  if (!trimmedUser || !password) {
    return { ok: false, error: "Username dan password wajib diisi." };
  }
  if (
    trimmedUser.toLowerCase() !== account.username.toLowerCase() ||
    !verifyPassword(password, account.passwordHash)
  ) {
    return { ok: false, error: "Username atau password salah." };
  }
  return { ok: true, username: account.username };
}

export async function updateOwnerCredentials(params: {
  currentPassword: string;
  newUsername: string;
  newPassword?: string;
}): Promise<{ ok: true; username: string } | { ok: false; error: string }> {
  const account = await getOwnerAccount();
  if (!verifyPassword(params.currentPassword, account.passwordHash)) {
    return { ok: false, error: "Password saat ini salah." };
  }

  const nextUsername = params.newUsername.trim();
  if (nextUsername.length < 3) {
    return { ok: false, error: "Username baru minimal 3 karakter." };
  }
  if (/\s/.test(nextUsername)) {
    return { ok: false, error: "Username tidak boleh mengandung spasi." };
  }

  const nextPassRaw = params.newPassword?.trim() || "";
  if (nextPassRaw && nextPassRaw.length < 4) {
    return { ok: false, error: "Password baru minimal 4 karakter." };
  }

  const nextHash = nextPassRaw ? hashPassword(nextPassRaw) : account.passwordHash;
  const nowIso = new Date().toISOString();

  if (isNeonConfigured()) {
    const sql = neon(process.env.DATABASE_URL!.trim());
    await ensureNeonAuthAccount();
    await sql`
      UPDATE auth_accounts
      SET username = ${nextUsername}, password_hash = ${nextHash}, updated_at = NOW()
      WHERE id = 'owner'
    `;
  } else {
    const filePath = getLocalAuthPath();
    await fs.writeFile(
      filePath,
      JSON.stringify(
        {
          username: nextUsername,
          passwordHash: nextHash,
          updatedAt: nowIso,
        },
        null,
        2
      ),
      "utf8"
    );
  }

  return { ok: true, username: nextUsername };
}

export function signSessionToken(role: AuthRole, username: string): string {
  const payload: AuthSession = {
    role,
    username,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AuthSession | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(sig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AuthSession;
    if (
      (parsed.role !== "owner" && parsed.role !== "guest") ||
      typeof parsed.username !== "string" ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionFromRequest(request: NextRequest): AuthSession | null {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function attachSessionCookie(
  response: NextResponse,
  role: AuthRole,
  username: string
): void {
  const token = signSessionToken(role, username);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function requireOwnerSession(
  request: NextRequest
):
  | { ok: true; session: AuthSession }
  | { ok: false; response: NextResponse } {
  const session = getSessionFromRequest(request);
  if (!session) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sesi belum aktif. Silakan login sebagai Owner terlebih dahulu." },
        { status: 401 }
      ),
    };
  }
  if (session.role !== "owner") {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Mode Tamu hanya dapat melihat kantor 3D dan progres. Login sebagai Owner untuk mengedit atau memberi perintah.",
        },
        { status: 403 }
      ),
    };
  }
  return { ok: true, session };
}
