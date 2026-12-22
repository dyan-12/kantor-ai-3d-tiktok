import type { VideoProjectRecord } from "@/types/agency";

interface TimelineSlide {
  badge: string;
  headline: string;
  body: string;
  footer: string;
  voiceText: string;
  startSec: number;
  durationSec: number;
}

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

function parseClockToken(token: string): number | null {
  const parts = token.trim().split(":").map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 1) return parts[0];
  return null;
}

function parseRangeSeconds(timeRange: string): number | null {
  const parts = timeRange.split("-");
  if (parts.length !== 2) return null;
  const s = parseClockToken(parts[0]);
  const e = parseClockToken(parts[1]);
  if (s === null || e === null || e <= s) return null;
  return e - s;
}

function buildTimelineSlides(project: VideoProjectRecord): {
  totalDurationSec: number;
  slides: TimelineSlide[];
} {
  const fullScript = project.geminiAnalysis?.fullScript;
  const requestedDur = Math.max(
    5,
    Math.min(
      600,
      fullScript?.durationSeconds ||
        project.geminiAnalysis?.targetDurationSeconds ||
        45
    )
  );

  if (!fullScript || fullScript.scenes.length === 0) {
    return {
      totalDurationSec: requestedDur,
      slides: [
        {
          badge: `KONTEN ${requestedDur} DETIK • 9:16 HD`,
          headline: project.title,
          body:
            project.geminiAnalysis?.hookIdea ||
            project.caption ||
            "Konten siap produksi Agen AI Bg Dyan",
          footer: project.hashtags || "#fyp #tiktokindonesia",
          voiceText: `${project.title}. ${project.geminiAnalysis?.hookIdea || project.caption || ""}`,
          startSec: 0,
          durationSec: requestedDur,
        },
      ],
    };
  }

  const rawDurations = fullScript.scenes.map(
    (sc) => parseRangeSeconds(sc.timeRange) ?? requestedDur / fullScript.scenes.length
  );
  const rawSum = rawDurations.reduce((a, b) => a + b, 0) || requestedDur;

  const slides: TimelineSlide[] = [];
  let cursorSec = 0;
  fullScript.scenes.forEach((sc, idx) => {
    const isLast = idx === fullScript.scenes.length - 1;
    const durSec = isLast
      ? Math.max(1.5, Number((requestedDur - cursorSec).toFixed(2)))
      : Math.max(1.5, Number(((rawDurations[idx] / rawSum) * requestedDur).toFixed(2)));

    slides.push({
      badge: `ADEGAN ${idx + 1}/${fullScript.scenes.length} • ${sc.timeRange}`,
      headline:
        idx === 0
          ? fullScript.hook || sc.motionText
          : sc.motionText || fullScript.ideaTitle,
      body: sc.voiceOver,
      footer: sc.visual,
      voiceText: sc.voiceOver,
      startSec: cursorSec,
      durationSec: durSec,
    });
    cursorSec += durSec;
  });

  return {
    totalDurationSec: requestedDur,
    slides,
  };
}

async function fetchTtsAudioBuffer(
  audioCtx: AudioContext,
  text: string
): Promise<AudioBuffer | null> {
  if (!text.trim()) return null;
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang: "id" }),
    });
    if (!res.ok || res.status === 204) return null;
    const arr = await res.arrayBuffer();
    if (arr.byteLength < 100) return null;
    return await audioCtx.decodeAudioData(arr.slice(0));
  } catch {
    return null;
  }
}

async function loadPlayableVideoClip(url: string): Promise<HTMLVideoElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const vid = document.createElement("video");
    vid.crossOrigin = "anonymous";
    vid.muted = true;
    vid.loop = true;
    vid.playsInline = true;
    vid.preload = "auto";

    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (!ok) {
        vid.src = "";
        resolve(null);
      } else {
        resolve(vid);
      }
    };

    const timer = window.setTimeout(() => finish(vid.readyState >= 2), 4000);
    vid.onloadeddata = () => finish(true);
    vid.onerror = () => finish(false);
    vid.src = url;
    vid.load();
  });
}

