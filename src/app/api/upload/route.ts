import fs from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";

const ALLOWED_EXTENSIONS = new Set([
  ".mp4",
  ".webm",
  ".mov",
  ".m4v",
  ".ogg",
  ".3gp",
  ".mkv",
]);
const MAX_UPLOAD_BYTES = 150 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Berkas video tidak ditemukan pada permintaan upload." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Ukuran video harus antara 1 byte hingga 150 MB." },
        { status: 400 }
      );
    }

    const rawExt = path.extname(file.name).toLowerCase();
    const ext = rawExt || (file.type?.includes("webm") ? ".webm" : ".mp4");
    if (!ALLOWED_EXTENSIONS.has(ext) && !file.type?.startsWith("video/")) {
      return NextResponse.json(
        {
          error:
            "Format video tidak didukung. Gunakan MP4, WebM, MOV, M4V, 3GP, MKV, atau OGG.",
        },
        { status: 400 }
      );
    }

    const baseName = path
      .basename(file.name, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 48);
    const uniqueName = `${Date.now()}-${baseName || "clip"}${ext}`;

    if (process.env.BLOB_READ_WRITE_TOKEN) {
      const blob = await put(`raw-videos/${uniqueName}`, file, {
        access: "public",
      });
      return NextResponse.json({
        url: blob.url,
        storage: "vercel-blob",
        fileName: uniqueName,
      });
    }

    if (process.env.VERCEL) {
      return NextResponse.json(
        {
          error:
            "BLOB_READ_WRITE_TOKEN belum diatur di Vercel. Tambahkan token Vercel Blob atau masukkan URL video langsung.",
        },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), "public", "uploads");
    await fs.mkdir(uploadDir, { recursive: true });
    const bytes = new Uint8Array(await file.arrayBuffer());
    await fs.writeFile(path.join(uploadDir, uniqueName), bytes);

    return NextResponse.json({
      url: `/uploads/${uniqueName}`,
      storage: "local-public",
      fileName: uniqueName,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal mengunggah video.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
