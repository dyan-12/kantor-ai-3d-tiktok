"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type {
  AgentActivity,
  AgentRecord,
  AgentStatus,
  OfficeMemoRecord,
} from "@/types/agency";

export type CameraPreset = "overview" | "floor3" | "floor2" | "floor1" | "qc";

interface OfficeSceneProps {
  agents: AgentRecord[];
  latestMemo: OfficeMemoRecord | null;
  selectedAgentId: string | null;
  highlightedActivity: AgentActivity | "ALL";
  onSelectAgent: (agent: AgentRecord) => void;
  cameraPreset: CameraPreset;
}

interface WorkSpot {
  position: [number, number, number];
  rotationY: number;
  pose: "desk" | "standing" | "lounge";
}

const FLOOR_Y: Record<number, number> = {
  1: 0,
  2: 3.2,
  3: 6.4,
};

const WORK_SPOTS: Record<string, WorkSpot> = {
  // LANTAI 3 (y = 6.4) — CEO di Ruang Privasi (-3.2), Strategi di depan, Studio Suara di kanan
  "ceo-orchestrator": {
    position: [-3.2, 6.4, -2.6],
    rotationY: 0,
    pose: "desk",
  },
  "creative-director": {
    position: [-3.2, 6.4, 1.8],
    rotationY: Math.PI,
    pose: "desk",
  },
  "strategy-advisor": {
    position: [-6.4, 6.4, 1.6],
    rotationY: Math.PI / 2,
    pose: "desk",
  },
  "audio-engineer-1": {
    position: [6.4, 6.4, -3.4],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },
  "audio-engineer-2": {
    position: [6.4, 6.4, -1.2],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },
  "audio-engineer-3": {
    position: [6.4, 6.4, 1.0],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },

  // LANTAI 2 (y = 3.2) — Editing kiri hadap kanan, Motion kanan hadap kiri
  "video-editor": {
    position: [-6.4, 3.2, -3.8],
    rotationY: Math.PI / 2,
    pose: "desk",
  },
  "video-editor-2": {
    position: [-6.4, 3.2, -1.8],
    rotationY: Math.PI / 2,
    pose: "desk",
  },
  "video-editor-3": {
    position: [-6.4, 3.2, 0.2],
    rotationY: Math.PI / 2,
    pose: "desk",
  },
  "video-editor-4": {
    position: [-6.4, 3.2, 2.2],
    rotationY: Math.PI / 2,
    pose: "desk",
  },
  "motion-designer-1": {
    position: [6.4, 3.2, -3.8],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },
  "motion-designer-2": {
    position: [6.4, 3.2, -1.8],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },
  "motion-designer-3": {
    position: [6.4, 3.2, 0.2],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },
  "motion-designer-4": {
    position: [6.4, 3.2, 2.2],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },

  // LANTAI 1 (y = 0.0) — Berhadapan Depan (+Z) dan Belakang (-Z)
  "video-analyst": {
    position: [-6.2, 0, -2.8],
    rotationY: 0,
    pose: "desk",
  },
  "research-analyst-2": {
    position: [-3.4, 0, -2.8],
    rotationY: 0,
    pose: "desk",
  },
  "research-analyst-3": {
    position: [-6.2, 0, -0.4],
    rotationY: Math.PI,
    pose: "desk",
  },
  "research-analyst-4": {
    position: [-3.4, 0, -0.4],
    rotationY: Math.PI,
    pose: "desk",
  },
  "script-copywriter": {
    position: [3.2, 0, -2.8],
    rotationY: 0,
    pose: "desk",
  },
  "script-copywriter-2": {
    position: [6.0, 0, -2.8],
    rotationY: 0,
    pose: "desk",
  },
  "seo-specialist-1": {
    position: [3.2, 0, -0.4],
    rotationY: Math.PI,
    pose: "desk",
  },
  "seo-specialist-2": {
    position: [6.0, 0, -0.4],
    rotationY: Math.PI,
    pose: "desk",
  },
  "qc-approval-officer": {
    position: [3.2, 0, 2.0],
    rotationY: 0,
    pose: "desk",
  },
  "qc-assistant": {
    position: [6.0, 0, 2.0],
    rotationY: Math.PI,
    pose: "desk",
  },
  "tiktok-publisher": {
    position: [6.3, 0, 3.6],
    rotationY: -Math.PI / 2,
    pose: "desk",
  },

  // Operasional, Game, Pantry & Lounge
  "game-break-1": {
    position: [-6.9, 6.4, -2.1],
    rotationY: Math.PI / 2,
    pose: "standing",
  },
  "game-break-2": {
    position: [-5.6, 6.4, -3.5],
    rotationY: 0,
    pose: "standing",
  },
  "lounge-coffee-1": {
    position: [-3.6, 3.2, 4.9],
    rotationY: Math.PI,
    pose: "lounge",
  },
  "pantry-eat-1": {
    position: [4.6, 3.2, 4.9],
    rotationY: Math.PI,
    pose: "lounge",
  },
  "rest-break-1": {
    position: [5.0, 0, 5.1],
    rotationY: Math.PI,
    pose: "lounge",
  },
  "lobby-admin": {
    position: [-5.2, 0, 5.4],
    rotationY: 0,
    pose: "standing",
  },
};

const BREAK_SPOTS: Record<
  AgentActivity,
  Array<{ position: [number, number, number]; floor: number; rotationY: number; pose: "standing" | "lounge" }>