function drawCoverVideoFrame(
  ctx: CanvasRenderingContext2D,
  vid: HTMLVideoElement,
  targetW: number,
  targetH: number
): boolean {
  if (vid.readyState < 2 || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
    return false;
  }
  try {
    const srcRatio = vid.videoWidth / vid.videoHeight;
    const dstRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    let dx = 0;
    let dy = 0;
    if (srcRatio > dstRatio) {
      drawH = targetH;
      drawW = targetH * srcRatio;
      dx = (targetW - drawW) / 2;
    } else {
      drawW = targetW;
      drawH = targetW / srcRatio;
      dy = (targetH - drawH) / 2;
    }
    ctx.drawImage(vid, dx, dy, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

function scheduleAmbientStudioTrack(
  audioCtx: AudioContext,
  dest: MediaStreamAudioDestinationNode,
  totalSec: number
): void {
  const masterGain = audioCtx.createGain();
  masterGain.gain.value = 0.14;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 950;
  filter.connect(masterGain);
  masterGain.connect(dest);

  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];

  const baseTime = audioCtx.currentTime + 0.05;
  const stepSec = 2.0;
  const beatCount = Math.ceil(totalSec / stepSec);

  for (let i = 0; i < beatCount; i++) {
    const chord = chords[i % chords.length];
    const start = baseTime + i * stepSec;
    const stop = Math.min(baseTime + totalSec, start + stepSec + 0.15);
    if (start >= baseTime + totalSec) break;

    for (const freq of chord) {
      const osc = audioCtx.createOscillator();
      const noteGain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      noteGain.gain.setValueAtTime(0.001, start);
      noteGain.gain.exponentialRampToValueAtTime(0.18, start + 0.18);
      noteGain.gain.exponentialRampToValueAtTime(0.001, stop);
      osc.connect(noteGain);
      noteGain.connect(filter);
      osc.start(start);
      osc.stop(stop + 0.05);
    }

    for (let b = 0; b < 4; b++) {
      const tickAt = start + b * 0.5;
      if (tickAt >= baseTime + totalSec) break;
      const pulseOsc = audioCtx.createOscillator();
      const pulseGain = audioCtx.createGain();
      pulseOsc.type = "sine";
      pulseOsc.frequency.setValueAtTime(b % 2 === 0 ? 110 : 165, tickAt);
      pulseGain.gain.setValueAtTime(b % 2 === 0 ? 0.28 : 0.12, tickAt);
      pulseGain.gain.exponentialRampToValueAtTime(0.001, tickAt + 0.11);
      pulseOsc.connect(pulseGain);
      pulseGain.connect(masterGain);
      pulseOsc.start(tickAt);
      pulseOsc.stop(tickAt + 0.12);
    }
  }
}

export async function renderStoryboardHdVideo(
  project: VideoProjectRecord,
  onProgress?: (pct: number, statusLabel?: string) => void,
  overrideClipUrls?: string[]
): Promise<{ blob: Blob; url: string; filename: string; durationSec: number }> {
  if (
    typeof window === "undefined" ||
    typeof MediaRecorder === "undefined" ||
    typeof HTMLCanvasElement === "undefined"
  ) {
    throw new Error("Browser tidak mendukung rendering Video HD langsung.");
  }

  onProgress?.(2, "Menyiapkan klip galeri, Voice-Over AI & musik...");

  const { totalDurationSec, slides } = buildTimelineSlides(project);

  const clipUrls = (
    overrideClipUrls && overrideClipUrls.length > 0
      ? overrideClipUrls
      : project.geminiAnalysis?.rawVideoUrls?.length
        ? project.geminiAnalysis.rawVideoUrls
        : project.rawVideoUrl
          ? [project.rawVideoUrl]
          : []
  ).filter(Boolean);

  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal membuat kanvas grafis Video HD.");
  }

  const AudioCtxClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtxClass();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume().catch(() => undefined);
  }

  // Load TTS voice-over AND gallery video clips in parallel
  const [voiceBuffers, loadedClipsRaw] = await Promise.all([
    Promise.all(slides.map((s) => fetchTtsAudioBuffer(audioCtx, s.voiceText))),
    Promise.all(clipUrls.map((u) => loadPlayableVideoClip(u))),
  ]);
  const loadedClips = loadedClipsRaw.filter(
    (v): v is HTMLVideoElement => v !== null
  );

  // Start playing loaded gallery clips silently (we compose master audio track below)
  for (const vid of loadedClips) {
    void vid.play().catch(() => undefined);
  }

  const audioDest = audioCtx.createMediaStreamDestination();
  scheduleAmbientStudioTrack(audioCtx, audioDest, totalDurationSec);

  const recStartAudioTime = audioCtx.currentTime + 0.1;
  slides.forEach((slide, idx) => {
    const buf = voiceBuffers[idx];
    if (!buf) return;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const voiceGain = audioCtx.createGain();
    voiceGain.gain.value = 1.05;
    src.connect(voiceGain);
    voiceGain.connect(audioDest);
    const playAt = recStartAudioTime + slide.startSec + 0.15;
    const maxPlay = Math.max(0.2, slide.durationSec - 0.1);
    src.start(playAt, 0, Math.min(buf.duration, maxPlay));
  });

  const videoStream = canvas.captureStream(24);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...audioDest.stream.getAudioTracks(),
  ]);

  const mimeCandidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  const mimeType =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 2_800_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const cleanupMedia = () => {
    void audioCtx.close().catch(() => undefined);
    for (const vid of loadedClips) {
      vid.pause();
      vid.src = "";
    }
  };

  const donePromise = new Promise<{
    blob: Blob;
    url: string;
    filename: string;
    durationSec: number;
  }>((resolve, reject) => {
    recorder.onerror = () => {
      cleanupMedia();
      reject(new Error("Gagal merekam video HD di browser."));
    };
    recorder.onstop = () => {
      cleanupMedia();
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      resolve({
        blob,
        url,
        filename: `${project.id.toLowerCase()}-${totalDurationSec}s-hd.webm`,
        durationSec: totalDurationSec,
      });
    };
  });

  recorder.start(250);
  const totalMs = totalDurationSec * 1000;
  const frameIntervalMs = Math.round(1000 / 24);
  const startedAt = performance.now();

  await new Promise<void>((resolve) => {
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const elapsedSec = Math.min(totalDurationSec, elapsed / 1000);
      const ratio = Math.min(1, elapsed / totalMs);
      onProgress?.(
        Math.max(4, Math.round(ratio * 100)),
        loadedClips.length > 0
          ? `Mengedit ${loadedClips.length} Klip + Suara: ${Math.round(elapsedSec)}s / ${totalDurationSec}s`
          : `Merender Video HD Bersuara: ${Math.round(elapsedSec)}s / ${totalDurationSec}s`
      );

      let activeSlideIdx = slides.length - 1;
      for (let i = 0; i < slides.length; i++) {
        if (
          elapsedSec >= slides[i].startSec &&
          elapsedSec < slides[i].startSec + slides[i].durationSec
        ) {
          activeSlideIdx = i;
          break;
        }
      }
      const activeSlide = slides[activeSlideIdx];
      const slideElapsed = Math.max(0, elapsedSec - activeSlide.startSec);
      const slideProgress = Math.min(1, slideElapsed / activeSlide.durationSec);

      // Draw active gallery video frame if available, else dark studio backdrop
      let drewClip = false;
      if (loadedClips.length > 0) {
        const activeClip = loadedClips[activeSlideIdx % loadedClips.length];
        drewClip = drawCoverVideoFrame(ctx, activeClip, 720, 1280);
      }

      if (!drewClip) {
        const grad = ctx.createLinearGradient(0, 0, 720, 1280);
        grad.addColorStop(0, "#090d1f");
        grad.addColorStop(0.55, "#111b3a");
        grad.addColorStop(1, "#070b14");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 720, 1280);

        const pulse = 200 + Math.sin(elapsedSec * 5) * 28;
        ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
        ctx.beginPath();
        ctx.arc(360, 420 + Math.sin(elapsedSec * 2) * 24, pulse, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Subtle top & bottom gradient scrims over real video so text stays razor sharp!
        const topScrim = ctx.createLinearGradient(0, 0, 0, 420);
        topScrim.addColorStop(0, "rgba(7, 11, 20, 0.78)");
        topScrim.addColorStop(1, "rgba(7, 11, 20, 0)");
        ctx.fillStyle = topScrim;
        ctx.fillRect(0, 0, 720, 420);

        const botScrim = ctx.createLinearGradient(0, 760, 0, 1280);
        botScrim.addColorStop(0, "rgba(7, 11, 20, 0)");
        botScrim.addColorStop(0.45, "rgba(7, 11, 20, 0.75)");
        botScrim.addColorStop(1, "rgba(7, 11, 20, 0.92)");
        ctx.fillStyle = botScrim;
        ctx.fillRect(0, 760, 720, 520);
      }

      // Top duration progress bar
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(48, 52, 624, 10);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(48, 52, 624 * ratio, 10);

      // Brand header + live elapsed/target timer
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "bold 22px Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(
        loadedClips.length > 0
          ? `AGEN AI BG DYAN • KLIP ${(activeSlideIdx % loadedClips.length) + 1}/${loadedClips.length}`
          : "AGEN AI BG DYAN • HD 9:16",
        48,
        104
      );

      const curMmSs = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(Math.floor(elapsedSec % 60)).padStart(2, "0")}`;
      const totMmSs = `${String(Math.floor(totalDurationSec / 60)).padStart(2, "0")}:${String(Math.floor(totalDurationSec % 60)).padStart(2, "0")}`;
      ctx.fillStyle = "#38bdf8";
      ctx.font = "bold 22px monospace";
      ctx.textAlign = "right";
      ctx.fillText(`${curMmSs} / ${totMmSs}`, 672, 104);
      ctx.textAlign = "left";

      // Scene badge pill (strictly within TikTok/IG/FB Safe Zone: x <= 576, bottom <= 1030!)
      ctx.fillStyle = "rgba(2, 132, 199, 0.9)";
      ctx.fillRect(42, 146, 460, 44);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 19px monospace";
      ctx.fillText(activeSlide.badge.slice(0, 34), 58, 175);

      // Motion Headline (Safe Zone right clearance 140px for Like/Comment/Share icons)
      const yOffset = (1 - Math.min(1, slideElapsed * 2.5)) * 20;
      ctx.fillStyle = "#facc15";
      ctx.font = "bold 38px Inter, sans-serif";
      const headLines = wrapCanvasText(ctx, activeSlide.headline, 535).slice(0, 3);
      headLines.forEach((ln, idx) => {
        ctx.fillText(ln, 42, 250 + yOffset + idx * 48);
      });

      // Voice-Over / Subtitle Card strictly inside TikTok/FB/IG Safe Zone (right clear 140px, bottom clear 250px!)
      const subY = drewClip ? 720 : 560;
      const subH = drewClip ? 290 : 330;
      const subW = 540;
      ctx.fillStyle = drewClip
        ? "rgba(7, 11, 20, 0.84)"
        : "rgba(15, 23, 42, 0.9)";
      ctx.fillRect(42, subY, subW, subH);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 3;
      ctx.strokeRect(42, subY, subW, subH);

      ctx.fillStyle = "#f8fafc";
      ctx.font = "600 26px Inter, sans-serif";
      const bodyLines = wrapCanvasText(ctx, activeSlide.body, subW - 44).slice(0, 5);
      bodyLines.forEach((ln, idx) => {
        ctx.fillText(ln, 64, subY + 54 + idx * 38);
      });

      // Animated waveform bars inside subtitle box (safe zone compliant)
      for (let b = 0; b < 20; b++) {
        const bh = 8 + Math.abs(Math.sin(elapsedSec * 7 + b * 0.6)) * 20;
        ctx.fillStyle = b / 20 <= slideProgress ? "#38bdf8" : "#334155";
        ctx.fillRect(64 + b * 24, subY + subH - 22 - bh, 14, bh);
      }

      if (!drewClip) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "500 20px Inter, sans-serif";
        const footLines = wrapCanvasText(ctx, activeSlide.footer, 535).slice(0, 2);
        footLines.forEach((ln, idx) => {
          ctx.fillText(ln, 42, 955 + idx * 28);
        });
      }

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
