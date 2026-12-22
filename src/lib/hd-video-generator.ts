import type { VideoProjectRecord } from "@/types/agency";

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export async function renderStoryboardHdVideo(
  project: VideoProjectRecord,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; url: string; filename: string }> {
  if (
    typeof window === "undefined" ||
    typeof MediaRecorder === "undefined" ||
    typeof HTMLCanvasElement === "undefined"
  ) {
    throw new Error("Browser tidak mendukung rendering Video HD langsung.");
  }

  const canvas = document.createElement("canvas");
  // Crisp 9:16 HD resolution (720x1280)
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal membuat kanvas grafis Video HD.");
  }

  const fullScript = project.geminiAnalysis?.fullScript;
  const slides =
    fullScript && fullScript.scenes.length > 0
      ? [
          {
            badge: "HOOK 3 DETIK",
            headline: fullScript.hook || project.title,
            body: fullScript.ideaTitle || project.title,
            footer: "Agen AI Bg Dyan • 9:16 HD",
          },
          ...fullScript.scenes.map((sc, idx) => ({
            badge: `ADEGAN ${idx + 1} • ${sc.timeRange}`,
            headline: sc.motionText || project.title,
            body: sc.voiceOver,
            footer: sc.visual,
          })),
          {
            badge: "CALL TO ACTION",
            headline: fullScript.cta || "Simpan & Follow untuk Tips AI Lainnya!",
            body: project.caption || project.title,
            footer: project.hashtags || "#fyp #ai #tiktokindonesia",
          },
        ]
      : [
          {
            badge: "PRATINJAU KONTEN 9:16 HD",
            headline: project.title,
            body:
              project.geminiAnalysis?.hookIdea ||
              project.caption ||
              "Konten siap produksi Agen AI Bg Dyan",
            footer: project.hashtags || "#fyp #tiktokindonesia",
          },
        ];

  const stream = canvas.captureStream(24);
  const mimeCandidates = [
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const mimeType =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 2_800_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const msPerSlide = 1800;
  const totalMs = slides.length * msPerSlide;
  const frameIntervalMs = Math.round(1000 / 24);

  const donePromise = new Promise<{ blob: Blob; url: string; filename: string }>(
    (resolve, reject) => {
      recorder.onerror = () =>
        reject(new Error("Gagal merekam video HD di browser."));
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        resolve({
          blob,
          url,
          filename: `${project.id.toLowerCase()}-hd-9x16.webm`,
        });
      };
    }
  );

  recorder.start(250);
  const startedAt = performance.now();

  await new Promise<void>((resolve) => {
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const ratio = Math.min(1, elapsed / totalMs);
      onProgress?.(Math.round(ratio * 100));

      const slideIdx = Math.min(
        slides.length - 1,
        Math.floor(elapsed / msPerSlide)
      );
      const slide = slides[slideIdx];
      const slideProgress = (elapsed % msPerSlide) / msPerSlide;

      // Dark studio gradient background
      const grad = ctx.createLinearGradient(0, 0, 720, 1280);
      grad.addColorStop(0, "#090d1f");
      grad.addColorStop(0.55, "#111b3a");
      grad.addColorStop(1, "#070b14");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 720, 1280);

      // Animated subtle accent glow
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.beginPath();
      ctx.arc(360, 380 + Math.sin(ratio * Math.PI * 4) * 30, 220, 0, Math.PI * 2);
      ctx.fill();

      // Top progress bar across slides
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(48, 56, 624, 8);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(48, 56, 624 * ratio, 8);

      // Brand header
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 24px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("AGEN AI BG DYAN • HD 9:16", 48, 108);

      // Scene badge pill
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(48, 156, 420, 48);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 22px monospace";
      ctx.fillText(slide.badge.slice(0, 32), 68, 188);

      // Headline kinetic pop-in
      const yOffset = (1 - Math.min(1, slideProgress * 3.5)) * 18;
      ctx.fillStyle = "#facc15";
      ctx.font = "bold 44px Inter, sans-serif";
      const headLines = wrapCanvasText(ctx, slide.headline, 620).slice(0, 4);
      headLines.forEach((ln, idx) => {
        ctx.fillText(ln, 48, 300 + yOffset + idx * 56);
      });

      // Voice-Over / Subtitle Card
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fillRect(44, 620, 632, 360);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.strokeRect(44, 620, 632, 360);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 32px Inter, sans-serif";
      const bodyLines = wrapCanvasText(ctx, slide.body, 580).slice(0, 6);
      bodyLines.forEach((ln, idx) => {
        ctx.fillText(ln, 70, 690 + idx * 46);
      });

      // Footer / Visual note
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 22px Inter, sans-serif";
      const footLines = wrapCanvasText(ctx, slide.footer, 620).slice(0, 3);
      footLines.forEach((ln, idx) => {
        ctx.fillText(ln, 48, 1070 + idx * 32);
      });

      if (elapsed >= totalMs) {
        window.clearInterval(timer);
        resolve();
      }
    }, frameIntervalMs);
  });

  recorder.stop();
  return donePromise;
}

export async function triggerBrowserVideoDownload(
  url: string,
  filename: string
): Promise<void> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch failed");
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  } catch {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.target = "_blank";
    a.rel = "noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}
