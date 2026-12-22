"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { getDeviceClockInfo } from "@/lib/device-clock";
import type {
  AgentActivity,
  AgentRecord,
  AgentStatus,
  OfficeMemoRecord,
} from "@/types/agency";

export type CameraPreset = "overview" | "floor3" | "floor2" | "floor1" | "qc";

export type RoomId =
  | "Ruang CEO (Privasi)"
  | "Ruang Game"
  | "Ruang Karaoke"
  | "Studio Suara"
  | "Ruang Editing"
  | "Studio Motion"
  | "Pantry & Istirahat"
  | "Riset & Analisis"
  | "SEO, Naskah & QC"
  | "Lobby Resepsionis";

export type CameraFocusTarget =
  | { kind: "preset"; preset: CameraPreset }
  | { kind: "room"; roomId: RoomId }
  | { kind: "employee"; agentId: string };

interface OfficeSceneProps {
  agents: AgentRecord[];
  latestMemo: OfficeMemoRecord | null;
  selectedAgentId: string | null;
  highlightedActivity: AgentActivity | "ALL";
  focusTarget: CameraFocusTarget;
  onSelectAgent: (agent: AgentRecord) => void;
  onSelectRoom: (roomId: RoomId) => void;
  onSelectPreset: (preset: CameraPreset) => void;
}

type HeldPropKind = "none" | "tablet" | "coffee" | "food" | "paddle" | "mic" | "dance";

interface WorkSpot {
  position: [number, number, number];
  rotationY: number;
  pose: "desk" | "standing" | "lounge";
  prop?: HeldPropKind;
  watchTv?: boolean;
}

interface RoomDoorDef {
  id: string;
  floor: number;
  x: number;
  z: number;
  side: "left" | "right"; // left = room at x < -1.6, right = room at x > +1.6
  roomKey: string;
}

const FLOOR_Y: Record<number, number> = {
  1: 0,
  2: 3.2,
  3: 6.4,
};

const ROOM_CAMERA_TARGETS: Record<
  RoomId,
  { pos: [number, number, number]; lookAt: [number, number, number] }
> = {
  "Ruang CEO (Privasi)": { pos: [-1.2, 9.2, 2.5], lookAt: [-3.3, 7.1, -3.2] },
  "Ruang Game": { pos: [-3.8, 9.4, 2.2], lookAt: [-6.6, 7.1, -2.5] },
  "Ruang Karaoke": { pos: [2.0, 9.3, -0.3], lookAt: [5.0, 7.2, -4.4] },
  "Studio Suara": { pos: [2.2, 9.4, 4.2], lookAt: [5.4, 7.1, 0.8] },
  "Ruang Editing": { pos: [-2.2, 6.2, 3.6], lookAt: [-5.2, 3.9, -1.0] },
  "Studio Motion": { pos: [2.2, 6.2, 3.6], lookAt: [5.2, 3.9, -1.0] },
  "Pantry & Istirahat": { pos: [0.2, 6.2, 9.8], lookAt: [0.4, 3.9, 5.1] },
  "Riset & Analisis": { pos: [-2.2, 3.1, 3.6], lookAt: [-4.9, 0.8, -1.5] },
  "SEO, Naskah & QC": { pos: [2.2, 3.1, 4.4], lookAt: [4.9, 0.8, -0.3] },
  "Lobby Resepsionis": { pos: [-1.5, 3.0, 10.2], lookAt: [-4.5, 0.8, 5.4] },
};

// Physical doorways along widened corridor partitions (x = -2.4 and x = +2.4)
const ROOM_DOORS: RoomDoorDef[] = [
  // Lantai 3
  { id: "door-l3-ceo", floor: 3, x: -2.4, z: -2.2, side: "left", roomKey: "l3-ceo" },
  { id: "door-l3-strategi", floor: 3, x: -2.4, z: 1.5, side: "left", roomKey: "l3-left-front" },
  { id: "door-l3-karaoke", floor: 3, x: 2.4, z: -4.2, side: "right", roomKey: "l3-karaoke" },
  { id: "door-l3-suara", floor: 3, x: 2.4, z: 0.9, side: "right", roomKey: "l3-suara" },
  // Lantai 2
  { id: "door-l2-editing", floor: 2, x: -2.4, z: -1.0, side: "left", roomKey: "l2-left" },
  { id: "door-l2-motion", floor: 2, x: 2.4, z: -1.0, side: "right", roomKey: "l2-right" },
  // Lantai 1
  { id: "door-l1-riset", floor: 1, x: -2.4, z: -1.2, side: "left", roomKey: "l1-left" },
  { id: "door-l1-seoqc", floor: 1, x: 2.4, z: -0.5, side: "right", roomKey: "l1-right" },
];

const WORK_SPOTS: Record<string, WorkSpot> = {
  // LANTAI 3 (y = 6.4)
  "ceo-orchestrator": { position: [-3.72, 6.4, -2.6], rotationY: 0, pose: "desk" },
  "creative-director": { position: [-3.75, 6.4, 1.8], rotationY: Math.PI, pose: "desk" },
  "strategy-advisor": { position: [-6.4, 6.4, 1.6], rotationY: Math.PI / 2, pose: "desk" },
  "audio-engineer-1": { position: [6.4, 6.4, -1.1], rotationY: -Math.PI / 2, pose: "desk" },
  "audio-engineer-2": { position: [6.4, 6.4, 0.7], rotationY: -Math.PI / 2, pose: "desk" },
  "audio-engineer-3": { position: [6.4, 6.4, 2.5], rotationY: -Math.PI / 2, pose: "desk" },

  // LANTAI 2 (y = 3.2)
  "video-editor": { position: [-6.4, 3.2, -3.8], rotationY: Math.PI / 2, pose: "desk" },
  "video-editor-2": { position: [-6.4, 3.2, -1.8], rotationY: Math.PI / 2, pose: "desk" },
  "video-editor-3": { position: [-6.4, 3.2, 0.2], rotationY: Math.PI / 2, pose: "desk" },
  "video-editor-4": { position: [-6.4, 3.2, 2.2], rotationY: Math.PI / 2, pose: "desk" },
  "motion-designer-1": { position: [6.4, 3.2, -3.8], rotationY: -Math.PI / 2, pose: "desk" },
  "motion-designer-2": { position: [6.4, 3.2, -1.8], rotationY: -Math.PI / 2, pose: "desk" },
  "motion-designer-3": { position: [6.4, 3.2, 0.2], rotationY: -Math.PI / 2, pose: "desk" },
  "motion-designer-4": { position: [6.4, 3.2, 2.2], rotationY: -Math.PI / 2, pose: "desk" },

  // LANTAI 1 (y = 0.0)
  "video-analyst": { position: [-6.4, 0, -2.8], rotationY: 0, pose: "desk" },
  "research-analyst-2": { position: [-3.9, 0, -2.8], rotationY: 0, pose: "desk" },
  "research-analyst-3": { position: [-6.4, 0, -0.4], rotationY: Math.PI, pose: "desk" },
  "research-analyst-4": { position: [-3.9, 0, -0.4], rotationY: Math.PI, pose: "desk" },
  "social-analyst-1": { position: [-3.9, 0, 2.0], rotationY: 0, pose: "desk" },
  "social-analyst-2": { position: [-6.4, 0, 2.0], rotationY: Math.PI, pose: "desk" },
  "social-analyst-3": { position: [-5.15, 0, -4.9], rotationY: 0, pose: "desk" },
  "script-copywriter": { position: [3.9, 0, -2.8], rotationY: 0, pose: "desk" },
  "script-copywriter-2": { position: [6.4, 0, -2.8], rotationY: 0, pose: "desk" },
  "seo-specialist-1": { position: [3.9, 0, -0.4], rotationY: Math.PI, pose: "desk" },
  "seo-specialist-2": { position: [6.4, 0, -0.4], rotationY: Math.PI, pose: "desk" },
  "qc-approval-officer": { position: [3.9, 0, 2.0], rotationY: 0, pose: "desk" },
  "qc-assistant": { position: [6.4, 0, 2.0], rotationY: Math.PI, pose: "desk" },
  "upload-confirmation-officer": { position: [5.15, 0, -4.9], rotationY: 0, pose: "desk" },
  "tiktok-publisher": { position: [6.6, 0, 3.1], rotationY: -Math.PI / 2, pose: "desk" },

  // Operasional, Game, Pantry & Lounge — ALL lounge spots align 1:1 with actual 3D seats!
  "game-break-1": { position: [-7.45, 6.4, -2.1], rotationY: Math.PI / 2, pose: "standing", prop: "paddle" },
  "game-break-2": { position: [-5.35, 6.4, -2.1], rotationY: -Math.PI / 2, pose: "standing", prop: "paddle" },
  "lounge-coffee-1": { position: [-3.65, 3.2, 5.0], rotationY: 0.15, pose: "lounge", prop: "coffee" },
  "pantry-eat-1": { position: [3.8, 3.2, 5.85], rotationY: Math.PI, pose: "lounge", prop: "food", watchTv: true },
  "rest-break-1": { position: [5.39, 0, 5.1], rotationY: Math.PI, pose: "lounge", prop: "tablet", watchTv: true },
  "lobby-admin": { position: [-5.2, 0, 5.4], rotationY: 0, pose: "standing", prop: "tablet" },
};

interface BreakSpotDef {
  position: [number, number, number];
  floor: number;
  rotationY: number;
  pose: "standing" | "lounge";
  prop?: HeldPropKind;
  watchTv?: boolean;
}

// Strict 1v1 or 2v2 active Pingpong player coordinates (no solo player, max 4!)
const PINGPONG_1V1_SLOTS: BreakSpotDef[] = [
  { position: [-7.35, 6.4, -2.1], floor: 3, rotationY: Math.PI / 2, pose: "standing", prop: "paddle" },
  { position: [-5.45, 6.4, -2.1], floor: 3, rotationY: -Math.PI / 2, pose: "standing", prop: "paddle" },
];

const PINGPONG_2V2_SLOTS: BreakSpotDef[] = [
  { position: [-7.45, 6.4, -2.48], floor: 3, rotationY: Math.PI / 2, pose: "standing", prop: "paddle" },
  { position: [-7.45, 6.4, -1.72], floor: 3, rotationY: Math.PI / 2, pose: "standing", prop: "paddle" },
  { position: [-5.35, 6.4, -2.48], floor: 3, rotationY: -Math.PI / 2, pose: "standing", prop: "paddle" },
  { position: [-5.35, 6.4, -1.72], floor: 3, rotationY: -Math.PI / 2, pose: "standing", prop: "paddle" },
];

// Waiting/spectator spots: cleanly seated on 3-Seater Gaming Sofa or standing behind/at Arcade (NEVER 3v3 at table flanks!)
const GAME_SPECTATOR_SLOTS: BreakSpotDef[] = [
  { position: [-7.39, 6.4, 0.35], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "none" }, // Gaming Sofa 1 (sitting & watching)
  { position: [-6.65, 6.4, 0.35], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "none" }, // Gaming Sofa 2 (sitting & watching)
  { position: [-5.91, 6.4, 0.35], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "tablet" }, // Gaming Sofa 3 (sitting & watching)
  { position: [-7.3, 6.4, -0.55], floor: 3, rotationY: Math.PI, pose: "standing", prop: "none" }, // Standing spectator front-left
  { position: [-6.4, 6.4, -0.55], floor: 3, rotationY: Math.PI, pose: "standing", prop: "none" }, // Standing spectator front-mid
  { position: [-5.5, 6.4, -0.55], floor: 3, rotationY: Math.PI, pose: "standing", prop: "none" }, // Standing spectator front-right
  { position: [-7.55, 6.4, -5.0], floor: 3, rotationY: Math.PI, pose: "standing", prop: "none" }, // Arcade 1
  { position: [-6.65, 6.4, -5.0], floor: 3, rotationY: Math.PI, pose: "standing", prop: "none" }, // Arcade 2
];

// Every single "lounge" sitting spot matches an exact 3D stool, dining chair, or sofa seat with zero overlap!
const BREAK_SPOTS: Record<AgentActivity, BreakSpotDef[]> = {
  "Main Game": GAME_SPECTATOR_SLOTS,
  Ngopi: [
    { position: [-5.05, 3.2, 5.0], floor: 2, rotationY: -0.35, pose: "lounge", prop: "coffee" }, // Barstool 1
    { position: [-4.35, 3.2, 5.0], floor: 2, rotationY: -0.15, pose: "lounge", prop: "coffee" }, // Barstool 2
    { position: [-3.65, 3.2, 5.0], floor: 2, rotationY: 0.15, pose: "lounge", prop: "coffee" }, // Barstool 3
    { position: [-2.95, 3.2, 5.0], floor: 2, rotationY: 0.35, pose: "lounge", prop: "coffee" }, // Barstool 4
    { position: [-7.3, 3.2, 5.1], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "coffee" }, // L2 Coffee Sofa 1
    { position: [-6.4, 3.2, 5.1], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "coffee" }, // L2 Coffee Sofa 2
    { position: [-4.0, 3.2, 4.25], floor: 2, rotationY: 0, pose: "standing", prop: "coffee" }, // Standing Bar Buddy
    { position: [-2.6, 3.2, 4.6], floor: 2, rotationY: -0.4, pose: "standing", prop: "coffee" },
  ],
  Makan: [
    { position: [3.8, 3.2, 5.85], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "food", watchTv: true }, // Dining Chair 1 + TV
    { position: [4.65, 3.2, 5.85], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "food", watchTv: true }, // Dining Chair 2 + TV
    { position: [5.5, 3.2, 5.85], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "food", watchTv: true }, // Dining Chair 3 + TV
    { position: [3.8, 3.2, 4.55], floor: 2, rotationY: 0, pose: "lounge", prop: "food" }, // Dining Chair 4
    { position: [4.65, 3.2, 4.55], floor: 2, rotationY: 0, pose: "lounge", prop: "food" }, // Dining Chair 5
    { position: [5.5, 3.2, 4.55], floor: 2, rotationY: 0, pose: "lounge", prop: "food" }, // Dining Chair 6
  ],
  Istirahat: [
    { position: [3.91, 0, 5.1], floor: 1, rotationY: Math.PI, pose: "lounge", prop: "tablet" }, // L1 3-Seater Sofa 1
    { position: [4.65, 0, 5.1], floor: 1, rotationY: Math.PI, pose: "lounge", prop: "none", watchTv: true }, // L1 3-Seater Sofa 2
    { position: [5.39, 0, 5.1], floor: 1, rotationY: Math.PI, pose: "lounge", prop: "none", watchTv: true }, // L1 3-Seater Sofa 3
    { position: [3.91, 6.4, 5.1], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "tablet" }, // L3 3-Seater Sofa 1
    { position: [4.65, 6.4, 5.1], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "none", watchTv: true }, // L3 3-Seater Sofa 2
    { position: [5.39, 6.4, 5.1], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "coffee", watchTv: true }, // L3 3-Seater Sofa 3
    { position: [-7.3, 3.2, 5.1], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "tablet" }, // L2 Sofa 1
    { position: [-6.4, 3.2, 5.1], floor: 2, rotationY: Math.PI, pose: "lounge", prop: "none" }, // L2 Sofa 2
  ],
  Ngobrol: [
    { position: [-1.66, 0, 4.1], floor: 1, rotationY: Math.PI / 2, pose: "standing", prop: "tablet" },
    { position: [1.66, 0, 4.1], floor: 1, rotationY: -Math.PI / 2, pose: "standing", prop: "none" },
    { position: [-1.66, 3.2, -1.0], floor: 2, rotationY: Math.PI / 2, pose: "standing", prop: "tablet" },
    { position: [1.66, 3.2, -1.0], floor: 2, rotationY: -Math.PI / 2, pose: "standing", prop: "coffee" },
    { position: [-1.66, 6.4, 4.2], floor: 3, rotationY: Math.PI / 2, pose: "standing", prop: "tablet" },
    { position: [1.66, 6.4, 4.2], floor: 3, rotationY: -Math.PI / 2, pose: "standing", prop: "none" },
  ],
  Jalan: [
    { position: [-1.66, 0, -2.2], floor: 1, rotationY: 0, pose: "standing", prop: "none" },
    { position: [1.66, 3.2, 3.2], floor: 2, rotationY: Math.PI, pose: "standing", prop: "none" },
    { position: [-1.66, 6.4, 0.4], floor: 3, rotationY: 0, pose: "standing", prop: "tablet" },
    { position: [1.66, 0, -2.0], floor: 1, rotationY: Math.PI, pose: "standing", prop: "none" },
    { position: [-1.66, 3.2, -3.2], floor: 2, rotationY: 0, pose: "standing", prop: "none" },
  ],
  Karaoke: [
    { position: [4.35, 6.4, -4.95], floor: 3, rotationY: Math.PI, pose: "standing", prop: "mic" }, // Main singer on stage holding mic
    { position: [5.55, 6.4, -4.95], floor: 3, rotationY: Math.PI, pose: "standing", prop: "dance" }, // Dancing buddy next to singer
    { position: [3.15, 6.4, -4.65], floor: 3, rotationY: Math.PI, pose: "standing", prop: "dance" }, // Dancing near left speaker
    { position: [4.21, 6.4, -3.25], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "mic" }, // Karaoke Sofa 1 singing seated
    { position: [4.95, 6.4, -3.25], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "dance" }, // Karaoke Sofa 2 swaying & clapping
    { position: [5.69, 6.4, -3.25], floor: 3, rotationY: Math.PI, pose: "lounge", prop: "coffee" }, // Karaoke Sofa 3 enjoying music
  ],
  Kerja: [],
};

const KARAOKE_LINES = [
  "♪ Menyala abangkuhh ~ ♪",
  "Asikk! Goyang terus gess!",
  "♪ Bikin konten FYP hari ini ~ ♪",
  "Suaranya bagus bgt bro, lanjut!",
  "♪ Semangat tim Agen AI Bg Dyan ~ ♪",
  "Wih tarik nada tinggi mantap!",
];

function makeSpotKey(floor: number, pos: [number, number, number]): string {
  return `${floor}:${Math.round(pos[0] * 10)}:${Math.round(pos[2] * 10)}`;
}

const SMALL_TALK_LINES = [
  "Ada ide hook baru nih?",
  "Yuk cek naskah di tablet",
  "Lagi nunggu arahan Bos Dyan",
  "Video tools AI 45s mantap!",
  "Tim kita kompak banget hari ini",
  "Siap eksekusi revisi berikutnya!",
];

const COFFEE_STORY_LINES = [
  "Dulu edit 4 jam eh revisi total!",
  "Tugas riset AI hari ini seru banget",
  "Jujur seneng lihat tim kompak gini",
  "Pengalaman bikin hook 3s paling ngaruh!",
  "Agak deg-degan nunggu QC Bos Dyan",
  "Ngopi dulu biar ide naskah ngalir",
  "Kemarin views tembus 120rb rasanya lega!",
  "Habis kopi ini gaskeun render 9:16!",
];

const GAMING_BANTER_LINES = [
  "Permainan yang bagus bro! Smash terus!",
  "Haha nyaris kena net tuh, lanjut!",
  "Wih refleks lu cepet banget hari ini!",
  "10-9 match point! Fokus bos!",
  "Seru banget rally pingpong ini!",
  "Kalah traktir es kopi di Lantai 2 ya!",
];

const DINING_TV_CHAT_LINES = [
  "Lihat TV tuh, performa tim naik +42%!",
  "Nonton update di TV sambil makan enak",
  "Grafik FYP di layar makin tinggi nih!",
  "Isi energi dulu buat produksi video",
];

function getStatusColor(status: AgentStatus, isLockedPublisher: boolean): string {
  if (isLockedPublisher && status === "IDLE") return "#ef4444";
  switch (status) {
    case "WORKING":
      return "#38bdf8";
    case "WAITING_APPROVAL":
      return "#f59e0b";
    case "DONE":
      return "#10b981";
    default:
      return "#64748b";
  }
}

