import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_MEDIUM,
} from "mediabunny";
import type { VideoProjectRecord } from "@/types/agency";

interface TimelineSlide {
  badge: string;
  sticker: string;
  headline: string;
  body: string;
  footer: string;
  voiceText: string;
  startSec: number;
  durationSec: number;
}

export interface RenderHdVideoOptions {
  pexelsApiKey?: string;
}

export interface RenderHdVideoResult {
  blob: Blob;
  url: string;
  filename: string;
  durationSec: number;
  format: "mp4" | "webm";
  stockAttribution?: string;
}

const SCENE_STICKERS = ["🔥 HOOK", "⚡ POIN 1", "💡 TRIK", "🎯 BUKTI", "🚀 HASIL", "✅ SAVE!"];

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

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.max(0, Math.min(1, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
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
          sticker: SCENE_STICKERS[0],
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
      sticker: SCENE_STICKERS[idx % SCENE_STICKERS.length],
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

async function fetchTtsRawBytes(text: string): Promise<ArrayBuffer | null> {
  if (!text.trim()) return null;
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, lang: "id" }),
    });
    if (!res.ok || res.status === 204) return null;
    const arr = await res.arrayBuffer();
    return arr.byteLength >= 100 ? arr : null;
  } catch {
    return null;
  }
}

async function fetchFreeStockClips(
  topic: string,
  pexelsApiKey?: string
): Promise<{ urls: string[]; attribution?: string }> {
  try {
    const res = await fetch(
      `/api/stock-videos?q=${encodeURIComponent(topic)}&perPage=3`,
      {
        headers: pexelsApiKey ? { "x-pexels-api-key": pexelsApiKey } : {},
      }
    );
    if (!res.ok) return { urls: [] };
    const data = (await res.json()) as {
      ok?: boolean;
      mode?: string;
      attribution?: string;
      videos?: Array<{ proxiedUrl?: string }>;
    };
    const urls = (data.videos ?? [])
      .map((v) => v.proxiedUrl?.trim() || "")
      .filter(Boolean);
    return {
      urls,
      attribution: urls.length > 0 ? data.attribution : undefined,
    };
  } catch {
    return { urls: [] };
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

    const timer = window.setTimeout(() => finish(vid.readyState >= 2), 6000);
    vid.onloadeddata = () => finish(true);
    vid.onerror = () => finish(false);
    vid.src = url;
    vid.load();
  });
}

async function seekVideoSafe(
  vid: HTMLVideoElement,
  targetTime: number,
  timeoutMs = 38
): Promise<void> {
  if (!Number.isFinite(vid.duration) || vid.duration <= 0) return;
  const clamped = targetTime % Math.max(0.5, vid.duration);
  if (Math.abs(vid.currentTime - clamped) < 0.04) return;

  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      vid.removeEventListener("seeked", finish);
      resolve();
    };
    vid.addEventListener("seeked", finish, { once: true });
    try {
      vid.currentTime = clamped;
    } catch {
      finish();
      return;
    }
    window.setTimeout(finish, timeoutMs);
  });
}

function drawCoverVideoFrameZoomed(
  ctx: CanvasRenderingContext2D,
  vid: HTMLVideoElement,
  targetW: number,
  targetH: number,
  zoomFactor = 1.0,
  panX = 0
): boolean {
  if (vid.readyState < 2 || vid.videoWidth <= 0 || vid.videoHeight <= 0) {
    return false;
  }
  try {
    const srcRatio = vid.videoWidth / vid.videoHeight;
    const dstRatio = targetW / targetH;
    let drawW = targetW;
    let drawH = targetH;
    if (srcRatio > dstRatio) {
      drawH = targetH;
      drawW = targetH * srcRatio;
    } else {
      drawW = targetW;
      drawH = targetW / srcRatio;
    }
    drawW *= zoomFactor;
    drawH *= zoomFactor;
    const dx = (targetW - drawW) / 2 + panX;
    const dy = (targetH - drawH) / 2;
    ctx.drawImage(vid, dx, dy, drawW, drawH);
    return true;
  } catch {
    return false;
  }
}

