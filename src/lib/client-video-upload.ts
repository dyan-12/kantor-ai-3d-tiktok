import { upload } from "@vercel/blob/client";

let cachedClientBlobEnabled: boolean | null = null;

async function isClientBlobEnabled(): Promise<boolean> {
  if (cachedClientBlobEnabled !== null) return cachedClientBlobEnabled;
  try {
    const res = await fetch("/api/upload/client", { cache: "no-store" });
    if (!res.ok) {
      cachedClientBlobEnabled = false;
      return false;
    }
    const data = (await res.json()) as { clientBlobEnabled?: boolean };
    cachedClientBlobEnabled = Boolean(data.clientBlobEnabled);
    return cachedClientBlobEnabled;
  } catch {
    cachedClientBlobEnabled = false;
    return false;
  }
}

function sanitizeVideoFilename(originalName: string): string {
  const parts = originalName.split(".");
  const ext = parts.length > 1 ? `.${parts.pop()!.toLowerCase()}` : ".mp4";
  const base = parts
    .join(".")
    .replace(/[^a-zA-Z0-9_-]/g, "-")
    .slice(0, 48);
  return `${Date.now()}-${base || "gallery-clip"}${ext}`;
}

/**
 * Mengunggah video dari galeri HP/laptop ke Vercel Blob (langsung dari browser via client upload
 * sehingga video >4.5 MB hingga 150 MB tidak terblokir limit Vercel Function),
 * atau fallback otomatis ke /api/upload saat di mode lokal.
 */
export async function uploadGalleryVideoFile(
  file: File,
  onProgress?: (percentage: number) => void
): Promise<{ url: string; storage: string }> {
  const useClientBlob = await isClientBlobEnabled();

  if (useClientBlob) {
    const pathname = `raw-videos/${sanitizeVideoFilename(file.name)}`;
    const blob = await upload(pathname, file, {
      access: "public",
      handleUploadUrl: "/api/upload/client",
      multipart: file.size > 4 * 1024 * 1024,
      onUploadProgress: (event) => {
        if (onProgress) onProgress(Math.round(event.percentage));
      },
    });
    return { url: blob.url, storage: "vercel-blob-client" };
  }

  // Fallback ke /api/upload (lokal /uploads atau server tanpa client-blob token)
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const rawText = await res.text();
  let parsed: { url?: string; storage?: string; error?: string } = {};
  try {
    parsed = JSON.parse(rawText) as typeof parsed;
  } catch {
    if (res.status === 413) {
      throw new Error(
        `Ukuran video "${file.name}" melebihi batas server (4.5 MB). Aktifkan BLOB_READ_WRITE_TOKEN di Vercel untuk upload langsung video galeri besar.`
      );
    }
    throw new Error(
      rawText.slice(0, 140) || `Upload gagal (HTTP ${res.status}).`
    );
  }

  if (!res.ok || !parsed.url) {
    throw new Error(parsed.error || `Gagal mengunggah ${file.name}.`);
  }

  onProgress?.(100);
  return {
    url: parsed.url,
    storage: parsed.storage || "server",
  };
}
