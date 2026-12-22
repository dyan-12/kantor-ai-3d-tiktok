import fs from "node:fs/promises";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { isNeonConfigured } from "@/db";
import type { SocialConnectionSummary, TikTokPublishMode } from "@/types/agency";

interface StoredSocialConfig {
  tiktokAccessToken: string;
  tiktokMode: TikTokPublishMode;
  metaAccessToken: string;
  instagramAccountId: string;
  facebookPageId: string;
  webhookUrl: string;
  updatedAt: string;
}

export interface ResolvedSocialCredentials extends StoredSocialConfig {
  tiktokClientKey: string;
  tiktokClientSecret: string;
  webhookSecret: string;
}

function getLocalSocialPath(): string {
  if (process.env.VERCEL) {
    return path.join("/tmp", ".local-social-db.json");
  }
  return path.join(process.cwd(), ".local-social-db.json");
}

function maskId(val: string): string {
  const s = val.trim();
  if (!s) return "";
  if (s.length <= 6) return `${s.slice(0, 2)}***`;
  return `${s.slice(0, 3)}***${s.slice(-3)}`;
}

function previewUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return "";
  try {
    const parsed = new URL(s);
    return `${parsed.origin}/...`;
  } catch {
    return s.slice(0, 28);
  }
}

async function readNeonSocialConfig(): Promise<StoredSocialConfig> {
  const sql = neon(process.env.DATABASE_URL!.trim());
  await sql`
    CREATE TABLE IF NOT EXISTS social_settings (
      id TEXT PRIMARY KEY,
      tiktok_access_token TEXT NOT NULL DEFAULT '',
      tiktok_mode TEXT NOT NULL DEFAULT 'draft',
      meta_access_token TEXT NOT NULL DEFAULT '',
      instagram_account_id TEXT NOT NULL DEFAULT '',
      facebook_page_id TEXT NOT NULL DEFAULT '',
      webhook_url TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const rows = (await sql`
    SELECT tiktok_access_token, tiktok_mode, meta_access_token, instagram_account_id, facebook_page_id, webhook_url, updated_at
    FROM social_settings
    WHERE id = 'default'
    LIMIT 1
  `) as Array<{
    tiktok_access_token: string;
    tiktok_mode: string;
    meta_access_token: string;
    instagram_account_id: string;
    facebook_page_id: string;
    webhook_url: string;
    updated_at: string | Date;
  }>;

  if (rows.length === 0) {
    await sql`
      INSERT INTO social_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING
    `;
    return {
      tiktokAccessToken: "",
      tiktokMode: "draft",
      metaAccessToken: "",
      instagramAccountId: "",
      facebookPageId: "",
      webhookUrl: "",
      updatedAt: new Date().toISOString(),
    };
  }

  const r = rows[0];
  return {
    tiktokAccessToken: r.tiktok_access_token || "",
    tiktokMode: r.tiktok_mode === "direct" ? "direct" : "draft",
    metaAccessToken: r.meta_access_token || "",
    instagramAccountId: r.instagram_account_id || "",
    facebookPageId: r.facebook_page_id || "",
    webhookUrl: r.webhook_url || "",
    updatedAt:
      r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
  };
}

async function readLocalSocialConfig(): Promise<StoredSocialConfig> {
  const filePath = getLocalSocialPath();
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<StoredSocialConfig>;
    return {
      tiktokAccessToken: parsed.tiktokAccessToken ?? "",
      tiktokMode: parsed.tiktokMode === "direct" ? "direct" : "draft",
      metaAccessToken: parsed.metaAccessToken ?? "",
      instagramAccountId: parsed.instagramAccountId ?? "",
      facebookPageId: parsed.facebookPageId ?? "",
      webhookUrl: parsed.webhookUrl ?? "",
      updatedAt: parsed.updatedAt ?? new Date().toISOString(),
    };
  } catch {
    return {
      tiktokAccessToken: "",
      tiktokMode: "draft",
      metaAccessToken: "",
      instagramAccountId: "",
      facebookPageId: "",
      webhookUrl: "",
      updatedAt: new Date().toISOString(),
    };
  }
}

export async function getResolvedSocialCredentials(): Promise<ResolvedSocialCredentials> {
  const stored = isNeonConfigured()
    ? await readNeonSocialConfig()
    : await readLocalSocialConfig();

  const tiktokAccessToken =
    stored.tiktokAccessToken.trim() || process.env.TIKTOK_ACCESS_TOKEN?.trim() || "";
  const metaAccessToken =
    stored.metaAccessToken.trim() || process.env.META_ACCESS_TOKEN?.trim() || "";
  const instagramAccountId =
    stored.instagramAccountId.trim() ||
    process.env.INSTAGRAM_ACCOUNT_ID?.trim() ||
    "";
  const facebookPageId =
    stored.facebookPageId.trim() || process.env.FACEBOOK_PAGE_ID?.trim() || "";
  const webhookUrl =
    stored.webhookUrl.trim() || process.env.SOCIAL_WEBHOOK_URL?.trim() || "";

  return {
    tiktokAccessToken,
    tiktokMode: stored.tiktokMode,
    metaAccessToken,
    instagramAccountId,
    facebookPageId,
    webhookUrl,
    updatedAt: stored.updatedAt,
    tiktokClientKey: process.env.TIKTOK_CLIENT_KEY?.trim() || "",
    tiktokClientSecret: process.env.TIKTOK_CLIENT_SECRET?.trim() || "",
    webhookSecret: process.env.SOCIAL_WEBHOOK_SECRET?.trim() || "",
  };
}

export async function getSocialConnectionSummary(): Promise<SocialConnectionSummary> {
  const creds = await getResolvedSocialCredentials();
  return {
    tiktokConnected: Boolean(creds.tiktokAccessToken),
    tiktokOAuthConfigured: Boolean(
      creds.tiktokClientKey && creds.tiktokClientSecret
    ),
    tiktokMode: creds.tiktokMode,
    instagramConnected: Boolean(
      creds.metaAccessToken && creds.instagramAccountId
    ),
    facebookConnected: Boolean(creds.metaAccessToken && creds.facebookPageId),
    webhookConnected: Boolean(creds.webhookUrl),
    hasMetaToken: Boolean(creds.metaAccessToken),
    instagramAccountIdMasked: maskId(creds.instagramAccountId),
    facebookPageIdMasked: maskId(creds.facebookPageId),
    webhookUrlPreview: previewUrl(creds.webhookUrl),
  };
}

export async function saveSocialSettings(input: {
  tiktokAccessToken?: string;
  clearTiktokToken?: boolean;
  tiktokMode?: TikTokPublishMode;
  metaAccessToken?: string;
  clearMetaToken?: boolean;
  instagramAccountId?: string;
  facebookPageId?: string;
  webhookUrl?: string;
}): Promise<SocialConnectionSummary> {
  const current = isNeonConfigured()
    ? await readNeonSocialConfig()
    : await readLocalSocialConfig();

  const next: StoredSocialConfig = {
    tiktokAccessToken: input.clearTiktokToken
      ? ""
      : input.tiktokAccessToken?.trim()
        ? input.tiktokAccessToken.trim()
        : current.tiktokAccessToken,
    tiktokMode:
      input.tiktokMode === "direct"
        ? "direct"
        : input.tiktokMode === "draft"
          ? "draft"
          : current.tiktokMode,
    metaAccessToken: input.clearMetaToken
      ? ""
      : input.metaAccessToken?.trim()
        ? input.metaAccessToken.trim()
        : current.metaAccessToken,
    instagramAccountId:
      typeof input.instagramAccountId === "string"
        ? input.instagramAccountId.trim()
        : current.instagramAccountId,
    facebookPageId:
      typeof input.facebookPageId === "string"
        ? input.facebookPageId.trim()
        : current.facebookPageId,
    webhookUrl:
      typeof input.webhookUrl === "string"
        ? input.webhookUrl.trim()
        : current.webhookUrl,
    updatedAt: new Date().toISOString(),
  };

  if (isNeonConfigured()) {
    const sql = neon(process.env.DATABASE_URL!.trim());
    await readNeonSocialConfig();
    await sql`
      UPDATE social_settings
      SET
        tiktok_access_token = ${next.tiktokAccessToken},
        tiktok_mode = ${next.tiktokMode},
        meta_access_token = ${next.metaAccessToken},
        instagram_account_id = ${next.instagramAccountId},
        facebook_page_id = ${next.facebookPageId},
        webhook_url = ${next.webhookUrl},
        updated_at = NOW()
      WHERE id = 'default'
    `;
  } else {
    await fs.writeFile(
      getLocalSocialPath(),
      JSON.stringify(next, null, 2),
      "utf8"
    );
  }

  return getSocialConnectionSummary();
}