/**
 * OfflineAudioContext audio studio mix:
 * - Menggabungkan seluruh Voice-Over AI + musik latar studio hangat
 * - Menerapkan AUTO-DUCKING otomatis sehingga BGM mengecil halus setiap kali VO bicara!
 */
async function buildMixedStudioAudioBuffer(
  slides: TimelineSlide[],
  ttsRawBuffers: Array<ArrayBuffer | null>,
  totalDurationSec: number
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const length = Math.max(1, Math.ceil(totalDurationSec * sampleRate));
  const offline = new OfflineAudioContext(2, length, sampleRate);

  const decodedVoice = await Promise.all(
    ttsRawBuffers.map(async (raw) => {
      if (!raw) return null;
      try {
        return await offline.decodeAudioData(raw.slice(0));
      } catch {
        return null;
      }
    })
  );

  // BGM Master + Auto-Ducking envelope
  const bgmMaster = offline.createGain();
  bgmMaster.gain.setValueAtTime(0.18, 0);
  const lowpass = offline.createBiquadFilter();
  lowpass.type = "lowpass";
  lowpass.frequency.setValueAtTime(1100, 0);
  lowpass.connect(bgmMaster);
  bgmMaster.connect(offline.destination);

  slides.forEach((slide, idx) => {
    const buf = decodedVoice[idx];
    if (!buf) return;
    const playAt = slide.startSec + 0.14;
    const maxPlay = Math.max(0.25, slide.durationSec - 0.12);
    const actualDur = Math.min(buf.duration, maxPlay);

    // Duck background music during narration
    bgmMaster.gain.setTargetAtTime(0.045, Math.max(0, playAt - 0.05), 0.06);
    bgmMaster.gain.setTargetAtTime(
      0.16,
      Math.min(totalDurationSec, playAt + actualDur),
      0.12
    );

    const src = offline.createBufferSource();
    src.buffer = buf;
    const voGain = offline.createGain();
    voGain.gain.setValueAtTime(1.12, playAt);
    src.connect(voGain);
    voGain.connect(offline.destination);
    src.start(playAt, 0, actualDur);
  });

  // Warm ambient studio chords + subtle groove pulse
  const chords = [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ];
  const stepSec = 2.0;
  const beatCount = Math.ceil(totalDurationSec / stepSec);

  for (let i = 0; i < beatCount; i++) {
    const chord = chords[i % chords.length];
    const start = i * stepSec;
    const stop = Math.min(totalDurationSec, start + stepSec + 0.12);
    if (start >= totalDurationSec) break;

    for (const freq of chord) {
      const osc = offline.createOscillator();
      const noteGain = offline.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      noteGain.gain.setValueAtTime(0.001, start);
      noteGain.gain.exponentialRampToValueAtTime(0.16, Math.min(stop, start + 0.18));
      noteGain.gain.exponentialRampToValueAtTime(0.001, stop);
      osc.connect(noteGain);
      noteGain.connect(lowpass);
      osc.start(start);
      osc.stop(stop + 0.04);
    }

    for (let b = 0; b < 4; b++) {
      const tickAt = start + b * 0.5;
      if (tickAt >= totalDurationSec) break;
      const pulseOsc = offline.createOscillator();
      const pulseGain = offline.createGain();
      pulseOsc.type = "sine";
      pulseOsc.frequency.setValueAtTime(b % 2 === 0 ? 110 : 165, tickAt);
      pulseGain.gain.setValueAtTime(b % 2 === 0 ? 0.22 : 0.1, tickAt);
      pulseGain.gain.exponentialRampToValueAtTime(0.001, tickAt + 0.1);
      pulseOsc.connect(pulseGain);
      pulseGain.connect(bgmMaster);
      pulseOsc.start(tickAt);
      pulseOsc.stop(tickAt + 0.11);
    }
  }

  return offline.startRendering();
}