> = {
  "Main Game": [
    { position: [-7.2, 6.4, -2.1], floor: 3, rotationY: Math.PI / 2, pose: "standing" },
    { position: [-5.7, 6.4, -3.4], floor: 3, rotationY: 0, pose: "standing" },
    { position: [-7.3, 6.4, -4.6], floor: 3, rotationY: Math.PI, pose: "standing" },
    { position: [-6.3, 6.4, -4.6], floor: 3, rotationY: Math.PI, pose: "standing" },
    { position: [-6.6, 6.4, -0.4], floor: 3, rotationY: 0.4, pose: "lounge" },
  ],
  Ngopi: [
    { position: [-3.4, 3.2, 5.0], floor: 2, rotationY: Math.PI, pose: "lounge" },
    { position: [-4.8, 3.2, 5.0], floor: 2, rotationY: 0.5, pose: "standing" },
    { position: [-2.7, 0, 4.9], floor: 1, rotationY: 0.3, pose: "standing" },
    { position: [-2.7, 3.2, 4.5], floor: 2, rotationY: -0.4, pose: "standing" },
  ],
  Makan: [
    { position: [4.2, 3.2, 4.8], floor: 2, rotationY: Math.PI, pose: "lounge" },
    { position: [5.6, 3.2, 4.8], floor: 2, rotationY: -0.4, pose: "lounge" },
    { position: [3.2, 3.2, 5.6], floor: 2, rotationY: 0.4, pose: "lounge" },
    { position: [5.4, 3.2, 5.7], floor: 2, rotationY: Math.PI, pose: "lounge" },
  ],
  Istirahat: [
    { position: [5.0, 0, 5.0], floor: 1, rotationY: Math.PI, pose: "lounge" },
    { position: [3.8, 0, 5.0], floor: 1, rotationY: Math.PI, pose: "lounge" },
    { position: [5.0, 6.4, 5.0], floor: 3, rotationY: Math.PI, pose: "lounge" },
    { position: [4.0, 6.4, 5.0], floor: 3, rotationY: Math.PI, pose: "lounge" },
  ],
  Ngobrol: [
    { position: [-0.7, 0, 3.8], floor: 1, rotationY: Math.PI / 2, pose: "standing" },
    { position: [0.7, 0, 3.8], floor: 1, rotationY: -Math.PI / 2, pose: "standing" },
    { position: [-0.7, 3.2, -1.2], floor: 2, rotationY: Math.PI / 2, pose: "standing" },
    { position: [0.7, 3.2, -1.2], floor: 2, rotationY: -Math.PI / 2, pose: "standing" },
  ],
  Jalan: [
    { position: [-0.5, 0, -2.5], floor: 1, rotationY: 0, pose: "standing" },
    { position: [0.5, 3.2, 3.2], floor: 2, rotationY: Math.PI, pose: "standing" },
    { position: [-0.5, 6.4, 0.2], floor: 3, rotationY: 0, pose: "standing" },
  ],
  Kerja: [],
};

const SMALL_TALK_LINES = [
  "Kopi dulu yuk?",
  "Video AI 45s mantap!",
  "Lagi nunggu Bos Dyan",
  "Ada ide hook baru?",
  "Gas ke Ruang Game?",
  "Skor pingpong 11-8!",
  "Cek naskah yuk",
  "Siap eksekusi nih!",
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
      ctx.fillStyle = "#0b1222";
      ctx.fillRect(0, 0, 256, 144);
      // Top app bar
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, 0, 256, 18);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(8, 6, 32, 6);
      // Left sidebar
      ctx.fillStyle = "#111c33";
      ctx.fillRect(0, 18, 48, 126);
      // Video / Code preview window
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(56, 26, 122, 66);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(64, 34, 72, 8);
      ctx.fillStyle = "#a855f7";
      ctx.fillRect(64, 48, 96, 6);
      ctx.fillStyle = "#10b981";
      ctx.fillRect(64, 60, 56, 6);
      // Right inspector
      ctx.fillStyle = "#16223d";
      ctx.fillRect(184, 26, 64, 66);
      ctx.fillStyle = "#f59e0b";
      ctx.fillRect(190, 34, 46, 6);
      // Timeline tracks at bottom
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(56, 98, 192, 38);
      ctx.fillStyle = "#06b6d4";
      ctx.fillRect(62, 104, 84, 10);
      ctx.fillStyle = "#f97316";
      ctx.fillRect(150, 104, 72, 10);
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(62, 120, 130, 10);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function TextPillBillboard({
  text,
  subtext,
  bubbleText,
  position,
  scale = [1.65, 0.44],
  borderColor = "#334155",
  bgColor = "rgba(15, 23, 42, 0.92)",
  dotColor,
  onClick,
}: {
  text: string;
  subtext?: string;
  bubbleText?: string;
  position: [number, number, number];
  scale?: [number, number];
  borderColor?: string;
  bgColor?: string;
  dotColor?: string;
  onClick?: () => void;
}) {
  const heightPx = bubbleText ? 182 : subtext ? 124 : 84;
  const scaleY = bubbleText ? scale[1] * 1.55 : scale[1];

  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 460;
    canvas.height = heightPx;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let yOffset = 0;
      if (bubbleText) {
        drawRoundedRect(ctx, 26, 4, canvas.width - 52, 58, 20);
        ctx.fillStyle = "rgba(248, 250, 252, 0.96)";
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#38bdf8";
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#0f172a";
        ctx.font = "700 23px system-ui, -apple-system, sans-serif";
        ctx.fillText(bubbleText, canvas.width / 2, 33, canvas.width - 80);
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
  }, [text, subtext, bubbleText, borderColor, bgColor, dotColor, heightPx]);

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