function getActivityAccent(activity: AgentActivity): string {
  switch (activity) {
    case "Kerja":
      return "#818cf8";
    case "Ngobrol":
      return "#22d3ee";
    case "Makan":
      return "#f59e0b";
    case "Ngopi":
      return "#d97706";
    case "Istirahat":
      return "#22c55e";
    case "Main Game":
      return "#ec4899";
    case "Karaoke":
      return "#d946ef";
    case "Jalan":
      return "#94a3b8";
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function createMonitorTexture(active: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 144;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    if (!active) {
      ctx.fillStyle = "#060911";
      ctx.fillRect(0, 0, 256, 144);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(120, 132, 16, 4);
    } else {
      // Realistic VS Code-like coding IDE monitor
      ctx.fillStyle = "#090e1a";
      ctx.fillRect(0, 0, 256, 144);
      // Titlebar
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 0, 256, 16);
      ctx.fillStyle = "#ef4444";
      ctx.fillRect(8, 5, 6, 6);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(18, 5, 6, 6);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(28, 5, 6, 6);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 9px monospace";
      ctx.fillText("pipeline.ts — Agen AI", 44, 11);
      // Sidebar file explorer
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 16, 42, 128);
      [26, 38, 50, 62, 74].forEach((y, idx) => {
        ctx.fillStyle = idx === 1 ? "#38bdf8" : "#475569";
        ctx.fillRect(6, y, 28, 5);
      });
      // Main syntax-highlighted code lines
      const codeColors = [
        ["#c084fc", 30, "#38bdf8", 52],
        ["#94a3b8", 24, "#22c55e", 68],
        ["#f59e0b", 36, "#e2e8f0", 54],
        ["#38bdf8", 42, "#a855f7", 48],
        ["#22c55e", 28, "#f472b6", 62],
        ["#e2e8f0", 40, "#38bdf8", 44],
      ];
      codeColors.forEach(([c1, w1, c2, w2], row) => {
        const y = 26 + row * 12;
        ctx.fillStyle = String(c1);
        ctx.fillRect(50, y, Number(w1), 6);
        ctx.fillStyle = String(c2);
        ctx.fillRect(56 + Number(w1), y, Number(w2), 6);
      });
      // Live terminal bar at bottom
      ctx.fillStyle = "#020617";
      ctx.fillRect(42, 102, 214, 42);
      ctx.fillStyle = "#10b981";
      ctx.font = "bold 10px monospace";
      ctx.fillText("> npm run pipeline:ok", 50, 118);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(50, 126, 150, 7);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type TvChannelKind =
  | "game-scores"
  | "ceo-kpi"
  | "karaoke-lyrics"
  | "edit-queue"
  | "motion-board"
  | "research-chart"
  | "qc-notice";

function paintTvChannel(
  canvas: HTMLCanvasElement,
  kind: TvChannelKind,
  tick: number
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.fillStyle = "#0a1020";
  ctx.fillRect(0, 0, 320, 180);
  ctx.fillStyle = "#16203b";
  ctx.fillRect(0, 0, 320, 32);

  ctx.textBaseline = "middle";
  ctx.font = "bold 14px system-ui, sans-serif";

  if (kind === "game-scores") {
    ctx.fillStyle = "#e879f9";
    ctx.fillText("LIVE GAME & LEADERBOARD", 12, 16);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 18px monospace";
    ctx.fillText(`PINGPONG: SKOR ${10 + (tick % 3)} - 8`, 14, 62);
    ctx.fillStyle = "#22c55e";
    ctx.fillRect(16, 86, 288, 12);
    ctx.fillStyle = "#a855f7";
    ctx.fillRect(16, 86, 150 + (tick % 4) * 20, 12);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "13px sans-serif";
    ctx.fillText("Match Bergantian • Penonton Siap Main", 14, 134);
  } else if (kind === "ceo-kpi") {
    ctx.fillStyle = "#fbbf24";
    ctx.fillText("PAPAN EKSEKUTIF • AGEN AI BG DYAN", 12, 16);
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("Target Harian: 5 Konten FYP (Tools AI)", 14, 58);
    const bars = [0.7, 0.9, 0.55, 0.85];
    bars.forEach((b, i) => {
      const h = Math.round((b + ((tick + i) % 2) * 0.08) * 65);
      ctx.fillStyle = i % 2 === 0 ? "#38bdf8" : "#10b981";
      ctx.fillRect(24 + i * 68, 156 - h, 42, h);
    });
  } else if (kind === "karaoke-lyrics") {
    // Authentic YouTube Karaoke Video Player screen
    ctx.fillStyle = "#090614";
    ctx.fillRect(0, 0, 320, 180);
    // Subtle purple/cyan MV stage spotlights
    const grad = ctx.createLinearGradient(0, 24, 320, 150);
    grad.addColorStop(0, "#2e1065");
    grad.addColorStop(0.5, "#111827");
    grad.addColorStop(1, "#4c1d95");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 24, 320, 130);

    // YouTube Top Header Bar
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fillRect(0, 0, 320, 24);
    // Red YouTube Play Badge
    drawRoundedRect(ctx, 8, 5, 20, 14, 4);
    ctx.fillStyle = "#ef4444";
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(16, 8);
    ctx.lineTo(22, 12);
    ctx.lineTo(16, 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.fillText("YouTube Karaoke • Agen AI Hits (4K)", 34, 12);

    // Animated stage equalizer bars in background
    for (let i = 0; i < 16; i++) {
      const h = 10 + Math.round(Math.abs(Math.sin(tick * 1.1 + i * 0.7)) * 34);
      ctx.fillStyle = i % 2 === 0 ? "rgba(232, 121, 249, 0.35)" : "rgba(56, 189, 248, 0.35)";
      ctx.fillRect(14 + i * 19, 146 - h, 10, h);
    }

    // Active YouTube Karaoke Lyrics (Top Active Sweeping Line + Next Line)
    const verses = [
      ["Menyala abangkuhh, kejar FYP hari ini", "Bersama Agen AI Bg Dyan solid selamanya"],
      ["Ide kreatif mengalir deras tiada henti", "Riset naskah motion render sampai jadi"],
      ["Dari ruang karaoke kita isi energi lagi", "Siap gaskeun upload konten paling trending"],
    ];
    const pair = verses[tick % verses.length];
    ctx.textAlign = "center";
    ctx.font = "bold 14px system-ui, sans-serif";
    // Line 1: Golden yellow sung text with cyan wipe bar underneath
    ctx.fillStyle = "#fde047";
    ctx.fillText(pair[0], 160, 66, 296);
    ctx.fillStyle = "#38bdf8";
    const wipeW = 90 + ((tick % 3) * 85);
    ctx.fillRect(30, 80, wipeW, 3);
    // Line 2: Upcoming lyric line in crisp white
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText(pair[1], 160, 104, 296);
    ctx.textAlign = "left";

    // YouTube Bottom Scrubber & Controls Bar
    ctx.fillStyle = "rgba(2, 6, 23, 0.94)";
    ctx.fillRect(0, 152, 320, 28);
    // Track background
    ctx.fillStyle = "#475569";
    ctx.fillRect(10, 156, 300, 3);
    // Active red playhead track + red scrubber dot
    const progW = 45 + ((tick * 42) % 245);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(10, 156, progW, 3);
    ctx.beginPath();
    ctx.arc(10 + progW, 157.5, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Pause icon + Timestamp + CC / Fullscreen
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(12, 165, 3, 9);
    ctx.fillRect(18, 165, 3, 9);
    ctx.font = "10px monospace";
    ctx.fillText(`1:${String(12 + (tick * 4) % 45).padStart(2, "0")} / 3:48`, 28, 170);
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("CC  HD  [ ]", 246, 170);
  } else if (kind === "edit-queue") {
    ctx.fillStyle = "#fb923c";
    ctx.fillText("PEMBERITAHUAN KERJA • EDITING", 12, 16);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("Status: Siap Render FFmpeg 9:16", 14, 56);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(14, 78, 292, 22);
    ctx.fillStyle = "#f97316";
    ctx.fillRect(14, 78, 140 + ((tick * 35) % 150), 22);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "13px monospace";
    ctx.fillText("1080x1920 • H.264 • 30fps • Audio Sync", 14, 134);
  } else if (kind === "motion-board") {
    ctx.fillStyle = "#facc15";
    ctx.fillText("STUDIO MOTION • PREVIEW KEYFRAME", 12, 16);
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = 0; x <= 280; x += 20) {
      const y = 110 + Math.sin((x + tick * 25) * 0.03) * 35;
      if (x === 0) ctx.moveTo(20 + x, y);
      else ctx.lineTo(20 + x, y);
    }
    ctx.stroke();
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "13px sans-serif";
    ctx.fillText("Hook 3s Text Motion + Dynamic Subtitle", 16, 160);
  } else if (kind === "research-chart") {
    ctx.fillStyle = "#22d3ee";
    ctx.fillText("GRAFIK KINERJA CAPAIAN & TREN FYP", 12, 16);
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 4;
    ctx.beginPath();
    const pts = [138, 122, 126, 98, 86, 68, 52 - (tick % 3) * 4];
    pts.forEach((py, i) => {
      const px = 22 + i * 45;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = "#10b981";
    ctx.font = "bold 14px monospace";
    ctx.fillText("TREN AI +42% • RETENSION 94%", 16, 160);
  } else {
    ctx.fillStyle = "#fb7185";
    ctx.fillText("PEMBERITAHUAN QC & APPROVAL", 12, 16);
    ctx.fillStyle = "#fde047";
    ctx.font = "bold 14px sans-serif";
    ctx.fillText("1. Pilih Ide Lolos QC -> Bos Dyan", 14, 62);
    ctx.fillStyle = "#cbd5e1";
    ctx.fillText("2. Setujui Naskah -> Produksi", 14, 96);
    ctx.fillStyle = "#34d399";
    ctx.fillText("3. Konfirmasi Upload -> Publisher", 14, 130);
  }
}

function WallTvDisplay({
  position,
  rotationY = 0,
  kind,
  tick,
}: {
  position: [number, number, number];
  rotationY?: number;
  kind: TvChannelKind;
  tick: number;
}) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 180;
    paintTvChannel(c, kind, tick);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [kind, tick]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh castShadow>
        <boxGeometry args={[2.1, 1.24, 0.08]} />
        <meshStandardMaterial color="#0f172a" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <planeGeometry args={[1.94, 1.09]} />
        <meshStandardMaterial
          map={texture}
          emissive="#ffffff"
          emissiveMap={texture}
          emissiveIntensity={0.85}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

const WHITEBOARD_FLOOR_NOTES: Record<
  1 | 2 | 3,
  { title: string; accent: string; bullets: string[] }
> = {
  1: {
    title: "PAPAN KERJA L1 • RISET, SEO, NASKAH & QC",
    accent: "#0284c7",
    bullets: [
      "1. Riset Tren TikTok & Tools AI Harian",
      "2. Tulis Hook 3 Detik + Copy SEO FYP",
      "3. QC Final & Wajib ACC Owner (Bos Dyan)",
    ],
  },
  2: {
    title: "PAPAN KERJA L2 • EDITING & STUDIO MOTION",
    accent: "#d97706",
    bullets: [
      "1. Rough Cut & Pacing Cepat 45-60 Detik",
      "2. Subtitle Dinamis + Motion Grafis 9:16",
      "3. Export Master FHD Siap Review QC L1",
    ],
  },
  3: {
    title: "PAPAN KERJA L3 • CEO BRIEF & STUDIO SUARA",
    accent: "#7c3aed",
    bullets: [
      "1. Prioritas Proyek & Arah Konten CEO",
      "2. Rekaman Voice Over Jernih + SFX",
      "3. Monitoring Target View & Kinerja Tim",
    ],
  },
};

function CorridorWorkWhiteboard({
  floor,
  position,
}: {
  floor: 1 | 2 | 3;
  position: [number, number, number];
}) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 420;
    c.height = 176;
    const ctx = c.getContext("2d");
    if (ctx) {
      const data = WHITEBOARD_FLOOR_NOTES[floor];
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, c.width, c.height);

      // Faint whiteboard grid
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1;
      for (let gx = 28; gx < c.width; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, c.height);
        ctx.stroke();
      }
      for (let gy = 28; gy < c.height; gy += 28) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(c.width, gy);
        ctx.stroke();
      }

      // Header bar marker ink
      ctx.fillStyle = data.accent;
      ctx.fillRect(14, 12, c.width - 28, 30);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px Inter, sans-serif";
      ctx.textBaseline = "middle";
      ctx.fillText(data.title, 24, 27);

      // Bullets
      ctx.font = "600 13px Inter, sans-serif";
      data.bullets.forEach((line, idx) => {
        const y = 66 + idx * 32;
        ctx.fillStyle = "#0f172a";
        ctx.fillText(line, 24, y);
        // Marker highlight underline
        ctx.fillStyle = idx === 0 ? "#0284c7" : idx === 1 ? "#dc2626" : "#16a34a";
        ctx.fillRect(24, y + 11, 140, 2.5);
      });
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [floor]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  return (
    <group position={position}>
      {/* Brushed frame */}
      <mesh castShadow>
        <boxGeometry args={[2.76, 1.12, 0.045]} />
        <meshStandardMaterial color="#475569" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Whiteboard surface */}
      <mesh position={[0, 0, 0.025]}>
        <planeGeometry args={[2.62, 1.0]} />
        <meshStandardMaterial map={texture} roughness={0.3} />
      </mesh>
      {/* Marker tray + colored markers + eraser */}
      <mesh position={[0, -0.58, 0.045]}>
        <boxGeometry args={[2.2, 0.045, 0.085]} />
        <meshStandardMaterial color="#64748b" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[-0.65, -0.545, 0.055]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh position={[-0.45, -0.545, 0.055]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
        <meshStandardMaterial color="#2563eb" />
      </mesh>
      <mesh position={[-0.25, -0.545, 0.055]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.015, 0.015, 0.12, 8]} />
        <meshStandardMaterial color="#dc2626" />
      </mesh>
      <mesh position={[0.45, -0.535, 0.055]}>
        <boxGeometry args={[0.14, 0.04, 0.05]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
    </group>
  );
}

function CorridorDigitalClock({
  position,
}: {
  position: [number, number, number];
}) {
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const stateRef = useRef<{
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
    lastSec: number;
  } | null>(null);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 104;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    stateRef.current = { ctx, tex, lastSec: -1 };
    if (matRef.current) {
      matRef.current.map = tex;
      matRef.current.emissiveMap = tex;
      matRef.current.needsUpdate = true;
    }
    return () => {
      stateRef.current = null;
      tex.dispose();
    };
  }, []);

  useFrame(() => {
    const st = stateRef.current;
    if (!st) return;
    const now = new Date();
    const sec = now.getSeconds();
    if (sec === st.lastSec) return;
    st.lastSec = sec;

    const info = getDeviceClockInfo(now);
    const ctx = st.ctx;
    ctx.fillStyle = "#030712";
    ctx.fillRect(0, 0, 256, 104);

    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, 250, 98);

    // Digital LED Time
    ctx.fillStyle = "#38bdf8";
    ctx.font = "bold 40px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(info.timeText, 128, 42);

    // Device Zone + Date below
    ctx.fillStyle = "#34d399";
    ctx.font = "bold 14px Inter, sans-serif";
    ctx.fillText(`${info.zoneCode} • ${info.dateText}`, 128, 82);

    st.tex.needsUpdate = true;
  });

  return (
    <group position={position}>
      <mesh castShadow>
        <boxGeometry args={[1.48, 0.62, 0.06]} />
        <meshStandardMaterial color="#0f172a" roughness={0.35} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <planeGeometry args={[1.38, 0.54]} />
        <meshStandardMaterial
          ref={matRef}
          color="#ffffff"
          emissive="#ffffff"
          emissiveIntensity={0.95}
          roughness={0.2}
        />
      </mesh>
    </group>
  );
}

const ANALOG_TICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