/**
 * Menggambar subtitle dinamis per-kata gaya CapCut / TikTok Creator
 * (aman dalam Safe Zone 720x1280: kanan bersih >130px untuk ikon sosmed, bawah >230px).
 */
function drawCapCutKaraokeSubtitles(
  ctx: CanvasRenderingContext2D,
  text: string,
  slideProgress: number,
  centerX: number,
  startY: number,
  maxLineWidth: number
) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return;

  const activeGlobalIdx = Math.min(
    words.length - 1,
    Math.floor(slideProgress * words.length)
  );

  // Show a sliding window of up to 14 words at a time so huge sentences stay razor crisp
  const windowSize = 14;
  const pageIdx = Math.floor(activeGlobalIdx / windowSize);
  const pageWords = words.slice(
    pageIdx * windowSize,
    pageIdx * windowSize + windowSize
  );
  const localActiveIdx = activeGlobalIdx - pageIdx * windowSize;

  ctx.font = "800 34px Inter, system-ui, -apple-system, sans-serif";
  const spaceW = 12;

  // Layout words into centered rows
  const rows: Array<Array<{ word: string; idx: number; width: number }>> = [];
  let currentRow: Array<{ word: string; idx: number; width: number }> = [];
  let rowW = 0;

  pageWords.forEach((word, i) => {
    const wWidth = ctx.measureText(word).width + 18;
    const nextW = currentRow.length === 0 ? wWidth : rowW + spaceW + wWidth;
    if (nextW > maxLineWidth && currentRow.length > 0) {
      rows.push(currentRow);
      currentRow = [{ word, idx: i, width: wWidth }];
      rowW = wWidth;
    } else {
      currentRow.push({ word, idx: i, width: wWidth });
      rowW = nextW;
    }
  });
  if (currentRow.length > 0) rows.push(currentRow);

  const visibleRows = rows.slice(0, 3);
  const rowHeight = 56;

  visibleRows.forEach((row, rIdx) => {
    const totalRowWidth =
      row.reduce((acc, item) => acc + item.width, 0) +
      Math.max(0, row.length - 1) * spaceW;
    let cursorX = centerX - totalRowWidth / 2;
    const y = startY + rIdx * rowHeight;

    row.forEach((item) => {
      const isSpoken = item.idx === localActiveIdx;
      const isPassed = item.idx < localActiveIdx;
      const boxCenterX = cursorX + item.width / 2;

      if (isSpoken) {
        ctx.save();
        drawRoundedRectPath(ctx, cursorX - 2, y - 24, item.width + 4, 46, 12);
        ctx.fillStyle = "#facc15";
        ctx.fill();
        ctx.restore();

        ctx.font = "900 34px Inter, system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#090d1f";
        ctx.fillText(item.word, boxCenterX, y - 1);
      } else {
        ctx.font = "800 32px Inter, system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 9;
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(7, 11, 20, 0.96)";
        ctx.strokeText(item.word, boxCenterX, y);
        ctx.fillStyle = isPassed ? "#e2e8f0" : "#ffffff";
        ctx.fillText(item.word, boxCenterX, y);
      }

      cursorX += item.width + spaceW;
    });
  });
}