function CameraRig({ preset }: { preset: CameraPreset }) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera, size } = useThree();
  const isNarrow = size.width < 640;
  const targetPos = useRef(new THREE.Vector3(0, 14.2, isNarrow ? 26.5 : 20.5));
  const lookAtPos = useRef(new THREE.Vector3(0, 3.6, 0.2));
  const animating = useRef(false);

  useEffect(() => {
    const distScale = isNarrow ? 1.28 : 1.0;
    if (preset === "overview") {
      targetPos.current.set(0, 14.2 * distScale, 20.5 * distScale);
      lookAtPos.current.set(0, 3.6, 0.2);
    } else if (preset === "floor3") {
      targetPos.current.set(0, 11.4 * distScale, 13.5 * distScale);
      lookAtPos.current.set(0, 7.0, 0);
    } else if (preset === "floor2") {
      targetPos.current.set(0, 8.0 * distScale, 13.8 * distScale);
      lookAtPos.current.set(0, 3.8, 0);
    } else if (preset === "floor1") {
      targetPos.current.set(0, 5.2 * distScale, 13.8 * distScale);
      lookAtPos.current.set(0, 0.8, 0);
    } else if (preset === "qc") {
      targetPos.current.set(5.4, 3.8, 8.2);
      lookAtPos.current.set(4.6, 0.8, 1.6);
    }
    animating.current = true;
  }, [preset, isNarrow]);

  useFrame((_, delta) => {
    if (!animating.current) return;
    const step = Math.min(1, delta * 3.6);
    camera.position.lerp(targetPos.current, step);
    if (controlsRef.current) {
      controlsRef.current.target.lerp(lookAtPos.current, step);
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(targetPos.current) < 0.08) {
      animating.current = false;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.08}
      minDistance={6}
      maxDistance={38}
      maxPolarAngle={Math.PI / 2 - 0.04}
      onStart={() => {
        animating.current = false;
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
      <mesh position={[0, 0.42, 0]} castShadow>
        <boxGeometry args={[0.32, 0.84, 0.32]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.13, 0.13, 0.36, 12]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.75}
          roughness={0.1}
        />
      </mesh>
    </group>
  );
}

function HumanAvatar({
  agent,
  pose,
  statusColor,
  isWalking,
}: {
  agent: AgentRecord;
  pose: "desk" | "standing" | "lounge";
  statusColor: string;
  isWalking: boolean;
}) {
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  const isStanding = pose === "standing" || isWalking;
  const isFemale = agent.gender === "female";
  const torsoW = isFemale ? 0.3 : 0.35;
  const hairColor = "#1f1b18";

  useFrame((_, delta) => {
    tRef.current += delta;
    const t = tRef.current;

    if (isWalking || agent.activity === "Jalan") {
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = Math.sin(t * 5) * 0.4;
        rightArmRef.current.rotation.x = -Math.sin(t * 5) * 0.4;
      }
      if (headRef.current) headRef.current.rotation.x = 0;
    } else if (agent.status === "WORKING" || agent.activity === "Kerja") {
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.95 + Math.sin(t * 9) * 0.16;
        rightArmRef.current.rotation.x = -0.95 + Math.cos(t * 9) * 0.16;
      }
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 1.8) * 0.08;
        headRef.current.rotation.x = 0.05;
      }
    } else if (agent.activity === "Istirahat") {
      // Gently nod head while resting / dozing ("zzz...")
      if (headRef.current) {
        headRef.current.rotation.x = 0.22 + Math.sin(t * 1.1) * 0.08;
      }
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.35;
        rightArmRef.current.rotation.x = -0.35;
      }
    } else if (agent.activity === "Main Game") {
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -0.7 + Math.sin(t * 5) * 0.45;
      }
      if (torsoRef.current) {
        torsoRef.current.position.x = Math.sin(t * 2.2) * 0.1;
      }
    } else if (agent.activity === "Ngobrol") {
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 2.8) * 0.28;
        headRef.current.rotation.x = 0;
      }
    } else if (agent.activity === "Ngopi" || agent.activity === "Makan") {
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -0.82 + Math.sin(t * 1.6) * 0.22;
      }
    } else {
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.35;
        rightArmRef.current.rotation.x = -0.35;
      }
    }
  });

  const seatY = isStanding ? 0.56 : 0.46;

  return (
    <group ref={torsoRef} position={[0, seatY, 0]}>
      {/* Legs */}
      {isStanding ? (
        <>
          <mesh position={[-0.09, -0.28, 0]} castShadow>
            <boxGeometry args={[0.11, 0.54, 0.13]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0.09, -0.28, 0]} castShadow>
            <boxGeometry args={[0.11, 0.54, 0.13]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
        </>
      ) : (
        <>
          <mesh position={[-0.09, 0.04, 0.15]} castShadow>
            <boxGeometry args={[0.11, 0.11, 0.32]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0.09, 0.04, 0.15]} castShadow>
            <boxGeometry args={[0.11, 0.11, 0.32]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[-0.09, -0.18, 0.26]} castShadow>
            <boxGeometry args={[0.1, 0.36, 0.11]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.09, -0.18, 0.26]} castShadow>
            <boxGeometry args={[0.1, 0.36, 0.11]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </>
      )}

      {/* Torso */}
      <RoundedBox
        args={[torsoW, 0.42, 0.21]}
        radius={0.05}
        position={[0, 0.27, 0]}
        castShadow
      >
        <meshStandardMaterial color={agent.shirtColor} roughness={0.5} />
      </RoundedBox>

      {/* ID Card + Lanyard on Chest */}
      {agent.hasIdCard && (
        <group position={[0, 0.32, 0.11]}>
          {/* Lanyard strap */}
          <mesh position={[-0.05, 0.08, 0]} rotation={[0, 0, -0.3]}>
            <boxGeometry args={[0.025, 0.18, 0.015]} />
            <meshStandardMaterial color="#0284c7" />
          </mesh>
          <mesh position={[0.05, 0.08, 0]} rotation={[0, 0, 0.3]}>
            <boxGeometry args={[0.025, 0.18, 0.015]} />
            <meshStandardMaterial color="#0284c7" />
          </mesh>
          {/* White ID Badge */}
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

      {/* Arms */}
      <mesh ref={leftArmRef} position={[-(torsoW / 2 + 0.05), 0.33, 0.07]} castShadow>
        <boxGeometry args={[0.085, 0.32, 0.085]} />
        <meshStandardMaterial color={agent.shirtColor} roughness={0.5} />
      </mesh>
      <mesh ref={rightArmRef} position={[torsoW / 2 + 0.05, 0.33, 0.07]} castShadow>
        <boxGeometry args={[0.085, 0.32, 0.085]} />
        <meshStandardMaterial color={agent.shirtColor} roughness={0.5} />
      </mesh>

      {/* Head + Hair / Hijab + Glasses + Accessories */}
      <group ref={headRef} position={[0, 0.64, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.16, 14, 14]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.5} />
        </mesh>

        {/* Hair Styles */}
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
            {/* Hair tie + ponytail */}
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
            {/* Flowing back hair */}
            <mesh position={[0, -0.09, -0.11]}>
              <boxGeometry args={[0.28, 0.3, 0.12]} />
              <meshStandardMaterial color={hairColor} roughness={0.65} />
            </mesh>
          </group>
        )}

        {/* Glasses */}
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

        {/* Accessories: Headset or Cap */}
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

        {/* Subtle status accent strip if no glasses */}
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
}

