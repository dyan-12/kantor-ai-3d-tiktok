import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";

export async function GET() {
  return NextResponse.json({
    clientBlobEnabled: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
  });
}

export async function POST(request: NextRequest) {
  if (!process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    return NextResponse.json(
      { error: "BLOB_READ_WRITE_TOKEN belum diatur di server." },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json()) as HandleUploadBody;

    if (body.type === "blob.generate-client-token") {
      const auth = requireOwnerSession(request);
      if (!auth.ok) return auth.response;
    }

    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => {
        return {
          allowedContentTypes: [
            "video/mp4",
            "video/webm",
            "video/quicktime",
            "video/x-m4v",
            "video/ogg",
            "video/3gpp",
            "video/x-matroska",
            "application/octet-stream",
          ],
          maximumSizeInBytes: 150 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {
        // URL hasil upload dikembalikan langsung ke klien dan disimpan ke Neon via /api/projects
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyiapkan client upload video.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