function drawCapCutProFrame(params: {
  ctx: CanvasRenderingContext2D;
  project: VideoProjectRecord;
  slides: TimelineSlide[];
  loadedClips: HTMLVideoElement[];
  elapsedSec: number;
  totalDurationSec: number;
  stockAttribution?: string;
}) {
  const {
    ctx,
    slides,
    loadedClips,
    elapsedSec,
    totalDurationSec,
    stockAttribution,
  } = params;
  const W = 720;
  const H = 1280;
  const ratio = Math.min(1, elapsedSec / Math.max(0.1, totalDurationSec));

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
  const slideProgress = Math.min(
    1,
    slideElapsed / Math.max(0.1, activeSlide.durationSec)
  );
  const transitionIn = Math.min(1, slideElapsed / 0.35);

  // 1. Background / Active Video Clip with Ken Burns smooth zoom & pan
  let drewClip = false;
  if (loadedClips.length > 0) {
    const activeClip = loadedClips[activeSlideIdx % loadedClips.length];
    const zoom = 1.0 + slideProgress * 0.08;
    const panX = Math.sin(slideProgress * Math.PI) * -12;
    drewClip = drawCoverVideoFrameZoomed(ctx, activeClip, W, H, zoom, panX);
  }

  if (!drewClip) {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#090d1f");
    grad.addColorStop(0.5, "#131c3d");
    grad.addColorStop(1, "#070b14");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle animated bokeh circles
    const glowR = 210 + Math.sin(elapsedSec * 3.5) * 26;
    const rg = ctx.createRadialGradient(360, 420, 20, 360, 420, glowR);
    rg.addColorStop(0, "rgba(56, 189, 248, 0.28)");
    rg.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
  } else {
    // Cinematic top & bottom scrims so overlays pop over any video background
    const topScrim = ctx.createLinearGradient(0, 0, 0, 420);
    topScrim.addColorStop(0, "rgba(7, 11, 20, 0.82)");
    topScrim.addColorStop(1, "rgba(7, 11, 20, 0)");
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, 420);

    const botScrim = ctx.createLinearGradient(0, 680, 0, H);
    botScrim.addColorStop(0, "rgba(7, 11, 20, 0)");
    botScrim.addColorStop(0.45, "rgba(7, 11, 20, 0.72)");
    botScrim.addColorStop(1, "rgba(7, 11, 20, 0.94)");
    ctx.fillStyle = botScrim;
    ctx.fillRect(0, 680, W, 600);
  }

  // Smooth fade-in whip flash when switching scenes
  if (transitionIn < 1) {
    ctx.fillStyle = `rgba(15, 23, 42, ${(1 - transitionIn) * 0.45})`;
    ctx.fillRect(0, 0, W, H);
  }

  // 2. Top Progress Bar (Sleek gradient)
  drawRoundedRectPath(ctx, 42, 48, 636, 10, 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fill();
  drawRoundedRectPath(ctx, 42, 48, Math.max(12, 636 * ratio), 10, 5);
  ctx.fillStyle = "#facc15";
  ctx.fill();

  // Brand + Clock Header
  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 20px Inter, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const clipBadge =
    loadedClips.length > 0
      ? `KLIP ${(activeSlideIdx % loadedClips.length) + 1}/${loadedClips.length}`
      : "HD 9:16";
  ctx.fillText(`AGEN AI BG DYAN • ${clipBadge}`, 42, 94);

  const curMmSs = `${String(Math.floor(elapsedSec / 60)).padStart(2, "0")}:${String(Math.floor(elapsedSec % 60)).padStart(2, "0")}`;
  const totMmSs = `${String(Math.floor(totalDurationSec / 60)).padStart(2, "0")}:${String(Math.floor(totalDurationSec % 60)).padStart(2, "0")}`;
  ctx.fillStyle = "#38bdf8";
  ctx.font = "700 20px monospace";
  ctx.textAlign = "right";
  ctx.fillText(`${curMmSs} / ${totMmSs}`, 678, 94);
  ctx.textAlign = "left";

  // 3. Upper-Left Scene Badge + Upper-Right Pop-Up Sticker (Safe Zone x <= 585)
  drawRoundedRectPath(ctx, 42, 126, 330, 42, 12);
  ctx.fillStyle = "rgba(2, 132, 199, 0.92)";
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 17px monospace";
  ctx.fillText(activeSlide.badge.slice(0, 28), 58, 153);

  const popScale = easeOutBack(Math.min(1, slideElapsed / 0.32));
  ctx.save();
  ctx.translate(490, 147);
  ctx.scale(popScale, popScale);
  drawRoundedRectPath(ctx, -95, -24, 190, 48, 24);
  ctx.fillStyle = "rgba(250, 204, 21, 0.96)";
  ctx.fill();
  ctx.fillStyle = "#090d1f";
  ctx.font = "800 19px Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(activeSlide.sticker, 0, 1);
  ctx.restore();

  // 4. Kinetic Headline with dark shadow (Safe Zone right clearance >= 135px)
  const slideY = (1 - transitionIn) * 24;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "800 40px Inter, system-ui, sans-serif";
  const headLines = wrapCanvasText(ctx, activeSlide.headline, 540).slice(0, 3);
  headLines.forEach((ln, idx) => {
    const y = 232 + slideY + idx * 50;
    ctx.lineWidth = 8;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(7, 11, 20, 0.9)";
    ctx.strokeText(ln, 42, y);
    ctx.fillStyle = "#facc15";
    ctx.fillText(ln, 42, y);
  });

  // 5. Dynamic CapCut Karaoke Word-by-Word Subtitles (Safe lower-center zone)
  const subStartY = drewClip ? 780 : 620;
  drawCapCutKaraokeSubtitles(ctx, activeSlide.body, slideProgress, 315, subStartY, 540);

  // 6. Sleek Bottom Progress Pill + Optional Pexels Attribution (above TikTok caption zone y <= 1045)
  drawRoundedRectPath(ctx, 42, 990, 540, 42, 12);
  ctx.fillStyle = "rgba(15, 23, 42, 0.78)";
  ctx.fill();
  for (let b = 0; b < 22; b++) {
    const bh = 6 + Math.abs(Math.sin(elapsedSec * 8 + b * 0.55)) * 18;
    ctx.fillStyle = b / 22 <= slideProgress ? "#facc15" : "#475569";
    ctx.fillRect(62 + b * 23, 1020 - bh, 12, bh);
  }

  if (stockAttribution) {
    ctx.fillStyle = "rgba(203, 213, 225, 0.75)";
    ctx.font = "500 14px Inter, sans-serif";
    ctx.fillText(stockAttribution, 42, 1054);
  }
}

