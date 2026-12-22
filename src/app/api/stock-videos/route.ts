import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";

export interface StockVideoClip {
  id: number;
  width: number;
  height: number;
  duration: number;
  previewImage: string;
  videoUrl: string;
  proxiedUrl: string;
  photographer: string;
  pexelsUrl: string;
}

const ALLOWED_VIDEO_HOSTS = [
  "videos.pexels.com",
  "images.pexels.com",
  "player.vimeo.com",
  "vod-progressive.akamaized.net",
];

function isAllowedProxyHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    return ALLOWED_VIDEO_HOSTS.some(
      (h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`)
    );
  } catch {
    return false;
  }
}

function buildSearchKeywords(rawTopic: string): string {
  const lower = rawTopic.toLowerCase();
  if (lower.includes("ai") || lower.includes("coding") || lower.includes("teknologi")) {
    return "artificial intelligence technology workspace";
  }
  if (lower.includes("bisnis") || lower.includes("uang") || lower.includes("jualan") || lower.includes("marketing")) {
    return "modern business digital marketing";
  }
  if (lower.includes("guru") || lower.includes("belajar") || lower.includes("edukasi") || lower.includes("pancasila") || lower.includes("sekolah")) {
    return "teacher classroom education study";
  }
  if (lower.includes("masak") || lower.includes("makanan") || lower.includes("kopi") || lower.includes("kuliner")) {
    return "cooking coffee food aesthetic";
  }
  return rawTopic
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(" ") || "creative digital content studio";
}

/**
 * GET /api/stock-videos
 *
 * 1) `?proxyUrl=https://videos.pexels.com/...`: streaming proxy CORS-safe untuk
 *    menggambar video stok HD Pexels ke HTML5 Canvas / Mediabunny MP4 exporter.
 * 2) `?q=<topik>&perPage=4`: mengambil klip video vertikal HD gratis dari Pexels Video API
 *    (menggunakan header `x-pexels-api-key` atau env `PEXELS_API_KEY`).
 */
export async function GET(request: NextRequest) {
  const proxyUrl = request.nextUrl.searchParams.get("proxyUrl")?.trim();
  if (proxyUrl) {
    if (!isAllowedProxyHost(proxyUrl)) {
      return NextResponse.json(
        { error: "Host video proxy tidak diizinkan." },
        { status: 400 }
      );
    }

    try {
      const upstream = await fetch(proxyUrl, { cache: "force-cache" });
      if (!upstream.ok || !upstream.body) {
        return NextResponse.json(
          { error: `Gagal memuat video stok (${upstream.status}).` },
          { status: 502 }
        );
      }

      const headers = new Headers();
      headers.set(
        "Content-Type",
        upstream.headers.get("content-type") || "video/mp4"
      );
      headers.set("Cache-Control", "public, max-age=86400");
      const contentLen = upstream.headers.get("content-length");
      if (contentLen) headers.set("Content-Length", contentLen);

      return new NextResponse(upstream.body, {
        status: 200,
        headers,
      });
    } catch {
      return NextResponse.json(
        { error: "Kesalahan jaringan saat mengunduh stok video Pexels." },
        { status: 502 }
      );
    }
  }

  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  const apiKey =
    request.headers.get("x-pexels-api-key")?.trim() ||
    process.env.PEXELS_API_KEY?.trim() ||
    "";

  if (!apiKey) {
    return NextResponse.json({
      ok: true,
      mode: "unconfigured",
      attribution: "Videos provided by Pexels",
      videos: [],
    });
  }

  const rawQuery = request.nextUrl.searchParams.get("q")?.trim() || "technology";
  const query = buildSearchKeywords(rawQuery);
  const perPage = Math.min(
    6,
    Math.max(1, Number(request.nextUrl.searchParams.get("perPage") ?? "4"))
  );

  try {
    const endpoint = new URL("https://api.pexels.com/videos/search");
    endpoint.searchParams.set("query", query);
    endpoint.searchParams.set("orientation", "portrait");
    endpoint.searchParams.set("size", "medium");
    endpoint.searchParams.set("per_page", String(perPage));

    const res = await fetch(endpoint.toString(), {
      headers: { Authorization: apiKey },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          ok: false,
          mode: "error",
          error: `Pexels API menolak permintaan (${res.status}). Periksa PEXELS_API_KEY Anda.`,
          videos: [],
        },
        { status: res.status === 401 ? 401 : 502 }
      );
    }

    const data = (await res.json()) as {
      videos?: Array<{
        id: number;
        width: number;
        height: number;
        duration: number;
        url: string;
        image: string;
        user?: { name?: string };
        video_files?: Array<{
          id: number;
          quality?: string;
          file_type?: string;
          width?: number;
          height?: number;
          link?: string;
        }>;
      }>;
    };

    const clips: StockVideoClip[] = [];
    for (const item of data.videos ?? []) {
      const mp4Files = (item.video_files ?? []).filter(
        (vf) => vf.file_type === "video/mp4" && vf.link
      );
      const preferred =
        mp4Files.find(
          (vf) => (vf.height ?? 0) >= 720 && (vf.height ?? 0) <= 1920
        ) ||
        mp4Files[0];
      if (!preferred?.link) continue;

      clips.push({
        id: item.id,
        width: preferred.width || item.width,
        height: preferred.height || item.height,
        duration: item.duration,
        previewImage: item.image,
        videoUrl: preferred.link,
        proxiedUrl: `/api/stock-videos?proxyUrl=${encodeURIComponent(preferred.link)}`,
        photographer: item.user?.name || "Pexels Creator",
        pexelsUrl: item.url,
      });
    }

    return NextResponse.json({
      ok: true,
      mode: "pexels",
      queryUsed: query,
      attribution: "Videos provided by Pexels",
      videos: clips,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mencari video stok gratis.";
    return NextResponse.json(
      { ok: false, mode: "error", error: message, videos: [] },
      { status: 500 }
    );
  }
}