function CorridorAnalogClock({
  position,
}: {
  position: [number, number, number];
}) {
  const hourRef = useRef<THREE.Group>(null);
  const minuteRef = useRef<THREE.Group>(null);
  const secondRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const now = new Date();
    const s = now.getSeconds();
    const m = now.getMinutes();
    const h = now.getHours();

    if (secondRef.current) {
      secondRef.current.rotation.z = -(s / 60) * Math.PI * 2;
    }
    if (minuteRef.current) {
      minuteRef.current.rotation.z = -((m + s / 60) / 60) * Math.PI * 2;
    }
    if (hourRef.current) {
      hourRef.current.rotation.z = -(((h % 12) + m / 60) / 12) * Math.PI * 2;
    }
  });

  return (
    <group position={position}>
      {/* Circular Metal Bezel */}
      <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.45, 0.45, 0.05, 32]} />
        <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Round White Clock Dial */}
      <mesh position={[0, 0, 0.028]}>
        <circleGeometry args={[0.405, 32]} />
        <meshStandardMaterial
          color="#f8fafc"
          emissive="#f8fafc"
          emissiveIntensity={0.25}
          roughness={0.3}
        />
      </mesh>
      {/* 12 Hour Tick Marks */}
      {ANALOG_TICKS.map((idx) => {
        const angle = -(idx / 12) * Math.PI * 2;
        const isMajor = idx % 3 === 0;
        const radius = 0.34;
        return (
          <mesh
            key={idx}
            position={[Math.sin(-angle) * radius, Math.cos(-angle) * radius, 0.031]}
            rotation={[0, 0, angle]}
          >
            <boxGeometry args={[isMajor ? 0.03 : 0.015, isMajor ? 0.07 : 0.04, 0.008]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        );
      })}
      {/* Hour Hand */}
      <group ref={hourRef} position={[0, 0, 0.036]}>
        <mesh position={[0, 0.105, 0]}>
          <boxGeometry args={[0.028, 0.21, 0.008]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
      </group>
      {/* Minute Hand */}
      <group ref={minuteRef} position={[0, 0, 0.041]}>
        <mesh position={[0, 0.145, 0]}>
          <boxGeometry args={[0.02, 0.29, 0.008]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      </group>
      {/* Second Hand */}
      <group ref={secondRef} position={[0, 0, 0.046]}>
        <mesh position={[0, 0.155, 0]}>
          <boxGeometry args={[0.01, 0.33, 0.006]} />
          <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={0.4} />
        </mesh>
      </group>
      {/* Center Cap */}
      <mesh position={[0, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.026, 0.026, 0.012, 12]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
    </group>
  );
}

function TextPillBillboard({
  text,
  subtext,
  speechText,
  thoughtText,
  position,
  scale = [1.65, 0.44],
  borderColor = "#334155",
  bgColor = "rgba(15, 23, 42, 0.92)",
  dotColor,
  onClick,
}: {
  text: string;
  subtext?: string;
  speechText?: string;
  thoughtText?: string;
  position: [number, number, number];
  scale?: [number, number];
  borderColor?: string;
  bgColor?: string;
  dotColor?: string;
  onClick?: () => void;
}) {
  const hasBubble = Boolean(speechText || thoughtText);
  const heightPx = hasBubble ? 182 : subtext ? 124 : 84;
  const scaleY = hasBubble ? scale[1] * 1.55 : scale[1];

  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 460;
    canvas.height = heightPx;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let yOffset = 0;
      if (speechText) {
        // White speech box ONLY for actual conversation/talk
        drawRoundedRect(ctx, 20, 4, canvas.width - 40, 58, 20);
        ctx.fillStyle = "rgba(255, 255, 255, 0.97)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#38bdf8";
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 22px system-ui, -apple-system, sans-serif";
        ctx.fillText(speechText, canvas.width / 2, 33, canvas.width - 68);
        yOffset = 68;
      } else if (thoughtText) {
        // Temporary thought pill (vanishes after 5s) — dark translucent cloud pill, NOT white box
        drawRoundedRect(ctx, 42, 6, canvas.width - 84, 52, 22);
        ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#64748b";
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "italic 600 20px system-ui, -apple-system, sans-serif";
        ctx.fillText(`(${thoughtText})`, canvas.width / 2, 32, canvas.width - 108);
        yOffset = 68;
      }

      const pillH = heightPx - yOffset - 8;
      drawRoundedRect(ctx, 8, yOffset + 4, canvas.width - 16, pillH, 20);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = borderColor;
      ctx.stroke();

      if (dotColor) {
        ctx.beginPath();
        ctx.arc(38, yOffset + 40, 10, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 25px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        text,
        dotColor ? 246 : 230,
        yOffset + (subtext ? 38 : pillH / 2 + 4),
        380
      );

      if (subtext) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 18px ui-monospace, monospace";
        ctx.fillText(subtext, 230, yOffset + 80, 400);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [text, subtext, speechText, thoughtText, borderColor, bgColor, dotColor, heightPx]);

  useEffect(() => {
    return () => texture.dispose();
  }, [texture]);

  return (
    <Billboard position={position}>
      <mesh
        onClick={(e) => {
          if (!onClick) return;
          e.stopPropagation();
          onClick();
        }}
      >
        <planeGeometry args={[scale[0], scaleY]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} />
      </mesh>
    </Billboard>
  );
}

function resolveAgentIdByLabel(label: string): string | null {
  const lower = label.toLowerCase();
  if (lower.includes("arya") || lower.includes("ceo")) return "ceo-orchestrator";
  if (lower.includes("dina") || lower.includes("creative")) return "creative-director";
  if (lower.includes("raka") || lower.includes("analyst")) return "video-analyst";
  if (lower.includes("maya")) return "research-analyst-2";
  if (lower.includes("ilham") || lower.includes("seo")) return "seo-specialist-1";
  if (lower.includes("nadia") || lower.includes("naskah")) return "script-copywriter";
  if (lower.includes("tio") || lower.includes("suara")) return "audio-engineer-1";
  if (lower.includes("fajar") || lower.includes("motion")) return "motion-designer-1";
  if (lower.includes("bima") || lower.includes("editor")) return "video-editor";
  if (lower.includes("sinta") || lower.includes("qc")) return "qc-approval-officer";
  if (lower.includes("zeta") || lower.includes("publisher")) return "tiktok-publisher";
  return null;
}

function CameraRig({
  focusTarget,
}: {
  focusTarget: CameraFocusTarget;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const isNarrow = size.width < 640;
  const targetPos = useRef(new THREE.Vector3(0, 14.2, isNarrow ? 26.5 : 20.5));
  const lookAtPos = useRef(new THREE.Vector3(0, 3.6, 0.2));
  const animating = useRef(false);
  const userInteracting = useRef(false);

  useEffect(() => {
    const distScale = isNarrow ? 1.28 : 1.0;
    userInteracting.current = false;

    if (focusTarget.kind === "preset") {
      const preset = focusTarget.preset;
      if (preset === "overview") {
        targetPos.current.set(0, 14.4 * distScale, 21.0 * distScale);
        lookAtPos.current.set(0, 3.6, 0.2);
      } else if (preset === "floor3") {
        targetPos.current.set(0, 11.6 * distScale, 14.4 * distScale);
        lookAtPos.current.set(0, 7.2, 0.1);
      } else if (preset === "floor2") {
        targetPos.current.set(0, 8.4 * distScale, 14.4 * distScale);
        lookAtPos.current.set(0, 4.0, 0.1);
      } else if (preset === "floor1") {
        targetPos.current.set(0, 5.2 * distScale, 14.4 * distScale);
        lookAtPos.current.set(0, 0.9, 0.1);
      } else if (preset === "qc") {
        targetPos.current.set(5.4, 3.8, 8.2);
        lookAtPos.current.set(4.6, 0.8, 1.6);
      }
      animating.current = true;
    } else if (focusTarget.kind === "room") {
      const r = ROOM_CAMERA_TARGETS[focusTarget.roomId];
      if (r) {
        targetPos.current.set(
          r.pos[0],
          r.pos[1] * (isNarrow ? 1.12 : 1),
          r.pos[2] * (isNarrow ? 1.2 : 1)
        );
        lookAtPos.current.set(...r.lookAt);
        animating.current = true;
      }
    } else if (focusTarget.kind === "employee") {
      animating.current = true;
    }
  }, [focusTarget, isNarrow]);

  useFrame((state, delta) => {
    // Live-follow selected employee smoothly unless user dragged camera manually
    if (focusTarget.kind === "employee" && !userInteracting.current) {
      const empObj = state.scene.getObjectByName(`agent-${focusTarget.agentId}`);
      if (empObj) {
        const empPos = empObj.position;
        const offsetX = empPos.x >= 0 ? -2.2 : 2.2;
        targetPos.current.set(
          empPos.x + offsetX,
          empPos.y + 2.6,
          empPos.z + (isNarrow ? 5.8 : 4.2)
        );
        lookAtPos.current.set(empPos.x, empPos.y + 1.0, empPos.z);
        animating.current = true;
      }
    }

    if (!animating.current) return;
    const step = Math.min(1, delta * 3.8);
    camera.position.lerp(targetPos.current, step);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(lookAtPos.current, step);
      controlsRef.current.update();
    }
    if (
      focusTarget.kind !== "employee" &&
      camera.position.distanceTo(targetPos.current) < 0.08
    ) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.08}
      minDistance={3.5}
      maxDistance={38}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        animating.current = false;
        userInteracting.current = true;
      }}
    />
  );
}

function MemoSignalBeam({ latestMemo }: { latestMemo: OfficeMemoRecord | null }) {
  const pulseRef = useRef<THREE.Mesh>(null);
  const elapsedRef = useRef(0);

  const endpoints = useMemo(() => {
    if (!latestMemo) return null;
    const fromId = resolveAgentIdByLabel(latestMemo.fromAgent);
    const toId = resolveAgentIdByLabel(latestMemo.toAgent);
    if (!fromId || !toId || fromId === toId) return null;
    const fromSpot = WORK_SPOTS[fromId];
    const toSpot = WORK_SPOTS[toId];
    if (!fromSpot || !toSpot) return null;
    return {
      start: new THREE.Vector3(
        fromSpot.position[0],
        fromSpot.position[1] + 1.4,
        fromSpot.position[2]
      ),
      end: new THREE.Vector3(
        toSpot.position[0],
        toSpot.position[1] + 1.4,
        toSpot.position[2]
      ),
    };
  }, [latestMemo]);

  useFrame((_, delta) => {
    if (!pulseRef.current || !endpoints) return;
    elapsedRef.current += delta;
    const t = (elapsedRef.current * 0.65) % 1;
    pulseRef.current.position.lerpVectors(endpoints.start, endpoints.end, t);
    pulseRef.current.position.y += Math.sin(t * Math.PI) * 1.25;
  });

  if (!endpoints) return null;

  return (
    <mesh ref={pulseRef}>
      <sphereGeometry args={[0.17, 16, 16]} />
      <meshStandardMaterial
        color="#38bdf8"
        emissive="#0ea5e9"
        emissiveIntensity={2.4}
      />
    </mesh>
  );
}

function PottedPlant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]} castShadow>
        <cylinderGeometry args={[0.16, 0.12, 0.32, 10]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.44, 0]} castShadow>
        <sphereGeometry args={[0.24, 12, 12]} />
        <meshStandardMaterial color="#16a34a" roughness={0.6} />
      </mesh>
      <mesh position={[0.07, 0.62, 0.03]} castShadow>
        <sphereGeometry args={[0.16, 10, 10]} />
        <meshStandardMaterial color="#22c55e" roughness={0.6} />
      </mesh>
    </group>
  );
}

function WaterDispenser({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[0.32, 0.84, 0.32]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.36, 10]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.72} roughness={0.15} />
      </mesh>
    </group>
  );
}

function PlushSofa({
  position,
  rotationY = 0,
  color = "#334155",
  width = 2.65,
}: {
  position: [number, number, number];
  rotationY?: number;
  color?: string;
  width?: number;
}) {
  const armOffset = width / 2 - 0.1;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Seat base */}
      <RoundedBox args={[width, 0.36, 0.78]} radius={0.06} position={[0, 0.22, 0]} castShadow>
        <meshStandardMaterial color={color} roughness={0.65} />
      </RoundedBox>
      {/* Backrest (at -Z local so sitting facing +Z or +Z facing -Z matches rotationY=PI) */}
      <RoundedBox args={[width, 0.45, 0.18]} radius={0.05} position={[0, 0.52, -0.3]} castShadow>
        <meshStandardMaterial color={color} roughness={0.65} />
      </RoundedBox>
      {/* Armrests */}
      <RoundedBox args={[0.16, 0.35, 0.78]} radius={0.04} position={[-armOffset, 0.4, 0]}>
        <meshStandardMaterial color={color} roughness={0.65} />
      </RoundedBox>
      <RoundedBox args={[0.16, 0.35, 0.78]} radius={0.04} position={[armOffset, 0.4, 0]}>
        <meshStandardMaterial color={color} roughness={0.65} />
      </RoundedBox>
    </group>
  );
}

function OfficeChairMesh({
  position,
  rotationY = 0,
}: {
  position: [number, number, number];
  rotationY?: number;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.4, 0]} castShadow>
        <boxGeometry args={[0.42, 0.06, 0.4]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0, 0.66, -0.18]} castShadow>
        <boxGeometry args={[0.38, 0.44, 0.06]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0, 0.2, 0]}>
        <cylinderGeometry args={[0.03, 0.03, 0.4, 8]} />
        <meshStandardMaterial color="#475569" />
      </mesh>
    </group>
  );
}

function BarStoolMesh({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.2, 0.06, 14]} />
        <meshStandardMaterial color="#d97706" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.21, 0]}>
        <cylinderGeometry args={[0.03, 0.05, 0.42, 10]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
    </group>
  );
}

interface MotionAnimInput {
  sitBlend: number;
  isWalking: boolean;
  stridePhase: number;
  prop: HeldPropKind;
  watchTv: boolean;
  pingPongLive: boolean;
  coding: boolean;
}