async function encodeFastMp4WithMediabunny(params: {
  project: VideoProjectRecord;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  slides: TimelineSlide[];
  loadedClips: HTMLVideoElement[];
  mixedAudioBuffer: AudioBuffer;
  totalDurationSec: number;
  stockAttribution?: string;
  onProgress?: (pct: number, statusLabel?: string) => void;
}): Promise<RenderHdVideoResult> {
  if (
    typeof VideoEncoder === "undefined" ||
    typeof AudioEncoder === "undefined"
  ) {
    throw new Error("WebCodecs belum didukung di browser ini.");
  }

  const format = new Mp4OutputFormat({ fastStart: "in-memory" });
  const target = new BufferTarget();
  const output = new Output({ format, target });

  const videoCodec = await getFirstEncodableVideoCodec(
    format.getSupportedVideoCodecs(),
    { width: 720, height: 1280 }
  );
  if (!videoCodec) {
    throw new Error("Codec video MP4 belum didukung oleh GPU browser ini.");
  }

  const audioCodec = await getFirstEncodableAudioCodec(
    format.getSupportedAudioCodecs(),
    {
      numberOfChannels: params.mixedAudioBuffer.numberOfChannels,
      sampleRate: params.mixedAudioBuffer.sampleRate,
    }
  );

  const videoSource = new CanvasSource(params.canvas, {
    codec: videoCodec,
    bitrate: QUALITY_HIGH,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(videoSource);

  let audioSource: AudioBufferSource | null = null;
  if (audioCodec) {
    audioSource = new AudioBufferSource({
      codec: audioCodec,
      bitrate: QUALITY_MEDIUM,
    });
    output.addAudioTrack(audioSource);
  }

  await output.start();

  if (audioSource) {
    params.onProgress?.(12, "Menyatukan Voice-Over + Audio Auto-Ducking...");
    await audioSource.add(params.mixedAudioBuffer);
    audioSource.close();
  }

  const fps = 24;
  const frameDuration = 1 / fps;
  const totalFrames = Math.ceil(params.totalDurationSec * fps);

  for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
    const elapsedSec = frameIdx * frameDuration;

    // Synchronize active gallery/stock clip timestamp cleanly when encoding non-real-time
    if (params.loadedClips.length > 0) {
      let slideIdx = params.slides.length - 1;
      for (let i = 0; i < params.slides.length; i++) {
        if (
          elapsedSec >= params.slides[i].startSec &&
          elapsedSec < params.slides[i].startSec + params.slides[i].durationSec
        ) {
          slideIdx = i;
          break;
        }
      }
      const activeClip =
        params.loadedClips[slideIdx % params.loadedClips.length];
      const slideElapsed = Math.max(0, elapsedSec - params.slides[slideIdx].startSec);
      await seekVideoSafe(activeClip, slideElapsed, 35);
    }

    drawCapCutProFrame({
      ctx: params.ctx,
      project: params.project,
      slides: params.slides,
      loadedClips: params.loadedClips,
      elapsedSec,
      totalDurationSec: params.totalDurationSec,
      stockAttribution: params.stockAttribution,
    });

    await videoSource.add(elapsedSec, frameDuration, {
      keyFrame: frameIdx % (fps * 2) === 0,
    });

    if (frameIdx % 4 === 0) {
      const pct = Math.min(96, 15 + Math.round((frameIdx / totalFrames) * 80));
      params.onProgress?.(
        pct,
        `Export MP4 Cepat (Gaya CapCut): ${pct}%`
      );
      await new Promise((r) => window.setTimeout(r, 0));
    }
  }

  videoSource.close();
  params.onProgress?.(98, "Menyusun berkas MP4 final...");
  await output.finalize();

  const arrayBuffer = target.buffer;
  if (!arrayBuffer || arrayBuffer.byteLength < 1000) {
    throw new Error("Hasil buffer MP4 kosong.");
  }

  const blob = new Blob([arrayBuffer], { type: "video/mp4" });
  const url = URL.createObjectURL(blob);
  return {
    blob,
    url,
    filename: `${params.project.id.toLowerCase()}-${params.totalDurationSec}s-capcut-hd.mp4`,
    durationSec: params.totalDurationSec,
    format: "mp4",
    stockAttribution: params.stockAttribution,
  };
}

async function encodeFallbackWebm(params: {
  project: VideoProjectRecord;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  slides: TimelineSlide[];
  loadedClips: HTMLVideoElement[];
  mixedAudioBuffer: AudioBuffer;
  totalDurationSec: number;
  stockAttribution?: string;
  onProgress?: (pct: number, statusLabel?: string) => void;
}): Promise<RenderHdVideoResult> {
  const AudioCtxClass =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;
  const audioCtx = new AudioCtxClass();
  if (audioCtx.state === "suspended") {
    await audioCtx.resume().catch(() => undefined);
  }

  const dest = audioCtx.createMediaStreamDestination();
  const src = audioCtx.createBufferSource();
  src.buffer = params.mixedAudioBuffer;
  src.connect(dest);
  src.start(0);

  for (const vid of params.loadedClips) {
    void vid.play().catch(() => undefined);
  }

  const videoStream = params.canvas.captureStream(24);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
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
    videoBitsPerSecond: 3_000_000,
    audioBitsPerSecond: 128_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<RenderHdVideoResult>((resolve, reject) => {
    recorder.onerror = () => {
      void audioCtx.close().catch(() => undefined);
      reject(new Error("Gagal merekam video HD di browser."));
    };
    recorder.onstop = () => {
      void audioCtx.close().catch(() => undefined);
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      resolve({
        blob,
        url,
        filename: `${params.project.id.toLowerCase()}-${params.totalDurationSec}s-hd.webm`,
        durationSec: params.totalDurationSec,
        format: "webm",
        stockAttribution: params.stockAttribution,
      });
    };
  });

  recorder.start(250);
  const totalMs = params.totalDurationSec * 1000;
  const startedAt = performance.now();

  await new Promise<void>((resolve) => {
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      const elapsedSec = Math.min(params.totalDurationSec, elapsed / 1000);
      const ratio = Math.min(1, elapsed / totalMs);
      params.onProgress?.(
        Math.max(10, Math.round(ratio * 100)),
        `Render Mode Kompatibel: ${Math.round(elapsedSec)}s / ${params.totalDurationSec}s`
      );

      drawCapCutProFrame({
        ctx: params.ctx,
        project: params.project,
        slides: params.slides,
        loadedClips: params.loadedClips,
        elapsedSec,
        totalDurationSec: params.totalDurationSec,
        stockAttribution: params.stockAttribution,
      });

      if (elapsed >= totalMs) {
        window.clearInterval(timer);
        resolve();
      }
    }, Math.round(1000 / 24));
  });

  recorder.stop();
  return donePromise;
}