function WorkstationFurniture({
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
      {/* Desk */}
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
      {/* Keyboard on desk */}
      <mesh position={[0, 0.72, 0.44]}>
        <boxGeometry args={[0.42, 0.02, 0.16]} />
        <meshStandardMaterial color={isLit ? "#334155" : "#0f172a"} />
      </mesh>
      {/* Monitor: dark when standby, bright real-life workspace UI when working */}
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
            emissiveIntensity={isLit ? 1.25 : 0}
            roughness={0.2}
          />
        </mesh>
        {isLit && (
          <pointLight position={[0, 0, -0.35]} intensity={0.45} distance={2.2} color="#7dd3fc" />
        )}
      </group>
      {/* Rolling Chair */}
      <group position={[0, 0, 0]}>
        <mesh position={[0, 0.4, 0]}>
          <boxGeometry args={[0.4, 0.06, 0.38]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 0.66, -0.17]}>
          <boxGeometry args={[0.36, 0.44, 0.06]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.4, 8]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      </group>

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
}

interface RoamState {
  pos: THREE.Vector3;
  rotY: number;
  target: THREE.Vector3;
  targetFloor: number;
  targetRotY: number;
  currentFloor: number;
  phase: "AT_SPOT" | "TO_LIFT" | "ON_LIFT" | "TO_TARGET";
  nextChangeAt: number;
  bubbleIndex: number;
  isMoving: boolean;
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
  const groupRefs = useRef<Record<string, THREE.Group | null>>({});
  const roamMapRef = useRef<Record<string, RoamState>>({});
  const liftStateRef = useRef<{
    status: "IDLE" | "FETCHING" | "TRAVELING";
    riderId: string | null;
    cabinY: number;
    targetY: number;
  }>({
    status: "IDLE",
    riderId: null,
    cabinY: 0.75,
    targetY: 0.75,
  });
  const [bubbleTick, setBubbleTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setBubbleTick((prev) => (prev + 1) % 1000);
    }, 3500);
    return () => window.clearInterval(timer);
  }, []);

  // Compute target home spots based on Neon DB state
  const baseAssignments = useMemo(() => {
    const slotCursor: Record<AgentActivity, number> = {
      Kerja: 0,
      Ngobrol: 0,
      Makan: 0,
      Ngopi: 0,
      Istirahat: 0,
      "Main Game": 0,
      Jalan: 0,
    };

    return agents.map((agent) => {
      const workSpot = WORK_SPOTS[agent.id] ?? {
        position: [0, 0, 0] as [number, number, number],
        rotationY: 0,
        pose: "desk" as const,
      };

      const breakPool = BREAK_SPOTS[agent.activity];
      const useBreakArea =
        agent.status === "IDLE" &&
        agent.id !== "tiktok-publisher" &&
        agent.id !== "ceo-orchestrator" &&
        agent.id !== "lobby-admin" &&
        agent.activity !== "Kerja" &&
        breakPool.length > 0 &&
        workSpot.pose === "desk";

      if (useBreakArea) {
        const idx = slotCursor[agent.activity] % breakPool.length;
        slotCursor[agent.activity] += 1;
        const chosen = breakPool[idx];
        return {
          agent,
          workSpot,
          homePos: chosen.position,
          homeFloor: chosen.floor,
          homeRotY: chosen.rotationY,
          homePose: chosen.pose,
        };
      }

      return {
        agent,
        workSpot,
        homePos: workSpot.position,
        homeFloor: agent.floor,
        homeRotY: workSpot.rotationY,
        homePose: workSpot.pose,
      };
    });
  }, [agents]);

  // Initialize / sync roam state map when agents change
  useEffect(() => {
    const now = performance.now() / 1000;
    for (const item of baseAssignments) {
      const id = item.agent.id;
      const existing = roamMapRef.current[id];
      if (!existing) {
        roamMapRef.current[id] = {
          pos: new THREE.Vector3(...item.homePos),
          rotY: item.homeRotY,
          target: new THREE.Vector3(...item.homePos),
          targetFloor: item.homeFloor,
          targetRotY: item.homeRotY,
          currentFloor: item.homeFloor,
          phase: "AT_SPOT",
          nextChangeAt: now + 3 + Math.random() * 8,
          bubbleIndex: Math.floor(Math.random() * SMALL_TALK_LINES.length),
          isMoving: false,
        };
      } else if (
        item.agent.status !== "IDLE" ||
        item.agent.activity === "Kerja"
      ) {
        // Working / waiting agents return cleanly to their work desk
        existing.target.set(...item.workSpot.position);
        existing.targetFloor = item.agent.floor;
        existing.targetRotY = item.workSpot.rotationY;
        if (existing.currentFloor === item.agent.floor) {
          existing.phase = "TO_TARGET";
        } else if (liftStateRef.current.riderId === null) {
          existing.phase = "TO_LIFT";
          liftStateRef.current.riderId = id;
          liftStateRef.current.status = "FETCHING";
          liftStateRef.current.targetY =
            FLOOR_Y[existing.currentFloor] + 0.75;
        }
      }
    }
  }, [baseAssignments]);

  // Simulation loop: Event-driven lift & autonomous roaming
  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const lift = liftStateRef.current;

    // 1. Update Elevator Cabin ONLY when someone wants to ride
    if (lift.status !== "IDLE") {
      const diff = lift.targetY - lift.cabinY;
      if (Math.abs(diff) > 0.04) {
        lift.cabinY += Math.sign(diff) * Math.min(Math.abs(diff), delta * 2.6);
      } else {
        lift.cabinY = lift.targetY;
      }
      if (cabinRef.current) {
        cabinRef.current.position.y = lift.cabinY;
      }
    } else if (cabinRef.current) {
      cabinRef.current.position.y = lift.cabinY;
    }

    // 2. Move employees & trigger occasional cross-floor / corridor trips
    for (const item of baseAssignments) {
      const id = item.agent.id;
      const roam = roamMapRef.current[id];
      const grp = groupRefs.current[id];
      if (!roam || !grp) continue;

      const isIdleRoamer =
        item.agent.status === "IDLE" &&
        item.agent.activity !== "Kerja" &&
        item.agent.id !== "tiktok-publisher" &&
        item.agent.id !== "ceo-orchestrator";

      if (isIdleRoamer && roam.phase === "AT_SPOT" && t > roam.nextChangeAt) {
        roam.nextChangeAt = t + 7 + Math.random() * 9;
        // Occasionally pick another spot (including another floor via lift!)
        const wantLiftTrip =
          lift.riderId === null &&
          Math.random() < 0.45 &&
          (item.agent.activity === "Jalan" ||
            item.agent.activity === "Ngobrol" ||
            item.agent.activity === "Ngopi" ||
            item.agent.activity === "Main Game");

        if (wantLiftTrip) {
          const otherFloors = [1, 2, 3].filter((f) => f !== roam.currentFloor);
          const nextFloor =
            otherFloors[Math.floor(Math.random() * otherFloors.length)];
          const spotsOnFloor = Object.values(BREAK_SPOTS)
            .flat()
            .filter((s) => s.floor === nextFloor);
          const dest =
            spotsOnFloor.length > 0
              ? spotsOnFloor[Math.floor(Math.random() * spotsOnFloor.length)]
              : {
                  position: [
                    0.5 * (Math.random() > 0.5 ? 1 : -1),
                    FLOOR_Y[nextFloor],
                    3.2,
                  ] as [number, number, number],
                  floor: nextFloor,
                  rotationY: 0,
                  pose: "standing" as const,
                };
          roam.target.set(...dest.position);
          roam.targetFloor = dest.floor;
          roam.targetRotY = dest.rotationY;
          roam.phase = "TO_LIFT";
          lift.riderId = id;
          lift.status = "FETCHING";
          lift.targetY = FLOOR_Y[roam.currentFloor] + 0.75;
        } else {
          // Walk near own corridor / social area on same floor
          const floorY = FLOOR_Y[roam.currentFloor];
          if (item.agent.activity === "Jalan" || item.agent.activity === "Ngobrol") {
            roam.target.set(
              (Math.random() - 0.5) * 1.4,
              floorY,
              -2.5 + Math.random() * 7.2
            );
            roam.targetRotY = Math.random() * Math.PI * 2;
            roam.phase = "TO_TARGET";
          } else {
            roam.target.set(...item.homePos);
            roam.targetRotY = item.homeRotY;
            roam.phase = "TO_TARGET";
          }
        }
      }

      // Execute movement state machine
      if (roam.phase === "TO_LIFT") {
        const liftDoor = new THREE.Vector3(0, FLOOR_Y[roam.currentFloor], 1.6);
        const dist = roam.pos.distanceTo(liftDoor);
        if (dist > 0.12) {
          roam.isMoving = true;
          roam.pos.lerp(liftDoor, Math.min(1, delta * 2.4));
          roam.rotY = Math.atan2(
            liftDoor.x - roam.pos.x,
            liftDoor.z - roam.pos.z
          );
        } else if (
          Math.abs(lift.cabinY - (FLOOR_Y[roam.currentFloor] + 0.75)) < 0.08
        ) {
          roam.pos.copy(liftDoor);
          roam.phase = "ON_LIFT";
          lift.status = "TRAVELING";
          lift.targetY = FLOOR_Y[roam.targetFloor] + 0.75;
        }
      } else if (roam.phase === "ON_LIFT") {
        roam.isMoving = false;
        roam.pos.set(0, lift.cabinY - 0.75, 1.6);
        if (
          Math.abs(lift.cabinY - (FLOOR_Y[roam.targetFloor] + 0.75)) < 0.06
        ) {
          roam.currentFloor = roam.targetFloor;
          roam.pos.set(0, FLOOR_Y[roam.targetFloor], 2.7);
          roam.phase = "TO_TARGET";
          lift.status = "IDLE";
          lift.riderId = null;
        }
      } else if (roam.phase === "TO_TARGET") {
        const dist = roam.pos.distanceTo(roam.target);
        if (dist > 0.08) {
          roam.isMoving = true;
          roam.pos.lerp(roam.target, Math.min(1, delta * 2.5));
          roam.rotY = Math.atan2(
            roam.target.x - roam.pos.x,
            roam.target.z - roam.pos.z
          );
        } else {
          roam.pos.copy(roam.target);
          roam.rotY = roam.targetRotY;
          roam.isMoving = false;
          roam.phase = "AT_SPOT";
        }
      } else {
        roam.isMoving = false;
      }

      grp.position.copy(roam.pos);
      grp.rotation.y = roam.rotY;
    }
  });

  function computeBubbleText(agent: AgentRecord, idx: number): string | undefined {
    if (agent.status === "WAITING_APPROVAL") {
      return "Mohon konfirmasi Bos!";
    }
    if (agent.status === "WORKING" || agent.activity === "Kerja") {
      return agent.currentTask.length > 26
        ? `${agent.currentTask.slice(0, 24)}..`
        : agent.currentTask;
    }
    if (agent.activity === "Istirahat") {
      return "zzz...";
    }
    if (agent.activity === "Ngobrol") {
      if (latestMemo && (idx + bubbleTick) % 3 === 0) {
        return latestMemo.message.slice(0, 24) + "..";
      }
      return SMALL_TALK_LINES[(idx + bubbleTick) % SMALL_TALK_LINES.length];
    }
    if (agent.activity === "Ngopi") return "ngopi dulu...";
    if (agent.activity === "Makan") return "makan siang...";
    if (agent.activity === "Main Game") return "gas pingpong!";
    if (agent.activity === "Jalan") return "jalan bentar...";
    return undefined;
  }

  return (
    <>
      {/* Event-Driven Central Glass Elevator */}
      <group position={[0, 0, 1.6]}>
        <mesh position={[0, 4.8, 0]}>
          <boxGeometry args={[1.65, 9.6, 1.65]} />
          <meshPhysicalMaterial
            color="#a5f3fc"
            transparent
            opacity={0.18}
            roughness={0.1}
          />
        </mesh>
        {[
          [-0.8, 4.8, -0.8],
          [0.8, 4.8, -0.8],
          [-0.8, 4.8, 0.8],
          [0.8, 4.8, 0.8],
        ].map((pos, idx) => (
          <mesh key={idx} position={pos as [number, number, number]}>
            <boxGeometry args={[0.07, 9.6, 0.07]} />
            <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.3} />
          </mesh>
        ))}
        <group ref={cabinRef} position={[0, 0.75, 0]}>
          <RoundedBox args={[1.28, 1.32, 1.28]} radius={0.05}>
            <meshStandardMaterial
              color="#475569"
              emissive="#312e81"
              emissiveIntensity={0.4}
            />
          </RoundedBox>
          <mesh position={[0, 0.5, 0]}>
            <boxGeometry args={[1.05, 0.08, 1.05]} />
            <meshStandardMaterial
              color="#e0f2fe"
              emissive="#38bdf8"
              emissiveIntensity={1.2}
            />
          </mesh>
        </group>
      </group>

      {/* Workstations + 31 Employees */}
      {baseAssignments.map((item, idx) => {
        const { agent, workSpot } = item;
        const isPublisher = agent.id === "tiktok-publisher";
        const isLocked = isPublisher && agent.role.toLowerCase().includes("terkunci");
        const statusColor = getStatusColor(agent.status, isLocked);
        const activityColor = getActivityAccent(agent.activity);
        const isSelected = selectedAgentId === agent.id;
        const isHighlighted =
          highlightedActivity !== "ALL" && agent.activity === highlightedActivity;

        // Monitor lights up like real life when employee is working at their desk
        const isWorkingAtDesk =
          workSpot.pose === "desk" &&
          (agent.status === "WORKING" || agent.activity === "Kerja");

        const bubbleText = computeBubbleText(agent, idx);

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
                <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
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
                  />
                </mesh>
              )}

              <HumanAvatar
                agent={agent}
                pose={item.homePose}
                statusColor={statusColor}
                isWalking={agent.activity === "Jalan"}
              />

              <TextPillBillboard
                text={agent.name}
                subtext={`${agent.activity}${isLocked ? " • LOCKED" : agent.status !== "IDLE" ? ` • ${agent.status}` : ""}`}
                bubbleText={bubbleText}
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

function FloorDeck({
  y,
  label,
  accent,
}: {
  y: number;
  label: string;
  accent: string;
}) {
  return (
    <group position={[0, y, 0]}>
      <mesh position={[0, -0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[16.8, 0.2, 13.6]} />
        <meshStandardMaterial color="#161f3b" roughness={0.65} metalness={0.15} />
      </mesh>
      <mesh position={[0, -0.18, 6.81]}>
        <boxGeometry args={[16.8, 0.04, 0.04]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.85}
        />
      </mesh>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.1, 13.2]} />
        <meshStandardMaterial color="#1e294f" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.45, -6.7]}>
        <boxGeometry args={[16.8, 2.9, 0.18]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
      </mesh>
      <mesh position={[-8.35, 1.45, 0]}>
        <boxGeometry args={[0.1, 2.9, 13.4]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.16} />
      </mesh>
      <mesh position={[8.35, 1.45, 0]}>
        <boxGeometry args={[0.1, 2.9, 13.4]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.16} />
      </mesh>
      <mesh position={[-1.6, 1.35, -1.2]}>
        <boxGeometry args={[0.06, 2.7, 9.8]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>
      <mesh position={[1.6, 1.35, -1.2]}>
        <boxGeometry args={[0.06, 2.7, 9.8]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>
      <mesh position={[-4.95, 1.0, 3.7]}>
        <boxGeometry args={[6.6, 2.0, 0.06]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>
      <mesh position={[4.95, 1.0, 3.7]}>
        <boxGeometry args={[6.6, 2.0, 0.06]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>

      <TextPillBillboard
        text={label}
        position={[-9.7, 1.2, 4.4]}
        scale={[1.7, 0.42]}
        borderColor={accent}
        bgColor="rgba(15, 23, 42, 0.95)"
      />

      <PottedPlant position={[-7.8, 0, 6.2]} />
      <PottedPlant position={[-1.9, 0, 6.2]} />
      <PottedPlant position={[1.9, 0, 6.2]} />
      <PottedPlant position={[7.8, 0, 6.2]} />
      <WaterDispenser position={[-2.1, 0, 4.6]} />
      <RoundedBox args={[1.6, 0.45, 0.72]} radius={0.05} position={[5.0, 0.25, 5.2]}>
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </RoundedBox>
    </group>
  );
}

function OfficeBuilding3D() {
  return (
    <group>
      {/* LANTAI 3 (y = 6.4): Kiri Belakang = Ruang Game | Kiri Tengah = Ruang CEO (Privasi) | Kanan = Studio Suara */}
      <FloorDeck y={6.4} label="LANTAI 3" accent="#a855f7" />

      {/* Game Room Floor (far left back) */}
      <mesh position={[-6.55, 6.41, -2.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.3, 7.0]} />
        <meshStandardMaterial color="#141129" roughness={0.6} />
      </mesh>
      {/* Pingpong Table */}
      <group position={[-6.4, 6.4, -2.1]}>
        <mesh position={[0, 0.56, 0]} castShadow>
          <boxGeometry args={[1.5, 0.08, 1.0]} />
          <meshStandardMaterial color="#15803d" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.65, 0]}>
          <boxGeometry args={[0.04, 0.14, 1.02]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <boxGeometry args={[1.0, 0.52, 0.65]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      </group>
      {/* Arcade Cabinets */}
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
      <TextPillBillboard
        text="Ruang Game"
        position={[-6.6, 8.95, -2.8]}
        scale={[1.65, 0.38]}
        borderColor="#a855f7"
      />

      {/* RUANG CEO PRIVASI (Enclosed Frosted Privacy Glass Suite at [-4.85 to -1.65, z: -6.5 to -0.6]) */}
      <mesh position={[-3.25, 6.42, -3.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.1, 5.7]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
      {/* Frosted Privacy Glass Walls around CEO Office */}
      <mesh position={[-4.85, 7.8, -3.55]}>
        <boxGeometry args={[0.08, 2.75, 5.8]} />
        <meshPhysicalMaterial
          color="#475569"
          transparent
          opacity={0.62}
          roughness={0.65}
        />
      </mesh>
      {/* Privacy Front Glass + Door + Frosted Stripes */}
      <mesh position={[-3.25, 7.8, -0.65]}>
        <boxGeometry args={[3.2, 2.75, 0.08]} />
        <meshPhysicalMaterial
          color="#475569"
          transparent
          opacity={0.62}
          roughness={0.65}
        />
      </mesh>
      {/* Privacy Frosted Band across CEO Glass */}
      <mesh position={[-3.25, 7.65, -0.6]}>
        <boxGeometry args={[3.22, 0.9, 0.02]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      <mesh position={[-4.86, 7.65, -3.55]}>
        <boxGeometry args={[0.02, 0.9, 5.82]} />
        <meshStandardMaterial color="#334155" roughness={0.8} />
      </mesh>
      {/* Private Door Frame */}
      <mesh position={[-1.58, 7.5, -2.5]}>
        <boxGeometry args={[0.1, 2.2, 0.9]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <TextPillBillboard
        text="Ruang CEO (Privasi)"
        position={[-3.25, 9.0, -0.65]}
        scale={[2.15, 0.4]}
        borderColor="#f59e0b"
        bgColor="rgba(15, 23, 42, 0.96)"
      />

      {/* L3 Sayap Kanan: Studio Suara (Green Carpet) */}
      <mesh position={[4.95, 6.41, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.5, 9.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
      </mesh>
      <mesh position={[4.2, 6.42, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 7.4]} />
        <meshStandardMaterial color="#10b981" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Studio Suara"
        position={[4.95, 9.0, -0.5]}
        scale={[1.8, 0.4]}
        borderColor="#10b981"
      />

      {/* LANTAI 2 (y = 3.2): Editing kiri + Studio Motion kanan + Pantry depan */}
      <FloorDeck y={3.2} label="LANTAI 2" accent="#f59e0b" />
      <mesh position={[-4.95, 3.21, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.5, 9.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
      </mesh>
      <mesh position={[-4.1, 3.22, -1.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.4, 7.6]} />
        <meshStandardMaterial color="#f97316" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Ruang Editing"
        position={[-4.95, 5.8, -0.5]}
        scale={[1.8, 0.4]}
        borderColor="#f97316"
      />
      <mesh position={[4.95, 3.21, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.5, 9.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
      </mesh>
      <mesh position={[4.1, 3.22, -1.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.4, 7.6]} />
        <meshStandardMaterial color="#facc15" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Studio Motion"
        position={[4.95, 5.8, -0.5]}
        scale={[1.8, 0.4]}
        borderColor="#eab308"
      />
      <mesh position={[-4.1, 3.55, 5.1]} castShadow>
        <boxGeometry args={[2.2, 0.65, 0.85]} />
        <meshStandardMaterial color="#92400e" roughness={0.6} />
      </mesh>
      <mesh position={[4.9, 3.55, 5.2]} castShadow>
        <boxGeometry args={[2.4, 0.65, 0.9]} />
        <meshStandardMaterial color="#78350f" roughness={0.6} />
      </mesh>
      <TextPillBillboard
        text="Pantry & Istirahat"
        position={[-4.1, 4.75, 5.1]}
        scale={[1.85, 0.38]}
        borderColor="#d97706"
      />

      {/* LANTAI 1 (y = 0.0): Riset & Analisis kiri + SEO/Naskah/QC kanan + Lobby Ungu */}
      <FloorDeck y={0} label="LANTAI 1" accent="#06b6d4" />
      <mesh position={[-4.95, 0.01, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.5, 9.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
      </mesh>
      <mesh position={[-4.9, 0.02, -1.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 5.2]} />
        <meshStandardMaterial color="#06b6d4" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Riset & Analisis"
        position={[-4.95, 2.6, -0.5]}
        scale={[1.95, 0.4]}
        borderColor="#06b6d4"
      />
      <mesh position={[4.95, 0.01, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.5, 9.6]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.7} />
      </mesh>
      <mesh position={[4.8, 0.02, -0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.6, 6.2]} />
        <meshStandardMaterial color="#f43f5e" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="SEO, Naskah & QC"
        position={[4.95, 2.6, -0.5]}
        scale={[2.05, 0.4]}
        borderColor="#f43f5e"
      />
      <RoundedBox args={[2.1, 0.82, 0.62]} radius={0.05} position={[-5.2, 0.41, 6.0]}>
        <meshStandardMaterial color="#7c3aed" roughness={0.45} />
      </RoundedBox>
      <TextPillBillboard
        text="Lobby Resepsionis"
        position={[-5.2, 1.85, 6.0]}
        scale={[1.85, 0.38]}
        borderColor="#8b5cf6"
      />
    </group>
  );
}

export default function OfficeScene({
  agents,
  latestMemo,
  selectedAgentId,
  highlightedActivity,
  onSelectAgent,
  cameraPreset,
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

  return (
    <div className="relative h-full w-full min-h-[340px] sm:min-h-[480px] overflow-hidden rounded-xl bg-[#070b14]">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ position: [0, 14.2, 20.5], fov: 40 }}
      >
        <color attach="background" args={["#070b14"]} />
        <fog attach="fog" args={["#070b14", 30, 62]} />

        <ambientLight intensity={0.85} />
        <directionalLight
          position={[10, 24, 18]}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight position={[-4, 8.6, 0]} intensity={0.9} color="#c084fc" />
        <pointLight position={[0, 5.4, 2]} intensity={0.8} color="#fef3c7" />
        <pointLight position={[0, 2.2, 2]} intensity={0.8} color="#e0f2fe" />

        <OfficeBuilding3D />
        <MemoSignalBeam latestMemo={latestMemo} />
        <OfficeWorldSimulation
          agents={agents}
          latestMemo={latestMemo}
          selectedAgentId={selectedAgentId}
          highlightedActivity={highlightedActivity}
          onSelectAgent={onSelectAgent}
        />

        <CameraRig preset={cameraPreset} />
      </Canvas>
    </div>
  );
}