const HumanAvatar = memo(function HumanAvatar({
  agent,
  statusColor,
}: {
  agent: AgentRecord;
  statusColor: string;
}) {
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Group>(null);
  const rightArmRef = useRef<THREE.Group>(null);
  const leftThighRef = useRef<THREE.Group>(null);
  const rightThighRef = useRef<THREE.Group>(null);
  const leftShinRef = useRef<THREE.Group>(null);
  const rightShinRef = useRef<THREE.Group>(null);
  const bodyRootRef = useRef<THREE.Group>(null);
  const tabletPropRef = useRef<THREE.Group>(null);
  const coffeePropRef = useRef<THREE.Group>(null);
  const foodPropRef = useRef<THREE.Group>(null);
  const paddlePropRef = useRef<THREE.Group>(null);
  const micPropRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  const isFemale = agent.gender === "female";
  const torsoW = isFemale ? 0.3 : 0.35;
  const hairColor = "#1f1b18";

  useFrame((_, delta) => {
    tRef.current += delta;
    const t = tRef.current;
    const parentMotion = bodyRootRef.current?.parent?.userData?.motion as
      | MotionAnimInput
      | undefined;
    const motion: MotionAnimInput = parentMotion ?? {
      sitBlend: 1,
      isWalking: false,
      stridePhase: 0,
      prop: "none",
      watchTv: false,
      pingPongLive: false,
      coding: false,
    };

    const sit = motion.sitBlend;
    const showProps = !motion.isWalking && motion.sitBlend !== undefined;

    if (tabletPropRef.current) {
      tabletPropRef.current.visible = showProps && motion.prop === "tablet";
    }
    if (coffeePropRef.current) {
      coffeePropRef.current.visible = showProps && motion.prop === "coffee";
    }
    if (foodPropRef.current) {
      foodPropRef.current.visible = showProps && motion.prop === "food";
    }
    if (paddlePropRef.current) {
      paddlePropRef.current.visible = showProps && motion.prop === "paddle";
    }
    if (micPropRef.current) {
      micPropRef.current.visible = showProps && motion.prop === "mic";
    }

    if (bodyRootRef.current) {
      const walkBob = motion.isWalking
        ? Math.abs(Math.sin(motion.stridePhase)) * 0.03
        : 0;
      const danceBounce =
        !motion.isWalking && (motion.prop === "dance" || motion.prop === "mic")
          ? Math.abs(Math.sin(t * 4.5)) * 0.045
          : 0;
      bodyRootRef.current.position.y =
        THREE.MathUtils.lerp(0.56, 0.45, sit) + walkBob + danceBounce;
      bodyRootRef.current.position.z = THREE.MathUtils.lerp(0, -0.04, sit);
      bodyRootRef.current.rotation.z =
        !motion.isWalking && (motion.prop === "dance" || motion.prop === "mic")
          ? Math.sin(t * 4.2) * (motion.prop === "dance" ? 0.12 : 0.07)
          : 0;
    }

    if (motion.isWalking) {
      const s = motion.stridePhase;
      const swing = Math.sin(s) * 0.55;
      if (leftThighRef.current && rightThighRef.current) {
        leftThighRef.current.rotation.x = swing;
        rightThighRef.current.rotation.x = -swing;
      }
      if (leftShinRef.current && rightShinRef.current) {
        leftShinRef.current.rotation.x = Math.max(0, -Math.sin(s) * 0.5);
        rightShinRef.current.rotation.x = Math.max(0, Math.sin(s) * 0.5);
      }
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -swing * 0.65;
        rightArmRef.current.rotation.x = swing * 0.65;
      }
      if (headRef.current) {
        headRef.current.rotation.x = 0;
        headRef.current.rotation.y = Math.sin(t * 1.4) * 0.05;
      }
    } else {
      const hipBend = -sit * (Math.PI / 2);
      const kneeBend = sit * (Math.PI / 2);
      if (leftThighRef.current && rightThighRef.current) {
        leftThighRef.current.rotation.x = hipBend;
        rightThighRef.current.rotation.x = hipBend;
      }
      if (leftShinRef.current && rightShinRef.current) {
        leftShinRef.current.rotation.x = kneeBend;
        rightShinRef.current.rotation.x = kneeBend;
      }

      if (agent.status === "WORKING" || motion.coding) {
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.x = -0.95 + Math.sin(t * 9) * 0.14;
          rightArmRef.current.rotation.x = -0.95 + Math.cos(t * 9) * 0.14;
        }
        if (headRef.current) {
          headRef.current.rotation.y = Math.sin(t * 1.8) * 0.08;
          headRef.current.rotation.x = 0.06;
        }
      } else if (motion.prop === "mic") {
        // Singing into handheld mic & swaying head rhythmically!
        if (rightArmRef.current) {
          rightArmRef.current.rotation.x = -1.28 + Math.sin(t * 3.4) * 0.1;
        }
        if (leftArmRef.current) {
          leftArmRef.current.rotation.x = -0.45 + Math.sin(t * 4.5) * 0.3;
        }
        if (headRef.current) {
          headRef.current.rotation.y = Math.sin(t * 3.1) * 0.24;
          headRef.current.rotation.x = -0.08 + Math.sin(t * 2.2) * 0.08;
        }
      } else if (motion.prop === "dance") {
        // Real-life dancing (joget): raised rhythmic arms + grooving head!
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.x = -1.35 + Math.sin(t * 5.0) * 0.55;
          rightArmRef.current.rotation.x = -1.35 + Math.cos(t * 5.0) * 0.55;
        }
        if (headRef.current) {
          headRef.current.rotation.y = Math.sin(t * 4.2) * 0.3;
          headRef.current.rotation.x = Math.sin(t * 8.4) * 0.08;
        }
      } else if (motion.prop === "tablet") {
        // Looking down at handheld glowing tablet while tapping
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.x = -0.82;
          rightArmRef.current.rotation.x = -0.92 + Math.sin(t * 4.2) * 0.08;
        }
        if (headRef.current) {
          headRef.current.rotation.x = 0.28 + Math.sin(t * 1.5) * 0.03;
          headRef.current.rotation.y = Math.sin(t * 1.2) * 0.08;
        }
      } else if (motion.prop === "paddle") {
        // ONLY swing paddle when BOTH sides have real players at the table; otherwise hold calmly at rest
        if (motion.pingPongLive) {
          if (rightArmRef.current) {
            rightArmRef.current.rotation.x = -0.88 + Math.sin(t * 5.2) * 0.42;
          }
          if (headRef.current) {
            headRef.current.rotation.y = Math.sin(t * 2.6) * 0.18;
            headRef.current.rotation.x = 0.08;
          }
        } else {
          if (rightArmRef.current) rightArmRef.current.rotation.x = -0.28;
          if (headRef.current) {
            headRef.current.rotation.y = Math.sin(t * 0.9) * 0.12;
            headRef.current.rotation.x = 0.04;
          }
        }
        if (leftArmRef.current) leftArmRef.current.rotation.x = -0.3;
      } else if (motion.prop === "coffee" || agent.activity === "Ngopi") {
        // Sipping coffee & turning to converse with friends (or watch TV)
        if (rightArmRef.current) {
          rightArmRef.current.rotation.x = -0.78 + Math.sin(t * 1.7) * 0.24;
        }
        if (leftArmRef.current) leftArmRef.current.rotation.x = -0.32;
        if (headRef.current) {
          headRef.current.rotation.x = motion.watchTv ? -0.14 : 0;
          headRef.current.rotation.y = Math.sin(t * 1.9) * 0.22;
        }
      } else if (motion.prop === "food" || agent.activity === "Makan") {
        // Holding tray/meal while eating & looking up at the TV Display
        if (leftArmRef.current) leftArmRef.current.rotation.x = -0.76;
        if (rightArmRef.current) {
          rightArmRef.current.rotation.x = -0.82 + Math.sin(t * 2.2) * 0.25;
        }
        if (headRef.current) {
          headRef.current.rotation.x = motion.watchTv ? -0.18 : 0.08;
          headRef.current.rotation.y = Math.sin(t * 1.4) * 0.16;
        }
      } else if (agent.activity === "Istirahat") {
        if (headRef.current) {
          headRef.current.rotation.x = motion.watchTv
            ? -0.14 + Math.sin(t * 0.8) * 0.04
            : 0.25 + Math.sin(t * 1.0) * 0.08;
        }
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.x = -0.35;
          rightArmRef.current.rotation.x = -0.35;
        }
      } else if (agent.activity === "Ngobrol") {
        if (headRef.current) {
          headRef.current.rotation.y = Math.sin(t * 2.4) * 0.26;
          headRef.current.rotation.x = 0;
        }
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.x = -0.35 + Math.sin(t * 2.2) * 0.15;
          rightArmRef.current.rotation.x = -0.45 + Math.cos(t * 2.2) * 0.18;
        }
      } else {
        if (leftArmRef.current && rightArmRef.current) {
          leftArmRef.current.rotation.x = -0.25;
          rightArmRef.current.rotation.x = -0.25;
        }
      }
    }
  });

  return (
    <group ref={bodyRootRef} position={[0, 0.56, 0]}>
      <group ref={leftThighRef} position={[-0.09, 0.06, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <boxGeometry args={[0.105, 0.28, 0.12]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <group ref={leftShinRef} position={[0, -0.28, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <boxGeometry args={[0.095, 0.28, 0.11]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>
      </group>

      <group ref={rightThighRef} position={[0.09, 0.06, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <boxGeometry args={[0.105, 0.28, 0.12]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <group ref={rightShinRef} position={[0, -0.28, 0]}>
          <mesh position={[0, -0.14, 0]} castShadow>
            <boxGeometry args={[0.095, 0.28, 0.11]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </group>
      </group>

      <RoundedBox
        args={[torsoW, 0.42, 0.21]}
        radius={0.05}
        position={[0, 0.27, 0]}
        castShadow
      >
        <meshStandardMaterial color={agent.shirtColor} roughness={0.5} />
      </RoundedBox>

      {agent.hasIdCard && (
        <group position={[0, 0.32, 0.11]}>
          <mesh position={[-0.05, 0.08, 0]} rotation={[0, 0, -0.3]}>
            <boxGeometry args={[0.025, 0.18, 0.015]} />
            <meshStandardMaterial color="#0284c7" />
          </mesh>
          <mesh position={[0.05, 0.08, 0]} rotation={[0, 0, 0.3]}>
            <boxGeometry args={[0.025, 0.18, 0.015]} />
            <meshStandardMaterial color="#0284c7" />
          </mesh>
          <mesh position={[0, -0.02, 0.01]}>
            <boxGeometry args={[0.09, 0.11, 0.015]} />
            <meshStandardMaterial color="#f8fafc" />
          </mesh>
          <mesh position={[0, 0.015, 0.018]}>
            <boxGeometry args={[0.07, 0.025, 0.01]} />
            <meshStandardMaterial color="#0ea5e9" />
          </mesh>
        </group>
      )}

      <group ref={leftArmRef} position={[-(torsoW / 2 + 0.05), 0.44, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <boxGeometry args={[0.085, 0.3, 0.085]} />
          <meshStandardMaterial color={agent.shirtColor} roughness={0.5} />
        </mesh>
        {/* Tray / Bowl when Eating */}
        <group ref={foodPropRef} position={[0.08, -0.28, 0.12]} visible={false}>
          <mesh>
            <cylinderGeometry args={[0.11, 0.09, 0.03, 12]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.35} />
          </mesh>
          <mesh position={[0, 0.025, 0]}>
            <sphereGeometry args={[0.055, 8, 8]} />
            <meshStandardMaterial color="#f59e0b" roughness={0.6} />
          </mesh>
        </group>
      </group>
      <group ref={rightArmRef} position={[torsoW / 2 + 0.05, 0.44, 0]}>
        <mesh position={[0, -0.14, 0]} castShadow>
          <boxGeometry args={[0.085, 0.3, 0.085]} />
          <meshStandardMaterial color={agent.shirtColor} roughness={0.5} />
        </mesh>
        {/* Glowing Tablet Prop */}
        <group
          ref={tabletPropRef}
          position={[-0.14, -0.28, 0.14]}
          rotation={[-0.55, 0, 0]}
          visible={false}
        >
          <RoundedBox args={[0.24, 0.17, 0.016]} radius={0.01}>
            <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.3} />
          </RoundedBox>
          <mesh position={[0, 0, 0.01]}>
            <planeGeometry args={[0.2, 0.13]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#0ea5e9"
              emissiveIntensity={1.0}
            />
          </mesh>
        </group>
        {/* Coffee Mug Prop */}
        <group ref={coffeePropRef} position={[0, -0.28, 0.08]} visible={false}>
          <mesh>
            <cylinderGeometry args={[0.042, 0.036, 0.095, 10]} />
            <meshStandardMaterial color="#f8fafc" roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.048, 0]}>
            <cylinderGeometry args={[0.036, 0.036, 0.01, 10]} />
            <meshStandardMaterial color="#451a03" />
          </mesh>
        </group>
        {/* Pingpong Paddle Prop */}
        <group
          ref={paddlePropRef}
          position={[0, -0.29, 0.09]}
          rotation={[0.4, 0, 0]}
          visible={false}
        >
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.016, 0.016, 0.09, 8]} />
            <meshStandardMaterial color="#d97706" />
          </mesh>
          <mesh position={[0, 0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.015, 14]} />
            <meshStandardMaterial color="#ef4444" />
          </mesh>
        </group>
        {/* Glowing Karaoke Microphone Prop */}
        <group
          ref={micPropRef}
          position={[-0.08, -0.28, 0.12]}
          rotation={[-0.35, 0, 0]}
          visible={false}
        >
          <mesh>
            <cylinderGeometry args={[0.018, 0.014, 0.14, 8]} />
            <meshStandardMaterial color="#1e293b" metalness={0.6} />
          </mesh>
          <mesh position={[0, 0.09, 0]}>
            <sphereGeometry args={[0.035, 10, 10]} />
            <meshStandardMaterial
              color="#e879f9"
              emissive="#c026d3"
              emissiveIntensity={0.8}
            />
          </mesh>
        </group>
      </group>

      <group ref={headRef} position={[0, 0.64, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.16, 14, 14]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.5} />
        </mesh>

        {agent.hairStyle === "hijab" && (
          <group>
            <mesh position={[0, 0.02, -0.02]}>
              <sphereGeometry args={[0.18, 14, 14]} />
              <meshStandardMaterial color={agent.shirtColor} roughness={0.55} />
            </mesh>
            <mesh position={[0, -0.1, 0.02]}>
              <cylinderGeometry args={[0.16, 0.19, 0.16, 12]} />
              <meshStandardMaterial color={agent.shirtColor} roughness={0.55} />
            </mesh>
          </group>
        )}

        {agent.hairStyle === "short" && (
          <mesh position={[0, 0.07, -0.03]}>
            <sphereGeometry args={[0.17, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
            <meshStandardMaterial color={hairColor} roughness={0.65} />
          </mesh>
        )}

        {agent.hairStyle === "ponytail" && (
          <group>
            <mesh position={[0, 0.07, -0.02]}>
              <sphereGeometry args={[0.17, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.04, -0.18]}>
              <sphereGeometry args={[0.055, 8, 8]} />
              <meshStandardMaterial color="#f43f5e" />
            </mesh>
            <mesh position={[0, -0.07, -0.22]} rotation={[0.45, 0, 0]}>
              <capsuleGeometry args={[0.048, 0.18, 4, 8]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
          </group>
        )}

        {agent.hairStyle === "bun" && (
          <group>
            <mesh position={[0, 0.07, -0.02]}>
              <sphereGeometry args={[0.17, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
            <mesh position={[0, 0.19, -0.08]}>
              <sphereGeometry args={[0.075, 10, 10]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
          </group>
        )}

        {agent.hairStyle === "long" && (
          <group>
            <mesh position={[0, 0.07, -0.02]}>
              <sphereGeometry args={[0.172, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.65]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
            <mesh position={[0, -0.09, -0.11]}>
              <boxGeometry args={[0.28, 0.3, 0.12]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
          </group>
        )}

        {agent.hasGlasses && (
          <group position={[0, 0.02, 0.155]}>
            <mesh position={[-0.055, 0, 0]}>
              <boxGeometry args={[0.075, 0.048, 0.02]} />
              <meshStandardMaterial color="#0f172a" metalness={0.5} />
            </mesh>
            <mesh position={[0.055, 0, 0]}>
              <boxGeometry args={[0.075, 0.048, 0.02]} />
              <meshStandardMaterial color="#0f172a" metalness={0.5} />
            </mesh>
            <mesh position={[0, 0.005, 0]}>
              <boxGeometry args={[0.04, 0.015, 0.018]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <mesh position={[-0.055, 0, 0.008]}>
              <planeGeometry args={[0.055, 0.032]} />
              <meshStandardMaterial
                color="#bae6fd"
                emissive="#38bdf8"
                emissiveIntensity={0.45}
              />
            </mesh>
            <mesh position={[0.055, 0, 0.008]}>
              <planeGeometry args={[0.055, 0.032]} />
              <meshStandardMaterial
                color="#bae6fd"
                emissive="#38bdf8"
                emissiveIntensity={0.45}
              />
            </mesh>
          </group>
        )}

        {agent.accessory === "headset" && (
          <group>
            <mesh position={[0, 0.06, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[0.175, 0.018, 8, 16, Math.PI]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <mesh position={[-0.17, 0.01, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 0.035, 10]} />
              <meshStandardMaterial color="#38bdf8" />
            </mesh>
            <mesh position={[0.17, 0.01, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 0.035, 10]} />
              <meshStandardMaterial color="#38bdf8" />
            </mesh>
          </group>
        )}

        {agent.accessory === "cap" && (
          <group position={[0, 0.12, 0.02]}>
            <mesh>
              <sphereGeometry args={[0.165, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 0.01, 0.16]} rotation={[0.12, 0, 0]}>
              <boxGeometry args={[0.2, 0.022, 0.15]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
          </group>
        )}

        {!agent.hasGlasses && (
          <mesh position={[0, 0.02, 0.155]}>
            <boxGeometry args={[0.12, 0.025, 0.02]} />
            <meshStandardMaterial
              color={statusColor}
              emissive={statusColor}
              emissiveIntensity={0.9}
            />
          </mesh>
        )}
      </group>
    </group>
  );
});

const WorkstationFurniture = memo(function WorkstationFurniture({
  spot,
  isLit,
  activeScreenTex,
  offScreenTex,
  isPublisher,
  isLocked,
}: {
  spot: WorkSpot;
  isLit: boolean;
  activeScreenTex: THREE.CanvasTexture;
  offScreenTex: THREE.CanvasTexture;
  isPublisher: boolean;
  isLocked: boolean;
}) {
  const lockRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  useFrame((_, delta) => {
    tRef.current += delta;
    if (lockRef.current) {
      lockRef.current.rotation.y = tRef.current * 0.9;
      lockRef.current.position.y = 1.65 + Math.sin(tRef.current * 2) * 0.05;
    }
  });

  if (spot.pose !== "desk") return null;

  const screenTex = isLit ? activeScreenTex : offScreenTex;

  return (
    <group position={spot.position} rotation={[0, spot.rotationY, 0]}>
      <RoundedBox
        args={[1.38, 0.07, 0.68]}
        radius={0.02}
        position={[0, 0.68, 0.56]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#f8fafc" roughness={0.35} />
      </RoundedBox>
      {[
        [-0.6, 0.34, 0.28],
        [0.6, 0.34, 0.28],
        [-0.6, 0.34, 0.82],
        [0.6, 0.34, 0.82],
      ].map((p, idx) => (
        <mesh key={idx} position={p as [number, number, number]}>
          <boxGeometry args={[0.055, 0.68, 0.055]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
      ))}
      <mesh position={[0, 0.72, 0.44]}>
        <boxGeometry args={[0.42, 0.02, 0.16]} />
        <meshStandardMaterial color={isLit ? "#334155" : "#0f172a"} />
      </mesh>
      <group position={[0, 0.96, 0.74]}>
        <mesh castShadow>
          <boxGeometry args={[0.74, 0.42, 0.04]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0, 0, -0.024]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.66, 0.35]} />
          <meshStandardMaterial
            map={screenTex}
            emissive="#38bdf8"
            emissiveMap={screenTex}
            emissiveIntensity={isLit ? 1.35 : 0}
            roughness={0.2}
          />
        </mesh>
      </group>

      <OfficeChairMesh position={[0, 0, 0]} />

      {isPublisher && (
        <group ref={lockRef} position={[0, 1.65, 0.58]}>
          <mesh>
            <boxGeometry args={[0.28, 0.22, 0.14]} />
            <meshStandardMaterial
              color={isLocked ? "#ef4444" : "#10b981"}
              emissive={isLocked ? "#b91c1c" : "#059669"}
              emissiveIntensity={1.0}
            />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <torusGeometry args={[0.09, 0.026, 8, 18, Math.PI]} />
            <meshStandardMaterial
              color={isLocked ? "#fca5a5" : "#a7f3d0"}
              metalness={0.7}
            />
          </mesh>
        </group>
      )}
    </group>
  );
});

type RoamPhase =
  | "AT_SPOT"
  | "STANDING_UP"
  | "WALKING"
  | "WAITING_LIFT"
  | "ON_LIFT"
  | "EXITING_LIFT"
  | "SITTING_DOWN";

interface WaypointStep {
  pos: THREE.Vector3;
  kind: "walk" | "board_lift";
}

interface QueuedDestination {
  pos: [number, number, number];
  floor: number;
  rotY: number;
  pose: "desk" | "standing" | "lounge";
  prop: HeldPropKind;
  watchTv: boolean;
}

interface RoamState {
  pos: THREE.Vector3;
  rotY: number;
  currentFloor: number;
  phase: RoamPhase;
  waypoints: WaypointStep[];
  finalPos: THREE.Vector3;
  finalFloor: number;
  finalRotY: number;
  finalPose: "desk" | "standing" | "lounge";
  finalProp: HeldPropKind;
  finalWatchTv: boolean;
  sitBlend: number;
  stridePhase: number;
  nextChangeAt: number;
  hasPendingMove: boolean;
  stuckTicks?: number;
  waitSlotIdx?: number;
  queuedMove?: QueuedDestination;
}

const SCRATCH_TARGET = new THREE.Vector3();

// Physical safety check: elevator shaft glass box spans x in [-0.92, 0.92], z in [0.68, 2.52] (padded to keep avatars clear of glass)
function isInsideLiftShaftBox(x: number, z: number): boolean {
  return Math.abs(x) < 1.18 && z > 0.5 && z < 2.72;
}

interface ObstacleBox {
  floor: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// Exact AABBs for every desk tabletop and room table across all 3 floors (margin 0.2m)
const FLOOR_OBSTACLES: ObstacleBox[] = (() => {
  const boxes: ObstacleBox[] = [];
  const floorBySpotId = (id: string): number => {
    if (
      id.startsWith("ceo") ||
      id.startsWith("creative") ||
      id.startsWith("strategy") ||
      id.startsWith("audio") ||
      id.startsWith("game")
    ) {
      return 3;
    }
    if (
      id.startsWith("video-editor") ||
      id.startsWith("motion") ||
      id.startsWith("lounge-coffee") ||
      id.startsWith("pantry-eat")
    ) {
      return 2;
    }
    return 1;
  };

  for (const [id, spot] of Object.entries(WORK_SPOTS)) {
    if (spot.pose !== "desk") continue;
    const fl = floorBySpotId(id);
    // Desk tabletop box (0.56m in front of chair)
    const cx = spot.position[0] + Math.sin(spot.rotationY) * 0.56;
    const cz = spot.position[2] + Math.cos(spot.rotationY) * 0.56;
    const facingX = Math.abs(Math.sin(spot.rotationY)) > 0.5;
    const halfX = facingX ? 0.54 : 0.88;
    const halfZ = facingX ? 0.88 : 0.54;
    boxes.push({
      floor: fl,
      minX: cx - halfX,
      maxX: cx + halfX,
      minZ: cz - halfZ,
      maxZ: cz + halfZ,
    });
    // Desk office chair obstacle around spot.position so others don't clip through chairs!
    boxes.push({
      floor: fl,
      minX: spot.position[0] - 0.42,
      maxX: spot.position[0] + 0.42,
      minZ: spot.position[2] - 0.42,
      maxZ: spot.position[2] + 0.42,
    });
  }

  // Bar stools (L2) and Dining Chairs (L2)
  for (const bx of [-5.05, -4.35, -3.65, -2.95]) {
    boxes.push({ floor: 2, minX: bx - 0.34, maxX: bx + 0.34, minZ: 4.65, maxZ: 5.35 });
  }
  for (const dx of [3.8, 4.65, 5.5]) {
    boxes.push({ floor: 2, minX: dx - 0.36, maxX: dx + 0.36, minZ: 4.2, maxZ: 4.88 });
    boxes.push({ floor: 2, minX: dx - 0.36, maxX: dx + 0.36, minZ: 5.5, maxZ: 6.22 });
  }

  // Static tables, counters, sofas, speakers, arcade & dispensers
  boxes.push(
    // L3 Pingpong table [-6.4, -2.1]
    { floor: 3, minX: -7.25, maxX: -5.55, minZ: -2.75, maxZ: -1.45 },
    // L3 Arcade cabinets
    { floor: 3, minX: -7.95, maxX: -6.25, minZ: -6.25, maxZ: -5.35 },
    // L3 Gaming sofa [-6.65, 0.35] (3-seater width 2.65)
    { floor: 3, minX: -8.05, maxX: -5.25, minZ: -0.1, maxZ: 0.85 },
    // L3 Karaoke speakers + mic stand + sofa [4.95, -3.25]
    { floor: 3, minX: 2.75, maxX: 3.55, minZ: -6.5, maxZ: -5.8 },
    { floor: 3, minX: 6.35, maxX: 7.15, minZ: -6.5, maxZ: -5.8 },
    { floor: 3, minX: 4.15, maxX: 4.65, minZ: -5.55, maxZ: -5.0 },
    { floor: 3, minX: 3.5, maxX: 6.4, minZ: -3.76, maxZ: -2.74 },
    // L3 Front-right sofa [4.65, 5.1]
    { floor: 3, minX: 3.2, maxX: 6.1, minZ: 4.62, maxZ: 5.6 },
    // L2 Coffee counter [-4.0, 5.85]
    { floor: 2, minX: -5.6, maxX: -2.4, minZ: 5.38, maxZ: 6.32 },
    // L2 Coffee sofa [-6.85, 5.1]
    { floor: 2, minX: -8.05, maxX: -5.65, minZ: 4.62, maxZ: 5.6 },
    // L2 Dining table [4.65, 5.2]
    { floor: 2, minX: 3.15, maxX: 6.15, minZ: 4.7, maxZ: 5.7 },
    // L1 Reception desk [-5.2, 6.0]
    { floor: 1, minX: -6.38, maxX: -4.02, minZ: 5.55, maxZ: 6.45 },
    // L1 Front-right sofa [4.65, 5.1]
    { floor: 1, minX: 3.2, maxX: 6.1, minZ: 4.62, maxZ: 5.6 }
  );

  // Water dispensers on floors 1, 2, 3 ([-2.9, y, 4.6])
  for (const fl of [1, 2, 3]) {
    boxes.push({ floor: fl, minX: -3.25, maxX: -2.55, minZ: 4.25, maxZ: 4.95 });
  }

  return boxes;
})();

// Physical core furniture push-out only when deeply inside an obstacle core (A* already avoids all edges cleanly)
function resolveFloorObstacles(
  floor: number,
  pos: THREE.Vector3,
  destPos: THREE.Vector3
) {
  if (Math.hypot(pos.x - destPos.x, pos.z - destPos.z) < 0.82) return;
  for (const box of FLOOR_OBSTACLES) {
    if (box.floor !== floor) continue;
    const minX = box.minX + 0.14;
    const maxX = box.maxX - 0.14;
    const minZ = box.minZ + 0.14;
    const maxZ = box.maxZ - 0.14;
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const dLeft = Math.abs(pos.x - minX);
      const dRight = Math.abs(maxX - pos.x);
      const dTop = Math.abs(pos.z - minZ);
      const dBottom = Math.abs(maxZ - pos.z);
      const minD = Math.min(dLeft, dRight, dTop, dBottom);
      if (minD === dLeft) pos.x = minX - 0.02;
      else if (minD === dRight) pos.x = maxX + 0.02;
      else if (minD === dTop) pos.z = minZ - 0.02;
      else pos.z = maxZ + 0.02;
    }
  }
}

// High-precision 0.25m 2D A* navmap per floor: wide central corridor (x in [-2.4..2.4]) with 1.48m aisles beside the lift!
const GRID_STEP = 0.25;
const GRID_MIN_X = -8.75;
const GRID_MIN_Z = -6.25;
const GRID_W = 71; // [-8.75 .. +8.75]
const GRID_H = 51; // [-6.25 .. +6.25]

const FLOOR_NAVMAPS: Record<
  number,
  { walls: Uint8Array; furniture: Uint8Array }
> = (() => {
  const result: Record<number, { walls: Uint8Array; furniture: Uint8Array }> = {};
  for (const fl of [1, 2, 3]) {
    const walls = new Uint8Array(GRID_W * GRID_H);
    const furniture = new Uint8Array(GRID_W * GRID_H);
    const doors = ROOM_DOORS.filter((d) => d.floor === fl);

    for (let gz = 0; gz < GRID_H; gz++) {
      const z = GRID_MIN_Z + gz * GRID_STEP;
      for (let gx = 0; gx < GRID_W; gx++) {
        const x = GRID_MIN_X + gx * GRID_STEP;
        const idx = gz * GRID_W + gx;

        // 1. Central elevator shaft box (x in [-1.16..1.16], z in [0.48..2.7]): leaves spacious side aisles & keeps shoulders off glass!
        if (Math.abs(x) <= 1.16 && z >= 0.48 && z <= 2.7) {
          walls[idx] = 1;
          continue;
        }
        // 2. Corridor glass partitions at x = ±2.4 (z <= 3.7), open ONLY at exact room doorways
        if ((Math.abs(x + 2.4) <= 0.18 || Math.abs(x - 2.4) <= 0.18) && z <= 3.72) {
          const side = x < 0 ? "left" : "right";
          const inDoorway = doors.some(
            (d) => d.side === side && Math.abs(z - d.z) <= 0.52
          );
          if (!inDoorway) {
            walls[idx] = 1;
            continue;
          }
        }
        // 3. Front balcony glass dividers at z = 3.7 (open corridor mouth |x| <= 2.22)
        if (Math.abs(z - 3.7) <= 0.18 && Math.abs(x) > 2.22) {
          walls[idx] = 1;
          continue;
        }
        // 4. L3 CEO Privacy box & Karaoke glass divider
        if (fl === 3) {
          if (x >= -5.18 && x <= -4.92 && z <= -0.5) {
            walls[idx] = 1;
            continue;
          }
          if (Math.abs(z + 0.65) <= 0.18 && x >= -5.18 && x <= -2.22) {
            walls[idx] = 1;
            continue;
          }
          if (Math.abs(z + 2.1) <= 0.18 && x >= 2.22) {
            walls[idx] = 1;
            continue;
          }
        }

        // 5. All chairs, bar stools, dining chairs, sofas, desks, tables, speakers & dispensers
        for (const box of FLOOR_OBSTACLES) {
          if (box.floor !== fl) continue;
          if (
            x >= box.minX - 0.06 &&
            x <= box.maxX + 0.06 &&
            z >= box.minZ - 0.06 &&
            z <= box.maxZ + 0.06
          ) {
            furniture[idx] = 1;
            break;
          }
        }
      }
    }
    result[fl] = { walls, furniture };
  }
  return result;
})();

function findObstacleFreeFloorPath(
  floor: number,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): THREE.Vector3[] {
  const nav = FLOOR_NAVMAPS[floor];
  if (!nav) return [new THREE.Vector3(toX, FLOOR_Y[floor], toZ)];

  const y = FLOOR_Y[floor];
  const clampX = (gx: number) => Math.max(0, Math.min(GRID_W - 1, gx));
  const clampZ = (gz: number) => Math.max(0, Math.min(GRID_H - 1, gz));
  const rawSx = clampX(Math.round((fromX - GRID_MIN_X) / GRID_STEP));
  const rawSz = clampZ(Math.round((fromZ - GRID_MIN_Z) / GRID_STEP));
  const rawTx = clampX(Math.round((toX - GRID_MIN_X) / GRID_STEP));
  const rawTz = clampZ(Math.round((toZ - GRID_MIN_Z) / GRID_STEP));

  const isBlocked = (gx: number, gz: number): boolean => {
    const idx = gz * GRID_W + gx;
    // Walls & elevator shaft glass are NEVER bypassed
    if (nav.walls[idx]) return true;
    if (!nav.furniture[idx]) return false;
    const wx = GRID_MIN_X + gx * GRID_STEP;
    const wz = GRID_MIN_Z + gz * GRID_STEP;
    // Only allow stepping straight out of start seat OR into target seat
    if (Math.hypot(wx - fromX, wz - fromZ) < 0.62) return false;
    if (Math.hypot(wx - toX, wz - toZ) < 0.68) return false;
    return true;
  };

  const snapOpen = (rx: number, rz: number): [number, number] => {
    if (!isBlocked(rx, rz)) return [rx, rz];
    for (let rad = 1; rad <= 10; rad++) {
      let best: [number, number] | null = null;
      let bestDist = 1e9;
      for (let dz = -rad; dz <= rad; dz++) {
        for (let dx = -rad; dx <= rad; dx++) {
          const cx = clampX(rx + dx);
          const cz = clampZ(rz + dz);
          if (!isBlocked(cx, cz)) {
            const d = dx * dx + dz * dz;
            if (d < bestDist) {
              bestDist = d;
              best = [cx, cz];
            }
          }
        }
      }
      if (best) return best;
    }
    return [rx, rz];
  };

  const [sx, sz] = snapOpen(rawSx, rawSz);
  const [tx, tz] = snapOpen(rawTx, rawTz);

  const total = GRID_W * GRID_H;
  const gScore = new Float32Array(total).fill(1e9);
  const fScore = new Float32Array(total).fill(1e9);
  const parent = new Int16Array(total).fill(-1);
  const closed = new Uint8Array(total);

  const startIdx = sz * GRID_W + sx;
  const goalIdx = tz * GRID_W + tx;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(tx - sx, tz - sz);
  const open: number[] = [startIdx];

  const DIRS: Array<[number, number, number]> = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let found = false;
  while (open.length > 0) {
    let bestPos = 0;
    for (let i = 1; i < open.length; i++) {
      if (fScore[open[i]] < fScore[open[bestPos]]) bestPos = i;
    }
    const cur = open[bestPos];
    open[bestPos] = open[open.length - 1];
    open.pop();

    if (cur === goalIdx) {
      found = true;
      break;
    }
    if (closed[cur]) continue;
    closed[cur] = 1;

    const cx = cur % GRID_W;
    const cz = Math.floor(cur / GRID_W);

    for (const [dx, dz, cost] of DIRS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= GRID_W || nz < 0 || nz >= GRID_H) continue;
      const nIdx = nz * GRID_W + nx;
      if (closed[nIdx] || isBlocked(nx, nz)) continue;
      if (dx !== 0 && dz !== 0 && (isBlocked(cx + dx, cz) || isBlocked(cx, cz + dz))) {
        continue;
      }
      const nextG = gScore[cur] + cost;
      if (nextG < gScore[nIdx]) {
        parent[nIdx] = cur;
        gScore[nIdx] = nextG;
        fScore[nIdx] = nextG + Math.hypot(tx - nx, tz - nz);
        open.push(nIdx);
      }
    }
  }

  // Never fall back to a wall/lift-clipping straight line: stay safely at start if unreachable
  if (!found) {
    return [];
  }

  const gridPts: Array<[number, number]> = [];
  let trace = goalIdx;
  while (trace !== -1 && trace !== startIdx) {
    gridPts.push([trace % GRID_W, Math.floor(trace / GRID_W)]);
    trace = parent[trace];
  }
  gridPts.reverse();

  // Dense line-of-sight smoothing (0.08m samples) so shortcuts never clip any glass partition, lift shaft, chair, or desk
  const hasClearLine = (
    ax: number,
    az: number,
    bx: number,
    bz: number
  ): boolean => {
    const dist = Math.hypot(bx - ax, bz - az);
    const samples = Math.max(4, Math.ceil(dist / 0.08));
    for (let s = 1; s < samples; s++) {
      const u = s / samples;
      const wx = ax + (bx - ax) * u;
      const wz = az + (bz - az) * u;
      if (Math.abs(wx) < 1.24 && wz > 0.48 && wz < 2.76) return false;
      const gx = clampX(Math.round((wx - GRID_MIN_X) / GRID_STEP));
      const gz = clampZ(Math.round((wz - GRID_MIN_Z) / GRID_STEP));
      if (isBlocked(gx, gz)) return false;
    }
    return true;
  };

  const worldPts = gridPts.map(([gx, gz], idx) =>
    idx === gridPts.length - 1
      ? new THREE.Vector3(toX, y, toZ)
      : new THREE.Vector3(GRID_MIN_X + gx * GRID_STEP, y, GRID_MIN_Z + gz * GRID_STEP)
  );

  if (worldPts.length <= 1) return worldPts;

  const smoothed: THREE.Vector3[] = [];
  let anchorX = fromX;
  let anchorZ = fromZ;
  let cursor = 0;
  while (cursor < worldPts.length) {
    let furthest = cursor;
    for (let j = worldPts.length - 1; j > cursor; j--) {
      if (hasClearLine(anchorX, anchorZ, worldPts[j].x, worldPts[j].z)) {
        furthest = j;
        break;
      }
    }
    const chosen = worldPts[furthest];
    smoothed.push(chosen);
    anchorX = chosen.x;
    anchorZ = chosen.z;
    cursor = furthest + 1;
  }

  return smoothed;
}

// Strict non-clipping path combining 2D A* obstacle-free routing & 5-person Lift transfer
function buildDoorAwarePath(
  fromPos: THREE.Vector3,
  fromFloor: number,
  toPos: THREE.Vector3,
  toFloor: number
): WaypointStep[] {
  const steps: WaypointStep[] = [];
  if (fromFloor === toFloor) {
    for (const pt of findObstacleFreeFloorPath(
      fromFloor,
      fromPos.x,
      fromPos.z,
      toPos.x,
      toPos.z
    )) {
      steps.push({ pos: pt, kind: "walk" });
    }
    return steps;
  }

  // Leg 1: Walk cleanly around furniture/walls to the front of the Lift Door on fromFloor
  const liftWaitFront = new THREE.Vector3(0, FLOOR_Y[fromFloor], 3.05);
  const leg1Pts = findObstacleFreeFloorPath(
    fromFloor,
    fromPos.x,
    fromPos.z,
    0,
    3.05
  );
  for (const pt of leg1Pts) {
    steps.push({ pos: pt, kind: "walk" });
  }
  // If starting behind/beside the lift shaft with no safe direct front approach yet, guarantee side-aisle clearance corner first
  if (steps.length === 0 && (fromPos.z < 2.8 || Math.abs(fromPos.x) > 1.2)) {
    const aisleX = fromPos.x >= 0 ? 1.55 : -1.55;
    steps.push({
      pos: new THREE.Vector3(aisleX, FLOOR_Y[fromFloor], 3.05),
      kind: "walk",
    });
  }
  if (steps.length > 0) {
    const last = steps[steps.length - 1];
    if (Math.hypot(last.pos.x - 0, last.pos.z - 3.05) < 0.3) {
      steps[steps.length - 1] = { pos: liftWaitFront, kind: "board_lift" };
    } else {
      steps.push({ pos: liftWaitFront, kind: "board_lift" });
    }
  } else {
    steps.push({ pos: liftWaitFront, kind: "board_lift" });
  }

  // Leg 2: After exiting lift at z = 3.05 on toFloor, route cleanly around all chairs/sofas/desks to target
  for (const pt of findObstacleFreeFloorPath(toFloor, 0, 3.05, toPos.x, toPos.z)) {
    steps.push({ pos: pt, kind: "walk" });
  }
  return steps;
}

const ELEVATOR_CAPACITY = 5;
const ELEVATOR_CABIN_SLOTS: Array<[number, number]> = [
  [-0.38, -0.35],
  [0.38, -0.35],
  [0.0, 0.0],
  [-0.38, 0.35],
  [0.38, 0.35],
];
const ELEVATOR_WAIT_SLOTS: Array<[number, number]> = [
  [-0.58, 2.94],
  [0.0, 2.94],
  [0.58, 2.94],
  [-0.36, 3.36],
  [0.36, 3.36],
  [-0.72, 3.76],
  [0.0, 3.76],
  [0.72, 3.76],
];

function moveToward(
  current: THREE.Vector3,
  target: THREE.Vector3,
  maxDist: number
): boolean {
  const dx = target.x - current.x;
  const dz = target.z - current.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= maxDist) {
    current.x = target.x;
    current.z = target.z;
    return true;
  }
  const ratio = maxDist / dist;
  current.x += dx * ratio;
  current.z += dz * ratio;
  return false;
}

function OfficeWorldSimulation({
  agents,
  latestMemo,
  selectedAgentId,
  highlightedActivity,
  onSelectAgent,
}: {
  agents: AgentRecord[];
  latestMemo: OfficeMemoRecord | null;
  selectedAgentId: string | null;
  highlightedActivity: AgentActivity | "ALL";
  onSelectAgent: (agent: AgentRecord) => void;
}) {
  const activeScreenTex = useMemo(() => createMonitorTexture(true), []);
  const offScreenTex = useMemo(() => createMonitorTexture(false), []);

  useEffect(() => {
    return () => {
      activeScreenTex.dispose();
      offScreenTex.dispose();
    };
  }, [activeScreenTex, offScreenTex]);

  const cabinRef = useRef<THREE.Group>(null);
  const ppBallRef = useRef<THREE.Mesh>(null);
  const ppRestPaddleLRef = useRef<THREE.Mesh>(null);
  const ppRestPaddleRRef = useRef<THREE.Mesh>(null);
  const liftDoorRefs = useRef<
    Record<number, { left: THREE.Mesh | null; right: THREE.Mesh | null }>
  >({});
  const roomDoorRefs = useRef<Record<string, THREE.Group | null>>({});
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const roamMapRef = useRef<Record<string, RoamState>>({});

  const liftStateRef = useRef<{
    status:
      | "IDLE"
      | "FETCHING"
      | "OPENING_PICKUP"
      | "BOARDING"
      | "CLOSING_PICKUP"
      | "TRAVELING"
      | "OPENING_DROPOFF"
      | "EXITING"
      | "CLOSING_DROPOFF";
    passengers: Array<{
      id: string;
      slotIdx: number;
      targetFloor: number;
      boarded: boolean;
    }>;
    cabinY: number;
    targetY: number;
    doorFloor: number;
    doorOpen: number; // 0 = closed, 1 = open
  }>({
    status: "IDLE",
    passengers: [],
    cabinY: 0.75,
    targetY: 0.75,
    doorFloor: 1,
    doorOpen: 0,
  });

  // 5-second beat clock: drives 5s thought auto-hide, conversation rotation & 20s dynamic rotation (5x lighter than 1s!)
  const [beatTick, setBeatTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBeatTick((prev) => (prev + 1) % 720);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const bubbleTick = beatTick;
  // Staggered boredom rotation: ~90 seconds (18 beats * 5s) per activity per person,
  // offset by idx * 5 so only 1-2 bored employees rotate at a time (never all at once!).
  const matchBeat = Math.floor(beatTick / 16);

  const baseAssignments = useMemo(() => {
    const occupiedKeys = new Set<string>();

    const claimSpot = (
      pool: BreakSpotDef[],
      preferredStart = 0
    ): BreakSpotDef | null => {
      for (let i = 0; i < pool.length; i++) {
        const candidate = pool[(preferredStart + i) % pool.length];
        const key = makeSpotKey(candidate.floor, candidate.position);
        if (!occupiedKeys.has(key)) {
          occupiedKeys.add(key);
          return candidate;
        }
      }
      return null;
    };

    const pickUniqueSpareSpot = (floorHint: number, seed: number): BreakSpotDef => {
      const backupPools: BreakSpotDef[] = [
        ...BREAK_SPOTS.Karaoke,
        ...BREAK_SPOTS.Ngobrol,
        ...BREAK_SPOTS.Istirahat,
        ...BREAK_SPOTS.Ngopi,
        ...BREAK_SPOTS.Jalan,
      ];
      const hit = claimSpot(backupPools, seed);
      if (hit) return hit;
      const col = seed % 2 === 0 ? -1.2 : 1.2;
      const zSlot = -3.8 + (seed % 7) * 1.15;
      const safeZ = zSlot > 0.5 && zSlot < 2.8 ? 3.2 + (seed % 3) * 0.55 : zSlot;
      const pos: [number, number, number] = [col, FLOOR_Y[floorHint] ?? 0, safeZ];
      occupiedKeys.add(makeSpotKey(floorHint, pos));
      return {
        position: pos,
        floor: floorHint,
        rotationY: col < 0 ? Math.PI / 2 : -Math.PI / 2,
        pose: "standing",
        prop: "none",
      };
    };

    const effectiveActivityById: Record<string, AgentActivity> = {};
    const personalRoundById: Record<string, number> = {};
    const ROUND_SLOTS: AgentActivity[] = [
      "Main Game", // 0: pingpong / game room
      "Main Game", // 1: pingpong / spectators
      "Kerja",     // 2: coding/working at workspace desk!
      "Kerja",     // 3: coding/working at workspace desk!
      "Karaoke",   // 4: Ruang Karaoke (sing & dance!)
      "Karaoke",   // 5: Ruang Karaoke
      "Ngopi",     // 6: L2 coffee bar storytelling
      "Makan",     // 7: L2 dining table
      "Istirahat", // 8: 3-seater sofas
      "Ngobrol",   // 9: corridor chat / lounge
    ];

    agents.forEach((agent, idx) => {
      if (agent.status !== "IDLE") {
        effectiveActivityById[agent.id] = "Kerja";
        personalRoundById[agent.id] = 0;
        return;
      }
      if (
        agent.id === "tiktok-publisher" ||
        agent.id === "ceo-orchestrator" ||
        agent.id === "lobby-admin"
      ) {
        effectiveActivityById[agent.id] = agent.activity;
        personalRoundById[agent.id] = 0;
        return;
      }
      const workSpot = WORK_SPOTS[agent.id];
      // Each individual stays ~90 seconds in their chosen spot before getting bored 1-by-1
      const personalRound = Math.floor((beatTick + idx * 5) / 18);
      personalRoundById[agent.id] = personalRound;
      const baseIndex = (idx * 3 + personalRound) % ROUND_SLOTS.length;
      let nextAct = ROUND_SLOTS[baseIndex];
      if (workSpot && workSpot.pose !== "desk" && nextAct === "Kerja") {
        nextAct = idx % 2 === 0 ? "Karaoke" : "Ngobrol";
      }
      effectiveActivityById[agent.id] = nextAct;
    });

    // 1. Pre-claim all active desk/fixed spots
    for (const agent of agents) {
      const workSpot = WORK_SPOTS[agent.id];
      if (!workSpot) continue;
      const effAct = effectiveActivityById[agent.id] ?? agent.activity;
      const atDesk =
        workSpot.pose === "desk" &&
        (agent.status !== "IDLE" || effAct === "Kerja");
      const isFixed =
        agent.id === "tiktok-publisher" ||
        agent.id === "ceo-orchestrator" ||
        agent.id === "lobby-admin";
      if (atDesk || isFixed) {
        occupiedKeys.add(makeSpotKey(agent.floor, workSpot.position));
      }
    }

    // 2. Partition "Main Game" candidates into active Pingpong (2v2 or 1v1, NEVER 1 alone!) vs Spectators
    const gameCandidates = agents.filter(
      (a) =>
        a.status === "IDLE" &&
        effectiveActivityById[a.id] === "Main Game" &&
        a.id !== "tiktok-publisher" &&
        a.id !== "ceo-orchestrator" &&
        a.id !== "lobby-admin"
    );

    const gameRoleById: Record<
      string,
      { role: "player" | "spectator" | "waiting-opponent"; spot: BreakSpotDef }
    > = {};

    if (gameCandidates.length === 1) {
      const solo = gameCandidates[0];
      const waitSpot =
        claimSpot(GAME_SPECTATOR_SLOTS, 6) ?? pickUniqueSpareSpot(3, 1);
      gameRoleById[solo.id] = { role: "waiting-opponent", spot: waitSpot };
    } else if (gameCandidates.length >= 2) {
      const isDoubles = gameCandidates.length >= 4;
      const activeSlots = isDoubles ? PINGPONG_2V2_SLOTS : PINGPONG_1V1_SLOTS;
      const activeCount = activeSlots.length;
      // Rotate only 1 challenger slot every ~80 seconds so the match keeps flowing naturally
      const offset =
        gameCandidates.length > activeCount
          ? matchBeat % gameCandidates.length
          : 0;

      const rotated = gameCandidates.map(
        (_, i) => gameCandidates[(i + offset) % gameCandidates.length]
      );

      rotated.forEach((cand, idx) => {
        if (idx < activeCount) {
          const pSpot = activeSlots[idx];
          occupiedKeys.add(makeSpotKey(pSpot.floor, pSpot.position));
          gameRoleById[cand.id] = { role: "player", spot: pSpot };
        } else {
          const specSpot =
            claimSpot(GAME_SPECTATOR_SLOTS, idx - activeCount) ??
            pickUniqueSpareSpot(3, idx);
          gameRoleById[cand.id] = { role: "spectator", spot: specSpot };
        }
      });
    }

    // 3. Assign every remaining employee strictly to an unoccupied spot (only shifting when THAT agent rotates!)
    return agents.map((agent, agentIdx) => {
      const effAct = effectiveActivityById[agent.id] ?? agent.activity;
      const pRound = personalRoundById[agent.id] ?? 0;
      const workSpot = WORK_SPOTS[agent.id] ?? {
        position: [0, 0, 0] as [number, number, number],
        rotationY: 0,
        pose: "desk" as const,
        prop: "none" as HeldPropKind,
        watchTv: false,
      };

      const gameAssigned = gameRoleById[agent.id];
      if (gameAssigned) {
        return {
          agent,
          effectiveActivity: effAct,
          workSpot,
          homePos: gameAssigned.spot.position,
          homeFloor: gameAssigned.spot.floor,
          homeRotY: gameAssigned.spot.rotationY,
          homePose: gameAssigned.spot.pose,
          homeProp: gameAssigned.spot.prop ?? ("none" as HeldPropKind),
          homeWatchTv: Boolean(gameAssigned.spot.watchTv),
          gameRole: gameAssigned.role,
        };
      }

      const useBreakArea =
        agent.status === "IDLE" &&
        agent.id !== "tiktok-publisher" &&
        agent.id !== "ceo-orchestrator" &&
        agent.id !== "lobby-admin" &&
        effAct !== "Kerja" &&
        BREAK_SPOTS[effAct].length > 0 &&
        workSpot.pose === "desk";

      if (useBreakArea) {
        const chosen =
          claimSpot(BREAK_SPOTS[effAct], agentIdx + pRound) ??
          pickUniqueSpareSpot(agent.floor, agentIdx + pRound);
        return {
          agent,
          effectiveActivity: effAct,
          workSpot,
          homePos: chosen.position,
          homeFloor: chosen.floor,
          homeRotY: chosen.rotationY,
          homePose: chosen.pose,
          homeProp: chosen.prop ?? ("none" as HeldPropKind),
          homeWatchTv: Boolean(chosen.watchTv),
          gameRole: undefined,
        };
      }

      return {
        agent,
        effectiveActivity: effAct,
        workSpot,
        homePos: workSpot.position,
        homeFloor: agent.floor,
        homeRotY: workSpot.rotationY,
        homePose: workSpot.pose,
        homeProp: workSpot.prop ?? ("none" as HeldPropKind),
        homeWatchTv: Boolean(workSpot.watchTv),
        gameRole: undefined,
      };
    });
  }, [agents, beatTick, matchBeat]);

  function scheduleMove(
    roam: RoamState,
    destPos: [number, number, number],
    destFloor: number,
    destRotY: number,
    destPose: "desk" | "standing" | "lounge",
    destProp: HeldPropKind = "none",
    destWatchTv = false
  ) {
    // Never mutate an active elevator ride mid-flight; queue until cleanly exited on dest floor!
    if (
      roam.phase === "WAITING_LIFT" ||
      roam.phase === "ON_LIFT" ||
      roam.phase === "EXITING_LIFT"
    ) {
      roam.queuedMove = {
        pos: destPos,
        floor: destFloor,
        rotY: destRotY,
        pose: destPose,
        prop: destProp,
        watchTv: destWatchTv,
      };
      return;
    }

    roam.finalPos.set(...destPos);
    roam.finalFloor = destFloor;
    roam.finalRotY = destRotY;
    roam.finalPose = destPose;
    roam.finalProp = destProp;
    roam.finalWatchTv = destWatchTv;
    roam.hasPendingMove = true;
    if (roam.phase === "AT_SPOT" || roam.phase === "SITTING_DOWN") {
      roam.phase = roam.sitBlend > 0.05 ? "STANDING_UP" : "WALKING";
      if (roam.phase === "WALKING") {
        roam.waypoints = buildDoorAwarePath(
          roam.pos,
          roam.currentFloor,
          roam.finalPos,
          roam.finalFloor
        );
        roam.hasPendingMove = false;
        roam.stuckTicks = 0;
      }
    } else if (roam.phase === "WALKING") {
      roam.waypoints = buildDoorAwarePath(
        roam.pos,
        roam.currentFloor,
        roam.finalPos,
        roam.finalFloor
      );
      roam.hasPendingMove = false;
      roam.stuckTicks = 0;
    }
  }

  useEffect(() => {
    const now = performance.now() / 1000;
    for (const item of baseAssignments) {
      const id = item.agent.id;
      const existing = roamMapRef.current[id];
      const initSit = item.homePose === "standing" ? 0 : 1;

      if (!existing) {
        const startVec = new THREE.Vector3(...item.homePos);
        roamMapRef.current[id] = {
          pos: startVec,
          rotY: item.homeRotY,
          currentFloor: item.homeFloor,
          phase: "AT_SPOT",
          waypoints: [],
          finalPos: startVec.clone(),
          finalFloor: item.homeFloor,
          finalRotY: item.homeRotY,
          finalPose: item.homePose,
          finalProp: item.homeProp,
          finalWatchTv: item.homeWatchTv,
          sitBlend: initSit,
          stridePhase: 0,
          nextChangeAt: now + 4 + Math.random() * 10,
          hasPendingMove: false,
        };
      } else {
        const isWorking =
          item.agent.status !== "IDLE" || item.effectiveActivity === "Kerja";
        const targetPos = isWorking ? item.workSpot.position : item.homePos;
        const targetFloor = isWorking ? item.agent.floor : item.homeFloor;
        const targetRotY = isWorking ? item.workSpot.rotationY : item.homeRotY;
        const targetPose = isWorking ? item.workSpot.pose : item.homePose;
        const targetProp: HeldPropKind = isWorking
          ? (item.workSpot.prop ?? "none")
          : item.homeProp;
        const targetWatchTv = isWorking
          ? Boolean(item.workSpot.watchTv)
          : item.homeWatchTv;

        const distChanged =
          existing.finalFloor !== targetFloor ||
          existing.finalProp !== targetProp ||
          Math.hypot(
            existing.finalPos.x - targetPos[0],
            existing.finalPos.z - targetPos[2]
          ) > 0.25;

        if (distChanged) {
          scheduleMove(
            existing,
            targetPos,
            targetFloor,
            targetRotY,
            targetPose,
            targetProp,
            targetWatchTv
          );
        }
      }
    }
  }, [baseAssignments]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const dt = Math.min(delta, 0.08);
    const lift = liftStateRef.current;

    const WALK_SPEED = 1.15;
    const SIT_SPEED = 1.7;
    const LIFT_SPEED = 2.1;
    const DOOR_SPEED = 2.6;

    // 1. Update Multi-Passenger (Max 5) Elevator State Machine + Sliding Doors
    if (lift.status === "IDLE") {
      // Gather waiting passengers on the first waiting floor (up to 5 at a time!)
      let pickupFloor: number | null = null;
      for (const r of Object.values(roamMapRef.current)) {
        if (r.phase === "WAITING_LIFT") {
          pickupFloor = r.currentFloor;
          break;
        }
      }
      if (pickupFloor !== null) {
        lift.passengers = [];
        for (const [wid, wr] of Object.entries(roamMapRef.current)) {
          if (
            wr.phase === "WAITING_LIFT" &&
            wr.currentFloor === pickupFloor &&
            lift.passengers.length < ELEVATOR_CAPACITY
          ) {
            lift.passengers.push({
              id: wid,
              slotIdx: lift.passengers.length,
              targetFloor: wr.finalFloor,
              boarded: false,
            });
          }
        }
        lift.doorFloor = pickupFloor;
        lift.targetY = FLOOR_Y[pickupFloor] + 0.75;
        lift.status =
          Math.abs(lift.cabinY - lift.targetY) < 0.05
            ? "OPENING_PICKUP"
            : "FETCHING";
      }
    } else if (lift.status === "FETCHING") {
      // While fetching, pick up additional waiters arriving on doorFloor up to 5!
      for (const [wid, wr] of Object.entries(roamMapRef.current)) {
        if (
          wr.phase === "WAITING_LIFT" &&
          wr.currentFloor === lift.doorFloor &&
          lift.passengers.length < ELEVATOR_CAPACITY &&
          !lift.passengers.some((p) => p.id === wid)
        ) {
          const used = new Set(lift.passengers.map((p) => p.slotIdx));
          const freeSlot = [0, 1, 2, 3, 4].find((s) => !used.has(s)) ?? 0;
          lift.passengers.push({
            id: wid,
            slotIdx: freeSlot,
            targetFloor: wr.finalFloor,
            boarded: false,
          });
        }
      }
      const diff = lift.targetY - lift.cabinY;
      if (Math.abs(diff) > 0.03) {
        lift.cabinY += Math.sign(diff) * Math.min(Math.abs(diff), dt * LIFT_SPEED);
      } else {
        lift.cabinY = lift.targetY;
        lift.status = "OPENING_PICKUP";
      }
    } else if (lift.status === "TRAVELING") {
      const diff = lift.targetY - lift.cabinY;
      if (Math.abs(diff) > 0.03) {
        lift.cabinY += Math.sign(diff) * Math.min(Math.abs(diff), dt * LIFT_SPEED);
      } else {
        lift.cabinY = lift.targetY;
        const arrivedFl =
          Math.abs(lift.targetY - (FLOOR_Y[3] + 0.75)) < 0.2
            ? 3
            : Math.abs(lift.targetY - (FLOOR_Y[2] + 0.75)) < 0.2
              ? 2
              : 1;
        lift.doorFloor = arrivedFl;
        lift.status = "OPENING_DROPOFF";
      }
    } else if (
      lift.status === "OPENING_PICKUP" ||
      lift.status === "OPENING_DROPOFF"
    ) {
      lift.doorOpen = Math.min(1, lift.doorOpen + dt * DOOR_SPEED);
      if (lift.doorOpen >= 0.99) {
        lift.doorOpen = 1;
        lift.status =
          lift.status === "OPENING_PICKUP" ? "BOARDING" : "EXITING";
      }
    } else if (lift.status === "BOARDING") {
      // Allow extra waiters arriving on doorFloor while door is open up to capacity 5
      for (const [wid, wr] of Object.entries(roamMapRef.current)) {
        if (
          wr.phase === "WAITING_LIFT" &&
          wr.currentFloor === lift.doorFloor &&
          lift.passengers.length < ELEVATOR_CAPACITY &&
          !lift.passengers.some((p) => p.id === wid)
        ) {
          const used = new Set(lift.passengers.map((p) => p.slotIdx));
          const freeSlot = [0, 1, 2, 3, 4].find((s) => !used.has(s)) ?? 0;
          lift.passengers.push({
            id: wid,
            slotIdx: freeSlot,
            targetFloor: wr.finalFloor,
            boarded: false,
          });
        }
      }
      if (lift.passengers.length === 0) {
        lift.status = "CLOSING_DROPOFF";
      } else if (lift.passengers.every((p) => p.boarded)) {
        const nextStop = lift.passengers[0].targetFloor;
        lift.targetY = FLOOR_Y[nextStop] + 0.75;
        lift.status = "CLOSING_PICKUP";
      }
    } else if (lift.status === "EXITING") {
      const stillExitingThisFloor = lift.passengers.some(
        (p) => p.targetFloor === lift.doorFloor
      );
      if (!stillExitingThisFloor) {
        // Check if waiting riders on this floor want to hop into remaining free slots
        let addedMore = false;
        for (const [wid, wr] of Object.entries(roamMapRef.current)) {
          if (
            wr.phase === "WAITING_LIFT" &&
            wr.currentFloor === lift.doorFloor &&
            lift.passengers.length < ELEVATOR_CAPACITY &&
            !lift.passengers.some((p) => p.id === wid)
          ) {
            const used = new Set(lift.passengers.map((p) => p.slotIdx));
            const freeSlot = [0, 1, 2, 3, 4].find((s) => !used.has(s)) ?? 0;
            lift.passengers.push({
              id: wid,
              slotIdx: freeSlot,
              targetFloor: wr.finalFloor,
              boarded: false,
            });
            addedMore = true;
          }
        }
        lift.status = addedMore ? "BOARDING" : "CLOSING_DROPOFF";
      }
    } else if (
      lift.status === "CLOSING_PICKUP" ||
      lift.status === "CLOSING_DROPOFF"
    ) {
      lift.doorOpen = Math.max(0, lift.doorOpen - dt * DOOR_SPEED);
      if (lift.doorOpen <= 0.01) {
        lift.doorOpen = 0;
        if (lift.status === "CLOSING_PICKUP") {
          lift.status = "TRAVELING";
        } else if (lift.passengers.length > 0) {
          const nextStop = lift.passengers[0].targetFloor;
          lift.targetY = FLOOR_Y[nextStop] + 0.75;
          lift.status = "TRAVELING";
        } else {
          lift.status = "IDLE";
        }
      }
    }

    if (cabinRef.current) {
      cabinRef.current.position.y = lift.cabinY;
    }

    // Apply sliding animation to the elevator doors on all 3 floors
    for (const fl of [1, 2, 3]) {
      const doors = liftDoorRefs.current[fl];
      if (!doors) continue;
      const openAmt = fl === lift.doorFloor ? lift.doorOpen : 0;
      const slide = openAmt * 0.58;
      if (doors.left) doors.left.position.x = -0.42 - slide;
      if (doors.right) doors.right.position.x = 0.42 + slide;
    }

    // Determine in real time whether BOTH sides of the pingpong table physically have players standing ready!
    let leftAtTable = 0;
    let rightAtTable = 0;
    for (const r of Object.values(roamMapRef.current)) {
      if (r.phase === "AT_SPOT" && r.finalProp === "paddle" && r.currentFloor === 3) {
        if (r.pos.x < -6.4) leftAtTable += 1;
        else rightAtTable += 1;
      }
    }
    const isPingPongLiveNow = leftAtTable >= 1 && rightAtTable >= 1;

    if (ppRestPaddleLRef.current && ppRestPaddleRRef.current) {
      // Show resting paddles flat on top of table ONLY when match is NOT live (players hold their own when live)
      ppRestPaddleLRef.current.visible = !isPingPongLiveNow;
      ppRestPaddleRRef.current.visible = !isPingPongLiveNow;
    }
    if (ppBallRef.current) {
      if (isPingPongLiveNow) {
        const phase = t * 3.2;
        ppBallRef.current.position.set(
          Math.sin(phase) * 0.65,
          0.64 + Math.abs(Math.sin(phase * 2)) * 0.22,
          Math.sin(phase * 0.7) * 0.22
        );
      } else {
        ppBallRef.current.position.set(0, 0.64, 0.22);
      }
    }

    // 2. Step each employee
    for (const item of baseAssignments) {
      const id = item.agent.id;
      const roam = roamMapRef.current[id];
      const grp = groupRefs.current[id];
      if (!roam || !grp) continue;

      let walkingNow = false;

      const prevX = roam.pos.x;
      const prevZ = roam.pos.z;

      if (roam.phase === "STANDING_UP") {
        walkingNow = false;
        roam.sitBlend = Math.max(0, roam.sitBlend - dt * SIT_SPEED);
        if (roam.sitBlend <= 0.01) {
          roam.sitBlend = 0;
          roam.waypoints = buildDoorAwarePath(
            roam.pos,
            roam.currentFloor,
            roam.finalPos,
            roam.finalFloor
          );
          roam.hasPendingMove = false;
          roam.stuckTicks = 0;
          roam.phase = "WALKING";
        }
      } else if (roam.phase === "WALKING") {
        const nextWp = roam.waypoints[0];
        if (!nextWp) {
          walkingNow = false;
          roam.stuckTicks = 0;
          roam.phase = roam.finalPose === "standing" ? "AT_SPOT" : "SITTING_DOWN";
        } else {
          const dx = nextWp.pos.x - roam.pos.x;
          const dz = nextWp.pos.z - roam.pos.z;
          const distBefore = Math.hypot(dx, dz);
          if (distBefore > 0.04) {
            roam.rotY = Math.atan2(dx, dz);
          }

          const arrived = moveToward(roam.pos, nextWp.pos, WALK_SPEED * dt);
          if (isInsideLiftShaftBox(roam.pos.x, roam.pos.z)) {
            const sideSign = roam.pos.x >= 0 ? 1 : -1;
            roam.pos.x = sideSign * 1.45;
            if (nextWp.kind === "board_lift") {
              roam.waypoints.unshift({
                pos: new THREE.Vector3(sideSign * 1.48, FLOOR_Y[roam.currentFloor], 3.05),
                kind: "walk",
              });
            }
          }
          resolveFloorObstacles(roam.currentFloor, roam.pos, roam.finalPos);

          const distMoved = Math.hypot(roam.pos.x - prevX, roam.pos.z - prevZ);
          const distAfter = Math.hypot(
            nextWp.pos.x - roam.pos.x,
            nextWp.pos.z - roam.pos.z
          );
          // Only animate legs when genuinely making net forward progress toward the waypoint!
          if (distMoved > 0.001 && distBefore - distAfter > 0.0005) {
            walkingNow = true;
            roam.stridePhase += dt * 5.6;
            roam.stuckTicks = 0;
          } else {
            walkingNow = false;
            roam.stuckTicks = (roam.stuckTicks ?? 0) + 1;
            if ((roam.stuckTicks ?? 0) > 18) {
              roam.stuckTicks = 0;
              if (nextWp.kind === "board_lift" && roam.pos.z >= 2.75 && Math.abs(roam.pos.x) <= 0.9) {
                roam.waypoints.shift();
                if (roam.finalFloor !== roam.currentFloor) {
                  roam.waitSlotIdx = undefined;
                  roam.phase = "WAITING_LIFT";
                }
              } else {
                // Re-plan cleanly around obstacles/lift instead of dropping corner waypoints!
                roam.waypoints = buildDoorAwarePath(
                  roam.pos,
                  roam.currentFloor,
                  roam.finalPos,
                  roam.finalFloor
                );
              }
            }
          }

          // When close to a seated destination, sit straight down without walking in place!
          if (
            roam.waypoints.length === 1 &&
            nextWp.kind !== "board_lift" &&
            roam.finalPose !== "standing" &&
            Math.hypot(
              roam.finalPos.x - roam.pos.x,
              roam.finalPos.z - roam.pos.z
            ) <= 0.38
          ) {
            roam.waypoints = [];
            walkingNow = false;
            roam.stuckTicks = 0;
            roam.phase = "SITTING_DOWN";
          } else if (arrived) {
            roam.waypoints.shift();
            roam.stuckTicks = 0;
            if (nextWp.kind === "board_lift") {
              if (roam.finalFloor !== roam.currentFloor) {
                const usedWaitSlots = new Set<number>();
                for (const [wid, wr] of Object.entries(roamMapRef.current)) {
                  if (
                    wid !== id &&
                    wr.phase === "WAITING_LIFT" &&
                    wr.currentFloor === roam.currentFloor &&
                    wr.waitSlotIdx !== undefined
                  ) {
                    usedWaitSlots.add(wr.waitSlotIdx);
                  }
                }
                let chosenWait = 0;
                for (let s = 0; s < ELEVATOR_WAIT_SLOTS.length; s++) {
                  if (!usedWaitSlots.has(s)) {
                    chosenWait = s;
                    break;
                  }
                }
                roam.waitSlotIdx = chosenWait;
                roam.phase = "WAITING_LIFT";
              } else {
                roam.waypoints = buildDoorAwarePath(
                  roam.pos,
                  roam.currentFloor,
                  roam.finalPos,
                  roam.finalFloor
                );
              }
            } else if (roam.waypoints.length === 0) {
              walkingNow = false;
              roam.phase = roam.finalPose === "standing" ? "AT_SPOT" : "SITTING_DOWN";
            }
          }
        }
      } else if (roam.phase === "WAITING_LIFT") {
        walkingNow = false;
        if (roam.finalFloor === roam.currentFloor) {
          roam.waitSlotIdx = undefined;
          lift.passengers = lift.passengers.filter((p) => p.id !== id);
          roam.waypoints = buildDoorAwarePath(
            roam.pos,
            roam.currentFloor,
            roam.finalPos,
            roam.finalFloor
          );
          roam.phase = "WALKING";
        } else {
          const myPassenger = lift.passengers.find((p) => p.id === id);
          if (
            myPassenger &&
            lift.status === "BOARDING" &&
            lift.doorFloor === roam.currentFloor &&
            lift.doorOpen >= 0.95
          ) {
            const [sx, sz] =
              ELEVATOR_CABIN_SLOTS[myPassenger.slotIdx] ?? [0, 0];
            // Funnel cleanly through the open center elevator doorway before stepping to outer cabin slots
            const needsDoorFunnel =
              roam.pos.z > 2.55 && Math.abs(roam.pos.x) > 0.45;
            if (needsDoorFunnel) {
              SCRATCH_TARGET.set(
                THREE.MathUtils.clamp(sx, -0.35, 0.35),
                FLOOR_Y[roam.currentFloor],
                2.66
              );
            } else {
              SCRATCH_TARGET.set(sx, FLOOR_Y[roam.currentFloor], 1.6 + sz);
            }
            const dxLift = SCRATCH_TARGET.x - roam.pos.x;
            const dzLift = SCRATCH_TARGET.z - roam.pos.z;
            if (Math.hypot(dxLift, dzLift) > 0.04) {
              roam.rotY = Math.atan2(dxLift, dzLift);
            } else {
              roam.rotY = Math.PI;
            }
            const reachedTarget = moveToward(roam.pos, SCRATCH_TARGET, WALK_SPEED * dt);
            const inLift = !needsDoorFunnel && reachedTarget;
            const stepMoved = Math.hypot(roam.pos.x - prevX, roam.pos.z - prevZ);
            walkingNow = !inLift && stepMoved > 0.0005;
            if (walkingNow) roam.stridePhase += dt * 5.2;
            if (inLift) {
              walkingNow = false;
              roam.rotY = 0;
              roam.waitSlotIdx = undefined;
              myPassenger.boarded = true;
              roam.phase = "ON_LIFT";
            }
          } else {
            // Walk once to assigned wait slot in front of elevator door, then stand completely still facing door until open
            if (roam.waitSlotIdx === undefined) {
              const usedWaitSlots = new Set<number>();
              for (const [wid, wr] of Object.entries(roamMapRef.current)) {
                if (
                  wid !== id &&
                  wr.phase === "WAITING_LIFT" &&
                  wr.currentFloor === roam.currentFloor &&
                  wr.waitSlotIdx !== undefined
                ) {
                  usedWaitSlots.add(wr.waitSlotIdx);
                }
              }
              let chosenWait = 0;
              for (let s = 0; s < ELEVATOR_WAIT_SLOTS.length; s++) {
                if (!usedWaitSlots.has(s)) {
                  chosenWait = s;
                  break;
                }
              }
              roam.waitSlotIdx = chosenWait;
            }
            const [wx, wz] =
              ELEVATOR_WAIT_SLOTS[roam.waitSlotIdx % ELEVATOR_WAIT_SLOTS.length];
            const distToWait = Math.hypot(wx - roam.pos.x, wz - roam.pos.z);
            if (distToWait > 0.03) {
              SCRATCH_TARGET.set(wx, FLOOR_Y[roam.currentFloor], wz);
              roam.rotY = Math.atan2(wx - roam.pos.x, wz - roam.pos.z);
              const atWaitSlot = moveToward(roam.pos, SCRATCH_TARGET, WALK_SPEED * dt);
              const stepMoved = Math.hypot(roam.pos.x - prevX, roam.pos.z - prevZ);
              walkingNow = !atWaitSlot && stepMoved > 0.0005;
              if (walkingNow) roam.stridePhase += dt * 4.8;
              if (atWaitSlot) {
                walkingNow = false;
                roam.rotY = Math.PI;
              }
            } else {
              roam.pos.x = wx;
              roam.pos.z = wz;
              roam.rotY = Math.PI;
              walkingNow = false;
            }
          }
        }
      } else if (roam.phase === "ON_LIFT") {
        walkingNow = false;
        const myPassenger = lift.passengers.find((p) => p.id === id);
        const [sx, sz] =
          ELEVATOR_CABIN_SLOTS[myPassenger?.slotIdx ?? 2] ?? [0, 0];
        roam.pos.set(sx, lift.cabinY - 0.75, 1.6 + sz);
        roam.rotY = 0;
        if (
          myPassenger &&
          lift.status === "EXITING" &&
          myPassenger.targetFloor === lift.doorFloor
        ) {
          roam.currentFloor = lift.doorFloor;
          roam.pos.y = FLOOR_Y[lift.doorFloor];
          roam.phase = "EXITING_LIFT";
        }
      } else if (roam.phase === "EXITING_LIFT") {
        const myPassenger = lift.passengers.find((p) => p.id === id);
        const slotX = myPassenger
          ? ELEVATOR_CABIN_SLOTS[myPassenger.slotIdx][0] * 0.65
          : 0;
        SCRATCH_TARGET.set(slotX, FLOOR_Y[roam.currentFloor], 3.05);
        roam.rotY = 0;
        const exited = moveToward(roam.pos, SCRATCH_TARGET, WALK_SPEED * dt);
        const stepMoved = Math.hypot(roam.pos.x - prevX, roam.pos.z - prevZ);
        walkingNow = stepMoved > 0.0007;
        if (walkingNow) roam.stridePhase += dt * 5.2;
        if (exited) {
          walkingNow = false;
          lift.passengers = lift.passengers.filter((p) => p.id !== id);
          roam.phase = "WALKING";
          if (roam.queuedMove) {
            const q = roam.queuedMove;
            roam.queuedMove = undefined;
            scheduleMove(roam, q.pos, q.floor, q.rotY, q.pose, q.prop, q.watchTv);
          } else {
            roam.waypoints = buildDoorAwarePath(
              roam.pos,
              roam.currentFloor,
              roam.finalPos,
              roam.finalFloor
            );
          }
        }
      } else if (roam.phase === "SITTING_DOWN") {
        walkingNow = false;
        roam.pos.x = THREE.MathUtils.lerp(roam.pos.x, roam.finalPos.x, Math.min(1, dt * 8));
        roam.pos.z = THREE.MathUtils.lerp(roam.pos.z, roam.finalPos.z, Math.min(1, dt * 8));
        roam.rotY = roam.finalRotY;
        roam.sitBlend = Math.min(1, roam.sitBlend + dt * SIT_SPEED);
        if (roam.sitBlend >= 0.99) {
          roam.pos.copy(roam.finalPos);
          roam.sitBlend = 1;
          roam.phase = "AT_SPOT";
        }
      } else {
        walkingNow = false;
        roam.rotY = roam.finalRotY;
        const targetSit = roam.finalPose === "standing" ? 0 : 1;
        if (Math.abs(roam.sitBlend - targetSit) > 0.01) {
          roam.sitBlend = THREE.MathUtils.lerp(
            roam.sitBlend,
            targetSit,
            Math.min(1, dt * 5)
          );
        }
        if (roam.hasPendingMove) {
          roam.phase = roam.sitBlend > 0.05 ? "STANDING_UP" : "WALKING";
          if (roam.phase === "WALKING") {
            roam.waypoints = buildDoorAwarePath(
              roam.pos,
              roam.currentFloor,
              roam.finalPos,
              roam.finalFloor
            );
            roam.hasPendingMove = false;
          }
        }
      }

      grp.userData.motion = {
        sitBlend: roam.sitBlend,
        isWalking: walkingNow,
        stridePhase: roam.stridePhase,
        prop: roam.phase === "AT_SPOT" ? roam.finalProp : "none",
        watchTv: roam.phase === "AT_SPOT" ? roam.finalWatchTv : false,
        pingPongLive: isPingPongLiveNow,
        coding:
          item.agent.status !== "IDLE" || item.effectiveActivity === "Kerja",
      } satisfies MotionAnimInput;
      grp.position.copy(roam.pos);
      grp.rotation.y = roam.rotY;
    }

    // 3. Swing room doors open whenever any walking employee is near that doorway!
    for (const door of ROOM_DOORS) {
      const doorGrp = roomDoorRefs.current[door.id];
      if (!doorGrp) continue;
      let someoneNear = false;
      for (const id of Object.keys(roamMapRef.current)) {
        const r = roamMapRef.current[id];
        if (r.currentFloor === door.floor && r.phase === "WALKING") {
          const d = Math.hypot(r.pos.x - door.x, r.pos.z - door.z);
          if (d < 1.35) {
            someoneNear = true;
            break;
          }
        }
      }
      const targetAngle = someoneNear ? (door.side === "left" ? -1.2 : 1.2) : 0;
      doorGrp.rotation.y = THREE.MathUtils.lerp(
        doorGrp.rotation.y,
        targetAngle,
        Math.min(1, dt * 6)
      );
    }
  });

  // White speech box ONLY for real spoken dialogue / storytelling / banter.
  // Thoughts ("memikirkan sesuatu") vanish automatically after 5 seconds!
  function computeSpeechAndThought(
    agent: AgentRecord,
    idx: number,
    effectiveActivity: AgentActivity,
    gameRole?: "player" | "spectator" | "waiting-opponent"
  ): { speechText?: string; thoughtText?: string } {
    if (agent.status === "WAITING_APPROVAL") {
      return { speechText: "Mohon ACC Bos Dyan!" };
    }

    // Active conversation / storytelling / gaming banter / karaoke -> persistent white speech box
    if (agent.status === "IDLE") {
      if (effectiveActivity === "Ngobrol") {
        if (latestMemo && (idx + bubbleTick) % 3 === 0) {
          return { speechText: `${latestMemo.message.slice(0, 26)}..` };
        }
        return {
          speechText:
            SMALL_TALK_LINES[(idx + bubbleTick) % SMALL_TALK_LINES.length],
        };
      }
      if (effectiveActivity === "Karaoke") {
        return {
          speechText:
            KARAOKE_LINES[(idx + bubbleTick) % KARAOKE_LINES.length],
        };
      }
      if (effectiveActivity === "Ngopi") {
        return {
          speechText:
            COFFEE_STORY_LINES[
              (idx * 2 + bubbleTick) % COFFEE_STORY_LINES.length
            ],
        };
      }
      if (effectiveActivity === "Main Game") {
        if (gameRole === "waiting-opponent") {
          return { speechText: "Nunggu lawan main pingpong nih!" };
        }
        if (gameRole === "spectator") {
          const watchLines = [
            "Nonton dulu, gantian match berikutnya!",
            "Mantap rally-nya! Habis ini giliranku",
            "Ayo smash! Kita tunggu di pinggir meja",
          ];
          return {
            speechText: watchLines[(idx + bubbleTick) % watchLines.length],
          };
        }
        return {
          speechText:
            GAMING_BANTER_LINES[
              (idx + bubbleTick) % GAMING_BANTER_LINES.length
            ],
        };
      }
      if (effectiveActivity === "Makan") {
        return {
          speechText:
            DINING_TV_CHAT_LINES[
              (idx + bubbleTick) % DINING_TV_CHAT_LINES.length
            ],
        };
      }
    }

    // Silent thoughts (working/coding, resting, walking): show for 1 beat (5 seconds), then vanish!
    if ((beatTick + idx) % 4 !== 0) {
      return {};
    }

    if (agent.status === "WORKING" || effectiveActivity === "Kerja") {
      const snippet =
        agent.status !== "IDLE" && agent.currentTask.length > 0
          ? agent.currentTask.length > 26
            ? `${agent.currentTask.slice(0, 24)}..`
            : agent.currentTask
          : "Sedang ngoding di PC...";
      return { thoughtText: snippet };
    }
    if (effectiveActivity === "Istirahat") {
      return {
        thoughtText: idx % 2 === 0 ? "zzz..." : "Cek ide di tablet...",
      };
    }
    if (effectiveActivity === "Jalan") {
      return { thoughtText: "Lagi cari inspirasi..." };
    }
    return {};
  }

  return (
    <>
      {/* Real Pingpong Table (ball & resting paddles stay 100% still unless BOTH sides have live players!) */}
      <group position={[-6.4, 6.4, -2.1]}>
        <mesh position={[0, 0.56, 0]} castShadow>
          <boxGeometry args={[1.56, 0.08, 1.02]} />
          <meshStandardMaterial color="#15803d" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.602, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.45, 0.465, 4]} />
          <meshBasicMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, 0.65, 0]}>
          <boxGeometry args={[0.03, 0.12, 1.04]} />
          <meshStandardMaterial color="#f8fafc" transparent opacity={0.85} />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <boxGeometry args={[1.0, 0.52, 0.65]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh ref={ppBallRef} position={[0, 0.64, 0.22]} castShadow>
          <sphereGeometry args={[0.042, 10, 10]} />
          <meshStandardMaterial
            color="#fb923c"
            emissive="#f97316"
            emissiveIntensity={0.7}
          />
        </mesh>
        {/* Paddles resting flat on the tabletop when nobody is playing */}
        <mesh
          ref={ppRestPaddleLRef}
          position={[-0.5, 0.612, 0.16]}
          rotation={[Math.PI / 2, 0, 0.35]}
        >
          <cylinderGeometry args={[0.085, 0.085, 0.02, 12]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
        <mesh
          ref={ppRestPaddleRRef}
          position={[0.5, 0.612, -0.16]}
          rotation={[Math.PI / 2, 0, -0.35]}
        >
          <cylinderGeometry args={[0.085, 0.085, 0.02, 12]} />
          <meshStandardMaterial color="#3b82f6" />
        </mesh>
      </group>

      {/* Central Glass Elevator Shaft (5-person capacity) + Sliding Doors on Every Floor */}
      <group position={[0, 0, 1.6]}>
        {/* Glass side & back walls of shaft (lightweight transparent StandardMaterial for smooth FPS) */}
        <mesh position={[-0.92, 4.8, 0]}>
          <boxGeometry args={[0.04, 9.6, 1.84]} />
          <meshStandardMaterial color="#a5f3fc" transparent opacity={0.2} roughness={0.18} />
        </mesh>
        <mesh position={[0.92, 4.8, 0]}>
          <boxGeometry args={[0.04, 9.6, 1.84]} />
          <meshStandardMaterial color="#a5f3fc" transparent opacity={0.2} roughness={0.18} />
        </mesh>
        <mesh position={[0, 4.8, -0.92]}>
          <boxGeometry args={[1.84, 9.6, 0.04]} />
          <meshStandardMaterial color="#a5f3fc" transparent opacity={0.2} roughness={0.18} />
        </mesh>
        {[
          [-0.9, 4.8, -0.9],
          [0.9, 4.8, -0.9],
          [-0.9, 4.8, 0.9],
          [0.9, 4.8, 0.9],
        ].map((pos, idx) => (
          <mesh key={idx} position={pos as [number, number, number]}>
            <boxGeometry args={[0.07, 9.6, 0.07]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.3} />
          </mesh>
        ))}

        {/* Sliding Double Glass Elevator Doors on Floors 1, 2, 3 */}
        {[1, 2, 3].map((fl) => (
          <group key={fl} position={[0, FLOOR_Y[fl], 0.91]}>
            <mesh
              ref={(el) => {
                if (!liftDoorRefs.current[fl]) {
                  liftDoorRefs.current[fl] = { left: null, right: null };
                }
                liftDoorRefs.current[fl].left = el;
              }}
              position={[-0.42, 1.15, 0]}
            >
              <boxGeometry args={[0.84, 2.25, 0.04]} />
              <meshStandardMaterial
                color="#7dd3fc"
                transparent
                opacity={0.36}
                roughness={0.18}
              />
            </mesh>
            <mesh
              ref={(el) => {
                if (!liftDoorRefs.current[fl]) {
                  liftDoorRefs.current[fl] = { left: null, right: null };
                }
                liftDoorRefs.current[fl].right = el;
              }}
              position={[0.42, 1.15, 0]}
            >
              <boxGeometry args={[0.84, 2.25, 0.04]} />
              <meshStandardMaterial
                color="#7dd3fc"
                transparent
                opacity={0.36}
                roughness={0.18}
              />
            </mesh>
          </group>
        ))}

        {/* Spacious 5-Person Elevator Cabin */}
        <group ref={cabinRef} position={[0, 0.75, 0]}>
          <RoundedBox args={[1.52, 1.34, 1.52]} radius={0.05}>
            <meshStandardMaterial
              color="#475569"
              emissive="#312e81"
              emissiveIntensity={0.4}
            />
          </RoundedBox>
          <mesh position={[0, 0.52, 0]}>
            <boxGeometry args={[1.28, 0.08, 1.28]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#38bdf8"
              emissiveIntensity={1.2}
            />
          </mesh>
        </group>
      </group>

      {/* Hinged Glass Doors at Every Room Entrance */}
      {ROOM_DOORS.map((door) => (
        <group
          key={door.id}
          position={[door.x, FLOOR_Y[door.floor], door.z - 0.55]}
          ref={(el) => {
            roomDoorRefs.current[door.id] = el;
          }}
        >
          {/* Door Frame + Glass Panel pivoting from hinge z = door.z - 0.55 */}
          <mesh position={[0, 1.15, 0.55]}>
            <boxGeometry args={[0.05, 2.25, 1.1]} />
            <meshStandardMaterial
              color="#7dd3fc"
              transparent
              opacity={0.34}
              roughness={0.18}
            />
          </mesh>
          {/* Door Handle */}
          <mesh position={[door.side === "left" ? 0.04 : -0.04, 1.05, 0.95]}>
            <boxGeometry args={[0.03, 0.24, 0.05]} />
            <meshStandardMaterial color="#f59e0b" metalness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Workstations + 31 Employees */}
      {baseAssignments.map((item, idx) => {
        const { agent, workSpot, effectiveActivity } = item;
        const isPublisher = agent.id === "tiktok-publisher";
        const isLocked = isPublisher && agent.role.toLowerCase().includes("terkunci");
        const statusColor = getStatusColor(agent.status, isLocked);
        const activityColor = getActivityAccent(effectiveActivity);
        const isSelected = selectedAgentId === agent.id;
        const isHighlighted =
          highlightedActivity !== "ALL" &&
          (effectiveActivity === highlightedActivity ||
            agent.activity === highlightedActivity);

        const isWorkingAtDesk =
          workSpot.pose === "desk" &&
          (agent.status === "WORKING" || effectiveActivity === "Kerja");

        const { speechText, thoughtText } = computeSpeechAndThought(
          agent,
          idx,
          effectiveActivity,
          item.gameRole
        );

        return (
          <group key={agent.id}>
            <WorkstationFurniture
              spot={workSpot}
              isLit={isWorkingAtDesk}
              activeScreenTex={activeScreenTex}
              offScreenTex={offScreenTex}
              isPublisher={isPublisher}
              isLocked={isLocked}
            />

            <group
              name={`agent-${agent.id}`}
              ref={(el) => {
                groupRefs.current[agent.id] = el;
              }}
              position={item.homePos}
              rotation={[0, item.homeRotY, 0]}
              onClick={(e) => {
                e.stopPropagation();
                onSelectAgent(agent);
              }}
            >
              {(isSelected || isHighlighted || agent.status !== "IDLE") && (
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.062, 0]}>
                  <ringGeometry args={[0.52, isSelected ? 0.72 : 0.65, 24]} />
                  <meshStandardMaterial
                    color={
                      isSelected
                        ? "#38bdf8"
                        : isHighlighted
                          ? activityColor
                          : statusColor
                    }
                    emissive={isSelected ? "#0284c7" : statusColor}
                    emissiveIntensity={1.1}
                    side={THREE.DoubleSide}
                    polygonOffset
                    polygonOffsetFactor={-6}
                    polygonOffsetUnits={-6}
                  />
                </mesh>
              )}

              <HumanAvatar agent={agent} statusColor={statusColor} />

              <TextPillBillboard
                text={agent.name}
                subtext={`${effectiveActivity}${isLocked ? " • LOCKED" : agent.status !== "IDLE" ? ` • ${agent.status}` : ""}`}
                speechText={speechText}
                thoughtText={thoughtText}
                position={[0, isPublisher ? 2.25 : 1.85, 0]}
                scale={[1.42, 0.4]}
                borderColor={isSelected ? "#38bdf8" : statusColor}
                dotColor={activityColor}
                onClick={() => onSelectAgent(agent)}
              />
            </group>
          </group>
        );
      })}
    </>
  );
}

// Glass wall with real doorway cutouts so no solid glass blocks doors!
function PartitionWithDoorways({
  x,
  y,
  doorZs,
}: {
  x: number;
  y: number;
  doorZs: number[];
}) {
  // Partition spans z: -6.1 to +3.7
  const sorted = [...doorZs].sort((a, b) => a - b);
  const segments: Array<{ zCenter: number; length: number }> = [];
  let cursor = -6.1;
  for (const dz of sorted) {
    const gapStart = dz - 0.58;
    const gapEnd = dz + 0.58;
    if (gapStart > cursor) {
      segments.push({
        zCenter: (cursor + gapStart) / 2,
        length: gapStart - cursor,
      });
    }
    cursor = gapEnd;
  }
  if (3.7 > cursor) {
    segments.push({
      zCenter: (cursor + 3.7) / 2,
      length: 3.7 - cursor,
    });
  }

  return (
    <group>
      {segments.map((seg, i) => (
        <mesh key={i} position={[x, y + 1.35, seg.zCenter]}>
          <boxGeometry args={[0.06, 2.7, seg.length]} />
          <meshStandardMaterial color="#bae6fd" transparent opacity={0.2} roughness={0.18} />
        </mesh>
      ))}
    </group>
  );
}

const FloorDeck = memo(function FloorDeck({
  y,
  label,
  accent,
  leftDoorZs,
  rightDoorZs,
  onSelectFloor,
}: {
  y: number;
  label: string;
  accent: string;
  leftDoorZs: number[];
  rightDoorZs: number[];
  onSelectFloor?: () => void;
}) {
  const floorNum: 1 | 2 | 3 = y === 0 ? 1 : y < 4 ? 2 : 3;
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, -0.125, 0]} receiveShadow>
        <boxGeometry args={[18.4, 0.2, 13.6]} />
        <meshStandardMaterial color="#161f3b" roughness={0.65} metalness={0.15} />
      </mesh>
      <mesh position={[0, -0.2, 6.81]}>
        <boxGeometry args={[18.4, 0.04, 0.04]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.85}
        />
      </mesh>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.7, 13.2]} />
        <meshStandardMaterial
          color="#1e294f"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh position={[0, 1.45, -6.7]}>
        <boxGeometry args={[18.4, 2.9, 0.18]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
      </mesh>
      <mesh position={[-9.15, 1.45, 0]}>
        <boxGeometry args={[0.1, 2.9, 13.4]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.15} roughness={0.2} />
      </mesh>
      <mesh position={[9.15, 1.45, 0]}>
        <boxGeometry args={[0.1, 2.9, 13.4]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.15} roughness={0.2} />
      </mesh>

      {/* Widened Corridor Glass Partitions WITH REAL DOORWAYS */}
      <PartitionWithDoorways x={-2.4} y={0} doorZs={leftDoorZs} />
      <PartitionWithDoorways x={2.4} y={0} doorZs={rightDoorZs} />

      <mesh position={[-5.775, 1.0, 3.7]}>
        <boxGeometry args={[6.75, 2.0, 0.06]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.2} roughness={0.2} />
      </mesh>
      <mesh position={[5.775, 1.0, 3.7]}>
        <boxGeometry args={[6.75, 2.0, 0.06]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.2} roughness={0.2} />
      </mesh>

      <TextPillBillboard
        text={label}
        position={[-10.4, 1.2, 4.4]}
        scale={[1.7, 0.42]}
        borderColor={accent}
        bgColor="rgba(15, 23, 42, 0.95)"
        onClick={onSelectFloor}
      />

      <PottedPlant position={[-8.6, 0, 6.2]} />
      <PottedPlant position={[-2.7, 0, 6.2]} />
      <PottedPlant position={[2.7, 0, 6.2]} />
      <PottedPlant position={[8.6, 0, 6.2]} />
      <WaterDispenser position={[-2.9, 0, 4.6]} />

      {/* Central Corridor White Back Wall: Work Whiteboard + Clock Directly Above */}
      <CorridorWorkWhiteboard floor={floorNum} position={[0, 1.02, -6.58]} />
      {floorNum === 2 ? (
        <CorridorAnalogClock position={[0, 2.18, -6.57]} />
      ) : (
        <CorridorDigitalClock position={[0, 2.18, -6.57]} />
      )}
    </group>
  );
});

function OfficeBuilding3D({
  onSelectRoom,
  onSelectPreset,
}: {
  onSelectRoom: (roomId: RoomId) => void;
  onSelectPreset: (preset: CameraPreset) => void;
}) {
  const [tvTick, setTvTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTvTick((prev) => (prev + 1) % 100);
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <group>
      {/* LANTAI 3 (y = 6.4) */}
      <FloorDeck
        y={6.4}
        label="LANTAI 3"
        accent="#a855f7"
        leftDoorZs={[-2.2, 1.5]}
        rightDoorZs={[-4.2, 0.9]}
        onSelectFloor={() => onSelectPreset("floor3")}
      />
      {/* Ruang Game (clickable) */}
      <mesh
        position={[-7.05, 6.425, -2.5]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Ruang Game");
        }}
      >
        <planeGeometry args={[4.0, 7.0]} />
        <meshStandardMaterial
          color="#141129"
          roughness={0.6}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      {[-7.5, -6.7].map((ax, i) => (
        <mesh key={i} position={[ax, 7.15, -5.8]} castShadow>
          <boxGeometry args={[0.65, 1.45, 0.6]} />
          <meshStandardMaterial
            color={i === 0 ? "#7c3aed" : "#06b6d4"}
            emissive={i === 0 ? "#5b21b6" : "#0e7490"}
            emissiveIntensity={0.35}
          />
        </mesh>
      ))}
      {/* 3-Seater Gaming Sofa at [-6.65, 6.4, 0.35] facing Pingpong Table */}
      <PlushSofa position={[-6.65, 6.4, 0.35]} rotationY={Math.PI} color="#581c87" width={2.65} />
      <TextPillBillboard
        text="Ruang Game"
        position={[-7.0, 8.95, -2.8]}
        scale={[1.65, 0.38]}
        borderColor="#a855f7"
        onClick={() => onSelectRoom("Ruang Game")}
      />

      {/* Wall TVs on Lantai 3 (STRICTLY mounted on white back wall z=-6.56!) */}
      <WallTvDisplay position={[-6.9, 8.1, -6.56]} kind="game-scores" tick={tvTick} />
      <WallTvDisplay position={[-3.72, 8.1, -6.56]} kind="ceo-kpi" tick={tvTick} />
      <WallTvDisplay position={[4.95, 8.05, -6.56]} kind="karaoke-lyrics" tick={tvTick} />

      {/* RUANG KARAOKE (Back-Right Lantai 3, z in [-6.6, -2.1], TV on white wall + Speakers + Sofa + Mic Stand!) */}
      <mesh
        position={[5.775, 6.425, -4.35]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Ruang Karaoke");
        }}
      >
        <planeGeometry args={[6.75, 4.4]} />
        <meshStandardMaterial
          color="#1a1033"
          roughness={0.6}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        position={[4.95, 6.448, -4.9]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Ruang Karaoke");
        }}
      >
        <planeGeometry args={[3.6, 2.0]} />
        <meshStandardMaterial
          color="#7c3aed"
          emissive="#5b21b6"
          emissiveIntensity={0.25}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      {/* Glass Divider between Ruang Karaoke and Studio Suara */}
      <mesh position={[5.775, 7.75, -2.1]}>
        <boxGeometry args={[6.75, 2.7, 0.06]} />
        <meshStandardMaterial color="#bae6fd" transparent opacity={0.22} roughness={0.2} />
      </mesh>
      {/* Two Tall Party Speakers flanking the Karaoke TV */}
      {[3.15, 6.75].map((sx, idx) => (
        <group key={idx} position={[sx, 7.05, -6.15]}>
          <mesh castShadow>
            <boxGeometry args={[0.55, 1.3, 0.45]} />
            <meshStandardMaterial color="#0f172a" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0.28, 0.23]}>
            <cylinderGeometry args={[0.16, 0.16, 0.03, 14]} />
            <meshStandardMaterial color="#d946ef" emissive="#c026d3" emissiveIntensity={0.7} />
          </mesh>
          <mesh position={[0, -0.22, 0.23]}>
            <cylinderGeometry args={[0.2, 0.2, 0.03, 14]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={0.7} />
          </mesh>
        </group>
      ))}
      {/* Stage Mic Stand */}
      <group position={[4.4, 6.4, -5.28]}>
        <mesh position={[0, 0.03, 0]}>
          <cylinderGeometry args={[0.18, 0.2, 0.05, 12]} />
          <meshStandardMaterial color="#334155" />
        </mesh>
        <mesh position={[0, 0.56, 0]}>
          <cylinderGeometry args={[0.02, 0.02, 1.05, 8]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.7} />
        </mesh>
        <mesh position={[0, 1.1, 0]}>
          <sphereGeometry args={[0.045, 10, 10]} />
          <meshStandardMaterial color="#f472b6" emissive="#db2777" emissiveIntensity={0.8} />
        </mesh>
      </group>
      {/* 3-Seater Karaoke Sofa facing Karaoke TV on white wall */}
      <PlushSofa position={[4.95, 6.4, -3.25]} rotationY={Math.PI} color="#6b21a8" width={2.65} />
      <TextPillBillboard
        text="Ruang Karaoke"
        position={[4.95, 9.0, -4.3]}
        scale={[1.85, 0.4]}
        borderColor="#d946ef"
        bgColor="rgba(15, 23, 42, 0.96)"
        onClick={() => onSelectRoom("Ruang Karaoke")}
      />

      {/* RUANG CEO PRIVASI (clickable) */}
      <mesh
        position={[-3.725, 6.435, -3.55]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Ruang CEO (Privasi)");
        }}
      >
        <planeGeometry args={[2.65, 5.7]} />
        <meshStandardMaterial
          color="#1e293b"
          roughness={0.5}
          polygonOffset
          polygonOffsetFactor={-3}
          polygonOffsetUnits={-3}
        />
      </mesh>
      <mesh position={[-5.05, 7.8, -3.55]}>
        <boxGeometry args={[0.08, 2.75, 5.8]} />
        <meshStandardMaterial color="#475569" transparent opacity={0.6} roughness={0.65} />
      </mesh>
      <mesh position={[-3.725, 7.8, -0.65]}>
        <boxGeometry args={[2.65, 2.75, 0.08]} />
        <meshStandardMaterial color="#475569" transparent opacity={0.6} roughness={0.65} />
      </mesh>
      <mesh position={[-3.725, 7.65, -0.6]}>
        <boxGeometry args={[2.67, 0.9, 0.02]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      <mesh position={[-5.06, 7.65, -3.55]}>
        <boxGeometry args={[0.02, 0.9, 5.82]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      <TextPillBillboard
        text="Ruang CEO (Privasi)"
        position={[-3.725, 9.0, -0.65]}
        scale={[2.15, 0.4]}
        borderColor="#f59e0b"
        bgColor="rgba(15, 23, 42, 0.96)"
        onClick={() => onSelectRoom("Ruang CEO (Privasi)")}
      />

      {/* L3 Studio Suara (Front-Right Lantai 3, z in [-2.1, 3.7]) */}
      <mesh
        position={[5.775, 6.425, 0.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Studio Suara");
        }}
      >
        <planeGeometry args={[6.7, 5.7]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        position={[4.2, 6.448, 0.8]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Studio Suara");
        }}
      >
        <planeGeometry args={[2.5, 4.6]} />
        <meshStandardMaterial
          color="#10b981"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      <TextPillBillboard
        text="Studio Suara"
        position={[5.775, 9.0, 0.9]}
        scale={[1.8, 0.4]}
        borderColor="#10b981"
        onClick={() => onSelectRoom("Studio Suara")}
      />
      {/* L3 Front-Right 3-Seater Waiting Sofa at [4.65, 6.4, 5.1] (NO TV on glass!) */}
      <PlushSofa position={[4.65, 6.4, 5.1]} rotationY={Math.PI} color="#334155" width={2.65} />

      {/* LANTAI 2 (y = 3.2) */}
      <FloorDeck
        y={3.2}
        label="LANTAI 2"
        accent="#f59e0b"
        leftDoorZs={[-1.0]}
        rightDoorZs={[-1.0]}
        onSelectFloor={() => onSelectPreset("floor2")}
      />
      <WallTvDisplay position={[-5.75, 4.9, -6.56]} kind="edit-queue" tick={tvTick} />
      <WallTvDisplay position={[5.75, 4.9, -6.56]} kind="motion-board" tick={tvTick} />

      <mesh
        position={[-5.775, 3.225, -1.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Ruang Editing");
        }}
      >
        <planeGeometry args={[6.7, 9.6]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        position={[-4.4, 3.248, -1.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Ruang Editing");
        }}
      >
        <planeGeometry args={[2.4, 7.6]} />
        <meshStandardMaterial
          color="#f97316"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      <TextPillBillboard
        text="Ruang Editing"
        position={[-5.75, 5.8, -0.5]}
        scale={[1.8, 0.4]}
        borderColor="#f97316"
        onClick={() => onSelectRoom("Ruang Editing")}
      />

      <mesh
        position={[5.775, 3.225, -1.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Studio Motion");
        }}
      >
        <planeGeometry args={[6.7, 9.6]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        position={[4.4, 3.248, -1.0]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Studio Motion");
        }}
      >
        <planeGeometry args={[2.4, 7.6]} />
        <meshStandardMaterial
          color="#facc15"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      <TextPillBillboard
        text="Studio Motion"
        position={[5.75, 5.8, -0.5]}
        scale={[1.8, 0.4]}
        borderColor="#eab308"
        onClick={() => onSelectRoom("Studio Motion")}
      />

      {/* L2 Coffee Bar + 4 Bar Stools + 2-Seater Coffee Sofa (Left Front) */}
      <mesh position={[-4.0, 3.6, 5.85]} castShadow>
        <boxGeometry args={[2.9, 0.8, 0.65]} />
        <meshStandardMaterial color="#78350f" roughness={0.55} />
      </mesh>
      <BarStoolMesh position={[-5.05, 3.2, 5.0]} />
      <BarStoolMesh position={[-4.35, 3.2, 5.0]} />
      <BarStoolMesh position={[-3.65, 3.2, 5.0]} />
      <BarStoolMesh position={[-2.95, 3.2, 5.0]} />
      <PlushSofa position={[-6.85, 3.2, 5.1]} rotationY={Math.PI} color="#78350f" width={2.15} />

      {/* L2 Dining Table + 6 Chairs (Right Front) */}
      <mesh position={[4.65, 3.56, 5.2]} castShadow>
        <boxGeometry args={[2.7, 0.68, 0.85]} />
        <meshStandardMaterial color="#92400e" roughness={0.55} />
      </mesh>
      <OfficeChairMesh position={[3.8, 3.2, 4.55]} rotationY={0} />
      <OfficeChairMesh position={[4.65, 3.2, 4.55]} rotationY={0} />
      <OfficeChairMesh position={[5.5, 3.2, 4.55]} rotationY={0} />
      <OfficeChairMesh position={[3.8, 3.2, 5.85]} rotationY={Math.PI} />
      <OfficeChairMesh position={[4.65, 3.2, 5.85]} rotationY={Math.PI} />
      <OfficeChairMesh position={[5.5, 3.2, 5.85]} rotationY={Math.PI} />
      <TextPillBillboard
        text="Pantry & Istirahat"
        position={[-4.0, 4.9, 5.2]}
        scale={[1.85, 0.38]}
        borderColor="#d97706"
        onClick={() => onSelectRoom("Pantry & Istirahat")}
      />

      {/* LANTAI 1 (y = 0.0) */}
      <FloorDeck
        y={0}
        label="LANTAI 1"
        accent="#06b6d4"
        leftDoorZs={[-1.2]}
        rightDoorZs={[-0.5]}
        onSelectFloor={() => onSelectPreset("floor1")}
      />
      <WallTvDisplay position={[-5.75, 1.7, -6.56]} kind="research-chart" tick={tvTick} />
      <WallTvDisplay position={[5.75, 1.7, -6.56]} kind="qc-notice" tick={tvTick} />

      <mesh
        position={[-5.775, 0.025, -1.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Riset & Analisis");
        }}
      >
        <planeGeometry args={[6.7, 9.6]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        position={[-5.15, 0.048, -1.4]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Riset & Analisis");
        }}
      >
        <planeGeometry args={[4.4, 5.2]} />
        <meshStandardMaterial
          color="#06b6d4"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      <TextPillBillboard
        text="Riset & Analisis"
        position={[-5.75, 2.6, -0.5]}
        scale={[1.95, 0.4]}
        borderColor="#06b6d4"
        onClick={() => onSelectRoom("Riset & Analisis")}
      />

      <mesh
        position={[5.775, 0.025, -1.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("SEO, Naskah & QC");
        }}
      >
        <planeGeometry args={[6.7, 9.6]} />
        <meshStandardMaterial
          color="#e2e8f0"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
      <mesh
        position={[5.25, 0.048, -0.4]}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("SEO, Naskah & QC");
        }}
      >
        <planeGeometry args={[4.6, 6.2]} />
        <meshStandardMaterial
          color="#f43f5e"
          roughness={0.7}
          polygonOffset
          polygonOffsetFactor={-5}
          polygonOffsetUnits={-5}
        />
      </mesh>
      <TextPillBillboard
        text="SEO, Naskah & QC"
        position={[5.75, 2.6, -0.5]}
        scale={[2.05, 0.4]}
        borderColor="#f43f5e"
        onClick={() => onSelectRoom("SEO, Naskah & QC")}
      />

      {/* L1 Front-Right 3-Seater Waiting Sofa at [4.65, 0, 5.1] (NO TV on glass!) */}
      <PlushSofa position={[4.65, 0, 5.1]} rotationY={Math.PI} color="#334155" width={2.65} />

      {/* L1 Lobby Reception Desk */}
      <RoundedBox
        args={[2.1, 0.82, 0.62]}
        radius={0.05}
        position={[-5.2, 0.41, 6.0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRoom("Lobby Resepsionis");
        }}
      >
        <meshStandardMaterial color="#7c3aed" roughness={0.45} />
      </RoundedBox>
      <TextPillBillboard
        text="Lobby Resepsionis"
        position={[-5.2, 1.85, 6.0]}
        scale={[1.85, 0.38]}
        borderColor="#8b5cf6"
        onClick={() => onSelectRoom("Lobby Resepsionis")}
      />
    </group>
  );
}

export default function OfficeScene({
  agents,
  latestMemo,
  selectedAgentId,
  highlightedActivity,
  focusTarget,
  onSelectAgent,
  onSelectRoom,
  onSelectPreset,
}: OfficeSceneProps) {
  const [webglSupported] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      const canvas = document.createElement("canvas");
      return Boolean(
        window.WebGLRenderingContext &&
          (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
      );
    } catch {
      return false;
    }
  });

  if (!webglSupported) {
    return (
      <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-6 text-center text-slate-200">
        <p className="text-sm font-semibold">WebGL tidak aktif di browser ini</p>
        <p className="mt-1 text-xs text-slate-400">
          Status 31 karyawan tetap tersinkronisasi secara real-time di panel aktivitas.
        </p>
      </div>
    );
  }

  const isOverview =
    focusTarget.kind === "preset" && focusTarget.preset === "overview";

  return (
    <div className="relative h-full w-full min-h-[340px] sm:min-h-[480px] overflow-hidden rounded-xl bg-[#070b14]">
      {/* Quick Floor & Whole-Office Camera HUD Overlay */}
      <div className="pointer-events-auto absolute left-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/80 px-2 py-1.5 backdrop-blur-md">
        {(
          [
            { id: "overview", label: "Seluruh Kantor" },
            { id: "floor1", label: "Lantai 1" },
            { id: "floor2", label: "Lantai 2" },
            { id: "floor3", label: "Lantai 3" },
          ] as const
        ).map((item) => {
          const active =
            focusTarget.kind === "preset" && focusTarget.preset === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPreset(item.id)}
              className={`rounded-lg px-2 py-0.5 text-[10px] font-semibold transition-colors sm:text-[11px] ${
                active
                  ? "bg-sky-500 text-slate-950"
                  : "bg-slate-900 text-slate-300 hover:bg-slate-800"
              }`}
            >
              {item.label}
            </button>
          );
        })}
        {!isOverview && (
          <button
            type="button"
            onClick={() => onSelectPreset("overview")}
            className="rounded-lg border border-emerald-500/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 hover:bg-emerald-500/30 sm:text-[11px]"
          >
            Kembali ke Semua Lantai
          </button>
        )}
      </div>

      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 1.5]}
        camera={{ position: [0, 14.4, 21.0], fov: 40, near: 1.2, far: 95 }}
      >
        <color attach="background" args={["#070b14"]} />
        <fog attach="fog" args={["#070b14", 30, 62]} />

        <ambientLight intensity={0.9} />
        <directionalLight
          position={[10, 24, 18]}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={512}
          shadow-mapSize-height={512}
        />
        <pointLight position={[-4, 8.6, 0]} intensity={0.9} color="#c084fc" />
        <pointLight position={[0, 5.4, 2]} intensity={0.8} color="#fef3c7" />
        <pointLight position={[0, 2.2, 2]} intensity={0.8} color="#e0f2fe" />

        <OfficeBuilding3D
          onSelectRoom={onSelectRoom}
          onSelectPreset={onSelectPreset}
        />
        <MemoSignalBeam latestMemo={latestMemo} />
        <OfficeWorldSimulation
          agents={agents}
          latestMemo={latestMemo}
          selectedAgentId={selectedAgentId}
          highlightedActivity={highlightedActivity}
          onSelectAgent={onSelectAgent}
        />

        <CameraRig focusTarget={focusTarget} />
      </Canvas>
    </div>
  );
}