export async function renderStoryboardHdVideo(
  project: VideoProjectRecord,
  onProgress?: (pct: number, statusLabel?: string) => void,
  overrideClipUrls?: string[],
  options?: RenderHdVideoOptions
): Promise<RenderHdVideoResult> {
  if (
    typeof window === "undefined" ||
    typeof HTMLCanvasElement === "undefined"
  ) {
    throw new Error("Browser tidak mendukung rendering Video HD langsung.");
  }

  onProgress?.(3, "Menyiapkan suara narasi, musik & klip video...");

  const { totalDurationSec, slides } = buildTimelineSlides(project);

  let clipUrls = (
    overrideClipUrls && overrideClipUrls.length > 0
      ? overrideClipUrls
      : project.geminiAnalysis?.rawVideoUrls?.length
        ? project.geminiAnalysis.rawVideoUrls
        : project.rawVideoUrl
          ? [project.rawVideoUrl]
          : []
  ).filter(Boolean);

  let stockAttribution: string | undefined;
  if (clipUrls.length === 0) {
    onProgress?.(6, "Mencari video stok HD gratis (Pexels)...");
    const stock = await fetchFreeStockClips(
      project.geminiAnalysis?.targetInstruction || project.title,
      options?.pexelsApiKey
    );
    if (stock.urls.length > 0) {
      clipUrls = stock.urls;
      stockAttribution = stock.attribution;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Gagal membuat kanvas grafis Video HD.");
  }

  const [ttsRawBuffers, loadedClipsRaw] = await Promise.all([
    Promise.all(slides.map((s) => fetchTtsRawBytes(s.voiceText))),
    Promise.all(clipUrls.map((u) => loadPlayableVideoClip(u))),
  ]);
  const loadedClips = loadedClipsRaw.filter(
    (v): v is HTMLVideoElement => v !== null
  );

  onProgress?.(10, "Mencampur Audio Studio + Auto-Ducking...");
  const mixedAudioBuffer = await buildMixedStudioAudioBuffer(
    slides,
    ttsRawBuffers,
    totalDurationSec
  );

  try {
    return await encodeFastMp4WithMediabunny({
      project,
      canvas,
      ctx,
      slides,
      loadedClips,
      mixedAudioBuffer,
      totalDurationSec,
      stockAttribution,
      onProgress,
    });
  } catch {
    return await encodeFallbackWebm({
      project,
      canvas,
      ctx,
      slides,
      loadedClips,
      mixedAudioBuffer,
      totalDurationSec,
      stockAttribution,
      onProgress,
    });
  } finally {
    for (const vid of loadedClips) {
      vid.pause();
      vid.src = "";
    }
  }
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
