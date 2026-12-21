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

interface SpotPose {
  position: [number, number, number];
  rotationY: number;
  shirt: string;
  hair: string;
  hijab?: boolean;
  pose: "desk" | "standing" | "lounge";
}

// Rotations:
//  0           -> facing +Z (depan)
//  Math.PI     -> facing -Z (belakang)
//  Math.PI/2   -> facing +X (kanan, ke koridor tengah)
// -Math.PI/2   -> facing -X (kiri, ke koridor tengah)
const WORK_SPOTS: Record<string, SpotPose> = {
  // LANTAI 3 (y = 6.4) — Sayap Kiri (CEO & Strategi) + Sayap Kanan (Studio Suara menghadap kiri)
  "ceo-orchestrator": {
    position: [-3.8, 6.4, 1.8],
    rotationY: 0, // menghadap depan (+Z)
    shirt: "#1e293b",
    hair: "#334155",
    pose: "desk",
  },
  "creative-director": {
    position: [-3.8, 6.4, 0.0],
    rotationY: Math.PI, // berhadapan belakang (-Z)
    shirt: "#db2777",
    hair: "#451a03",
    hijab: true,
    pose: "desk",
  },
  "strategy-advisor": {
    position: [-6.4, 6.4, 2.2],
    rotationY: Math.PI / 2, // menghadap kanan (+X)
    shirt: "#4f46e5",
    hair: "#1e1b4b",
    pose: "desk",
  },
  "audio-engineer-1": {
    position: [6.4, 6.4, -3.4],
    rotationY: -Math.PI / 2, // baris kanan menghadap kiri (-X)
    shirt: "#059669",
    hair: "#111827",
    pose: "desk",
  },
  "audio-engineer-2": {
    position: [6.4, 6.4, -1.2],
    rotationY: -Math.PI / 2,
    shirt: "#10b981",
    hair: "#3f2e21",
    hijab: true,
    pose: "desk",
  },
  "audio-engineer-3": {
    position: [6.4, 6.4, 1.0],
    rotationY: -Math.PI / 2,
    shirt: "#047857",
    hair: "#1f2937",
    pose: "desk",
  },

  // LANTAI 2 (y = 3.2) — Sayap Kiri (Ruang Editing hadap kanan) + Sayap Kanan (Studio Motion hadap kiri)
  "video-editor": {
    position: [-6.4, 3.2, -3.8],
    rotationY: Math.PI / 2,
    shirt: "#ea580c",
    hair: "#1e293b",
    pose: "desk",
  },
  "video-editor-2": {
    position: [-6.4, 3.2, -1.8],
    rotationY: Math.PI / 2,
    shirt: "#f97316",
    hair: "#3b2314",
    hijab: true,
    pose: "desk",
  },
  "video-editor-3": {
    position: [-6.4, 3.2, 0.2],
    rotationY: Math.PI / 2,
    shirt: "#c2410c",
    hair: "#0f172a",
    pose: "desk",
  },
  "video-editor-4": {
    position: [-6.4, 3.2, 2.2],
    rotationY: Math.PI / 2,
    shirt: "#fb923c",
    hair: "#27272a",
    pose: "desk",
  },
  "motion-designer-1": {
    position: [6.4, 3.2, -3.8],
    rotationY: -Math.PI / 2,
    shirt: "#eab308",
    hair: "#0f172a",
    pose: "desk",
  },
  "motion-designer-2": {
    position: [6.4, 3.2, -1.8],
    rotationY: -Math.PI / 2,
    shirt: "#ca8a04",
    hair: "#4a2511",
    hijab: true,
    pose: "desk",
  },
  "motion-designer-3": {
    position: [6.4, 3.2, 0.2],
    rotationY: -Math.PI / 2,
    shirt: "#facc15",
    hair: "#18181b",
    pose: "desk",
  },
  "motion-designer-4": {
    position: [6.4, 3.2, 2.2],
    rotationY: -Math.PI / 2,
    shirt: "#a16207",
    hair: "#292524",
    pose: "desk",
  },

  // LANTAI 1 (y = 0.0) — Meja berhadapan DEPAN (+Z) dan BELAKANG (-Z)
  "video-analyst": {
    position: [-6.2, 0, -2.8],
    rotationY: 0, // hadap depan (+Z)
    shirt: "#0284c7",
    hair: "#111827",
    pose: "desk",
  },
  "research-analyst-2": {
    position: [-3.4, 0, -2.8],
    rotationY: 0, // hadap depan (+Z)
    shirt: "#0ea5e9",
    hair: "#3e2723",
    hijab: true,
    pose: "desk",
  },
  "research-analyst-3": {
    position: [-6.2, 0, -0.4],
    rotationY: Math.PI, // berhadapan menghadap belakang (-Z)
    shirt: "#0369a1",
    hair: "#1e293b",
    pose: "desk",
  },
  "research-analyst-4": {
    position: [-3.4, 0, -0.4],
    rotationY: Math.PI, // berhadapan menghadap belakang (-Z)
    shirt: "#38bdf8",
    hair: "#27272a",
    pose: "desk",
  },
  "script-copywriter": {
    position: [3.2, 0, -2.8],
    rotationY: 0, // hadap depan (+Z)
    shirt: "#2563eb",
    hair: "#451a03",
    hijab: true,
    pose: "desk",
  },
  "script-copywriter-2": {
    position: [6.0, 0, -2.8],
    rotationY: 0,
    shirt: "#4f46e5",
    hair: "#18181b",
    pose: "desk",
  },
  "seo-specialist-1": {
    position: [3.2, 0, -0.4],
    rotationY: Math.PI, // berhadapan hadap belakang (-Z)
    shirt: "#0d9488",
    hair: "#1e293b",
    pose: "desk",
  },
  "seo-specialist-2": {
    position: [6.0, 0, -0.4],
    rotationY: Math.PI, // berhadapan hadap belakang (-Z)
    shirt: "#14b8a6",
    hair: "#27272a",
    pose: "desk",
  },
  "qc-approval-officer": {
    position: [3.2, 0, 2.0],
    rotationY: 0, // hadap depan (+Z)
    shirt: "#e11d48",
    hair: "#3b1d0a",
    hijab: true,
    pose: "desk",
  },
  "qc-assistant": {
    position: [6.0, 0, 2.0],
    rotationY: Math.PI, // hadap belakang (-Z)
    shirt: "#f43f5e",
    hair: "#1e293b",
    pose: "desk",
  },
  "tiktok-publisher": {
    position: [6.3, 0, 3.6],
    rotationY: -Math.PI / 2, // hadap kiri (-X)
    shirt: "#be123c",
    hair: "#0f172a",
    pose: "desk",
  },

  // Tim Operasional / Santai / Game / Pantry
  "game-break-1": {
    position: [-5.8, 6.4, -3.2],
    rotationY: 0.4,
    shirt: "#7c3aed",
    hair: "#1e1b4b",
    pose: "standing",
  },
  "game-break-2": {
    position: [-3.2, 6.4, -3.6],
    rotationY: -0.7,
    shirt: "#ec4899",
    hair: "#111827",
    pose: "standing",
  },
  "lounge-coffee-1": {
    position: [-3.6, 3.2, 4.9],
    rotationY: Math.PI,
    shirt: "#d97706",
    hair: "#292524",
    pose: "lounge",
  },
  "pantry-eat-1": {
    position: [4.6, 3.2, 4.9],
    rotationY: Math.PI,
    shirt: "#f59e0b",
    hair: "#3f2e21",
    hijab: true,
    pose: "lounge",
  },
  "rest-break-1": {
    position: [5.0, 0, 5.1],
    rotationY: Math.PI,
    shirt: "#16a34a",
    hair: "#1e293b",
    pose: "lounge",
  },
  "lobby-admin": {
    position: [-5.2, 0, 5.4],
    rotationY: 0,
    shirt: "#7c3aed",
    hair: "#292524",
    hijab: true,
    pose: "standing",
  },
};

const BREAK_SPOTS: Record<AgentActivity, Array<{ position: [number, number, number]; rotationY: number; pose: "standing" | "lounge" }>> = {
  "Main Game": [
    { position: [-6.4, 6.4, -2.0], rotationY: 0.6, pose: "standing" },
    { position: [-4.6, 6.4, -2.2], rotationY: -0.6, pose: "standing" },
    { position: [-6.5, 6.4, -4.4], rotationY: Math.PI, pose: "standing" },
    { position: [-3.0, 6.4, -4.2], rotationY: -0.4, pose: "standing" },
    { position: [-5.2, 6.4, -4.6], rotationY: 0.2, pose: "lounge" },
  ],
  Ngopi: [
    { position: [-3.4, 3.2, 5.0], rotationY: Math.PI, pose: "lounge" },
    { position: [-4.8, 3.2, 5.0], rotationY: 0.5, pose: "standing" },
    { position: [3.2, 6.4, 4.8], rotationY: Math.PI, pose: "lounge" },
    { position: [-3.2, 0, 5.1], rotationY: 0.3, pose: "standing" },
  ],
  Makan: [
    { position: [4.2, 3.2, 4.8], rotationY: Math.PI, pose: "lounge" },
    { position: [5.6, 3.2, 4.8], rotationY: -0.4, pose: "lounge" },
    { position: [3.1, 3.2, 5.6], rotationY: 0.4, pose: "lounge" },
    { position: [5.4, 3.2, 5.7], rotationY: Math.PI, pose: "lounge" },
  ],
  Istirahat: [
    { position: [5.0, 0, 5.0], rotationY: Math.PI, pose: "lounge" },
    { position: [3.8, 0, 5.0], rotationY: Math.PI, pose: "lounge" },
    { position: [5.0, 6.4, 5.0], rotationY: Math.PI, pose: "lounge" },
    { position: [-5.4, 6.4, -0.4], rotationY: 0, pose: "lounge" },
  ],
  Ngobrol: [
    { position: [-0.8, 0, 3.6], rotationY: 1.2, pose: "standing" },
    { position: [0.8, 0, 3.6], rotationY: -1.2, pose: "standing" },
    { position: [-0.7, 3.2, -1.2], rotationY: 1.1, pose: "standing" },
    { position: [0.7, 6.4, 2.8], rotationY: -1.1, pose: "standing" },
  ],
  Jalan: [
    { position: [-0.6, 0, -2.2], rotationY: 0, pose: "standing" },
    { position: [0.6, 3.2, 2.4], rotationY: Math.PI, pose: "standing" },
    { position: [-0.5, 6.4, 0.2], rotationY: 0, pose: "standing" },
  ],
  Kerja: [],
};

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

function TextPillBillboard({
  text,
  subtext,
  position,
  scale = [1.65, 0.44],
  borderColor = "#334155",
  bgColor = "rgba(15, 23, 42, 0.92)",
  dotColor,
  onClick,
}: {
  text: string;
  subtext?: string;
  position: [number, number, number];
  scale?: [number, number];
  borderColor?: string;
  bgColor?: string;
  dotColor?: string;
  onClick?: () => void;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 440;
    canvas.height = subtext ? 124 : 84;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawRoundedRect(ctx, 6, 6, canvas.width - 12, canvas.height - 12, 20);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = borderColor;
      ctx.stroke();

      if (dotColor) {
        ctx.beginPath();
        ctx.arc(36, subtext ? 42 : 42, 10, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 26px system-ui, -apple-system, sans-serif";
      ctx.fillText(text, dotColor ? 236 : 220, subtext ? 42 : 42, 370);

      if (subtext) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 19px ui-monospace, monospace";
        ctx.fillText(subtext, 220, 86, 390);
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [text, subtext, borderColor, bgColor, dotColor]);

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
        <planeGeometry args={scale} />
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

function CentralGlassElevator() {
  const cabinRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  useFrame((_, delta) => {
    tRef.current += delta * 0.42;
    if (cabinRef.current) {
      const norm = (Math.sin(tRef.current) + 1) / 2;
      cabinRef.current.position.y = 0.75 + norm * 6.35;
    }
  });

  return (
    <group position={[0, 0, 1.6]}>
      {/* Glass Elevator Shaft in Central Corridor */}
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
      <group ref={cabinRef} position={[0, 0.8, 0]}>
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
  );
}

function HumanAvatar({
  shirt,
  hair,
  hijab,
  pose,
  status,
  activity,
  statusColor,
}: {
  shirt: string;
  hair: string;
  hijab?: boolean;
  pose: "desk" | "standing" | "lounge";
  status: AgentStatus;
  activity: AgentActivity;
  statusColor: string;
}) {
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  const isStanding = pose === "standing";

  useFrame((_, delta) => {
    tRef.current += delta;
    const t = tRef.current;

    if (status === "WORKING" || activity === "Kerja") {
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.95 + Math.sin(t * 9) * 0.16;
        rightArmRef.current.rotation.x = -0.95 + Math.cos(t * 9) * 0.16;
      }
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 1.8) * 0.08;
      }
    } else if (activity === "Main Game") {
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -0.7 + Math.sin(t * 5) * 0.45;
      }
      if (torsoRef.current) {
        torsoRef.current.position.x = Math.sin(t * 2.2) * 0.12;
      }
    } else if (activity === "Jalan") {
      if (torsoRef.current) {
        torsoRef.current.position.z = Math.sin(t * 1.5) * 0.55;
      }
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = Math.sin(t * 4) * 0.35;
        rightArmRef.current.rotation.x = -Math.sin(t * 4) * 0.35;
      }
    } else if (activity === "Ngobrol") {
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 2.6) * 0.25;
      }
    } else if (activity === "Ngopi" || activity === "Makan") {
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -0.8 + Math.sin(t * 1.6) * 0.22;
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

      <RoundedBox
        args={[0.34, 0.42, 0.21]}
        radius={0.05}
        position={[0, 0.27, 0]}
        castShadow
      >
        <meshStandardMaterial color={shirt} roughness={0.5} />
      </RoundedBox>

      <mesh ref={leftArmRef} position={[-0.22, 0.33, 0.07]} castShadow>
        <boxGeometry args={[0.09, 0.32, 0.09]} />
        <meshStandardMaterial color={shirt} roughness={0.5} />
      </mesh>
      <mesh ref={rightArmRef} position={[0.22, 0.33, 0.07]} castShadow>
        <boxGeometry args={[0.09, 0.32, 0.09]} />
        <meshStandardMaterial color={shirt} roughness={0.5} />
      </mesh>

      <group ref={headRef} position={[0, 0.64, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.16, 14, 14]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.5} />
        </mesh>
        {hijab ? (
          <mesh position={[0, 0.02, -0.02]}>
            <sphereGeometry args={[0.18, 14, 14]} />
            <meshStandardMaterial color={shirt} roughness={0.55} />
          </mesh>
        ) : (
          <mesh position={[0, 0.08, -0.03]}>
            <sphereGeometry args={[0.17, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
            <meshStandardMaterial color={hair} roughness={0.6} />
          </mesh>
        )}
        <mesh position={[0, 0.02, 0.15]}>
          <boxGeometry args={[0.16, 0.04, 0.04]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={1.15}
          />
        </mesh>
      </group>
    </group>
  );
}

function WorkstationFurniture({
  spot,
  statusColor,
  isPublisher,
  isLocked,
}: {
  spot: SpotPose;
  statusColor: string;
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

  return (
    <group position={spot.position} rotation={[0, spot.rotationY, 0]}>
      {/* Desk in front of seated character (+Z local) */}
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
      {/* Monitor */}
      <group position={[0, 0.95, 0.72]}>
        <mesh castShadow>
          <boxGeometry args={[0.72, 0.38, 0.04]} />
          <meshStandardMaterial color="#0f172a" />
        </mesh>
        <mesh position={[0, 0, -0.025]}>
          <planeGeometry args={[0.64, 0.32]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={0.85}
          />
        </mesh>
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

function EmployeeCharacter({
  agent,
  workSpot,
  renderPos,
  renderRotY,
  renderPose,
  isSelected,
  isHighlighted,
  onSelect,
}: {
  agent: AgentRecord;
  workSpot: SpotPose;
  renderPos: [number, number, number];
  renderRotY: number;
  renderPose: "desk" | "standing" | "lounge";
  isSelected: boolean;
  isHighlighted: boolean;
  onSelect: () => void;
}) {
  const isPublisher = agent.id === "tiktok-publisher";
  const isLocked = isPublisher && agent.role.toLowerCase().includes("terkunci");
  const statusColor = getStatusColor(agent.status, isLocked);
  const activityColor = getActivityAccent(agent.activity);

  return (
    <>
      <WorkstationFurniture
        spot={workSpot}
        statusColor={statusColor}
        isPublisher={isPublisher}
        isLocked={isLocked}
      />

      <group
        position={renderPos}
        rotation={[0, renderRotY, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        {(isSelected || isHighlighted || agent.status !== "IDLE") && (
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]}>
            <ringGeometry args={[0.52, isSelected ? 0.72 : 0.65, 24]} />
            <meshStandardMaterial
              color={isSelected ? "#38bdf8" : isHighlighted ? activityColor : statusColor}
              emissive={isSelected ? "#0284c7" : statusColor}
              emissiveIntensity={1.1}
              side={THREE.DoubleSide}
            />
          </mesh>
        )}

        <HumanAvatar
          shirt={workSpot.shirt}
          hair={workSpot.hair}
          hijab={workSpot.hijab}
          pose={renderPose}
          status={agent.status}
          activity={agent.activity}
          statusColor={statusColor}
        />

        <TextPillBillboard
          text={agent.name}
          subtext={`${agent.activity}${isLocked ? " • LOCKED" : agent.status !== "IDLE" ? ` • ${agent.status}` : ""}`}
          position={[0, isPublisher ? 2.12 : 1.68, 0]}
          scale={[1.38, 0.38]}
          borderColor={isSelected ? "#38bdf8" : statusColor}
          dotColor={activityColor}
          onClick={onSelect}
        />
      </group>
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
      {/* Dark Navy Structural Slab */}
      <mesh position={[0, -0.1, 0]} receiveShadow castShadow>
        <boxGeometry args={[16.8, 0.2, 13.6]} />
        <meshStandardMaterial color="#161f3b" roughness={0.65} metalness={0.15} />
      </mesh>
      {/* Front Neon Trim */}
      <mesh position={[0, -0.18, 6.81]}>
        <boxGeometry args={[16.8, 0.04, 0.04]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.85}
        />
      </mesh>
      {/* Central Dark Navy Corridor Runner */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.1, 13.2]} />
        <meshStandardMaterial color="#1e294f" roughness={0.7} />
      </mesh>
      {/* Back Wall */}
      <mesh position={[0, 1.45, -6.7]}>
        <boxGeometry args={[16.8, 2.9, 0.18]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
      </mesh>
      {/* Side Walls (translucent glass outer edges) */}
      <mesh position={[-8.35, 1.45, 0]}>
        <boxGeometry args={[0.1, 2.9, 13.4]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.16} />
      </mesh>
      <mesh position={[8.35, 1.45, 0]}>
        <boxGeometry args={[0.1, 2.9, 13.4]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.16} />
      </mesh>
      {/* Left Wing & Right Wing Corridor Glass Partitions */}
      <mesh position={[-1.6, 1.35, -1.2]}>
        <boxGeometry args={[0.06, 2.7, 9.8]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>
      <mesh position={[1.6, 1.35, -1.2]}>
        <boxGeometry args={[0.06, 2.7, 9.8]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>
      {/* Front Glass Railing for Left & Right Wings */}
      <mesh position={[-4.95, 1.0, 3.7]}>
        <boxGeometry args={[6.6, 2.0, 0.06]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>
      <mesh position={[4.95, 1.0, 3.7]}>
        <boxGeometry args={[6.6, 2.0, 0.06]} />
        <meshPhysicalMaterial color="#bae6fd" transparent opacity={0.22} />
      </mesh>

      {/* Left Floor Label */}
      <TextPillBillboard
        text={label}
        position={[-9.7, 1.2, 4.4]}
        scale={[1.7, 0.42]}
        borderColor={accent}
        bgColor="rgba(15, 23, 42, 0.95)"
      />

      {/* Front Corridor Plants, Water Dispenser, Sofa */}
      <PottedPlant position={[-7.8, 0, 6.2]} />
      <PottedPlant position={[-1.9, 0, 6.2]} />
      <PottedPlant position={[1.9, 0, 6.2]} />
      <PottedPlant position={[7.8, 0, 6.2]} />
      <WaterDispenser position={[-2.1, 0, 4.6]} />
      {/* Dark Waiting Sofa on Front Right */}
      <RoundedBox args={[1.6, 0.45, 0.72]} radius={0.05} position={[5.0, 0.25, 5.2]}>
        <meshStandardMaterial color="#334155" roughness={0.6} />
      </RoundedBox>
    </group>
  );
}

function OfficeBuilding3D() {
  return (
    <group>
      {/* LANTAI 3 (y = 6.4): Kiri = Ruang Game & CEO | Kanan = Studio Suara */}
      <FloorDeck y={6.4} label="LANTAI 3" accent="#a855f7" />
      {/* Sayap Kiri: Ruang Game & CEO */}
      <mesh position={[-4.95, 6.41, -1.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.5, 9.6]} />
        <meshStandardMaterial color="#141129" roughness={0.6} />
      </mesh>
      {/* Green Pingpong Table */}
      <group position={[-5.5, 6.4, -2.1]}>
        <mesh position={[0, 0.56, 0]} castShadow>
          <boxGeometry args={[2.0, 0.08, 1.15]} />
          <meshStandardMaterial color="#15803d" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.65, 0]}>
          <boxGeometry args={[0.04, 0.14, 1.16]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <boxGeometry args={[1.3, 0.52, 0.75]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      </group>
      {/* Arcade Cabinets in Game Room */}
      {[-7.2, -6.2].map((ax, i) => (
        <mesh key={i} position={[ax, 7.2, -5.8]} castShadow>
          <boxGeometry args={[0.72, 1.5, 0.65]} />
          <meshStandardMaterial
            color={i === 0 ? "#7c3aed" : "#06b6d4"}
            emissive={i === 0 ? "#5b21b6" : "#0e7490"}
            emissiveIntensity={0.35}
          />
        </mesh>
      ))}
      <TextPillBillboard
        text="Ruang Game & CEO"
        position={[-4.95, 9.0, -0.5]}
        scale={[2.1, 0.4]}
        borderColor="#a855f7"
      />
      {/* Sayap Kanan: Studio Suara (Green Carpet) */}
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

      {/* LANTAI 2 (y = 3.2): Kiri = Ruang Editing (Orange) | Kanan = Studio Motion (Yellow) | Depan = Pantry & Ngopi */}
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
      {/* Pantry & Coffee Table on Front Corridor Left & Right (L2) */}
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

      {/* LANTAI 1 (y = 0.0): Kiri = Riset & Analisis (Cyan) | Kanan = SEO, Naskah & QC (Rose) | Depan Kiri = Resepsionis Ungu */}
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
      {/* Purple Lobby Reception Desk at Front Left Lantai 1 */}
      <RoundedBox args={[2.1, 0.82, 0.62]} radius={0.05} position={[-5.2, 0.41, 6.0]}>
        <meshStandardMaterial color="#7c3aed" roughness={0.45} />
      </RoundedBox>
      <TextPillBillboard
        text="Lobby Resepsionis"
        position={[-5.2, 1.85, 6.0]}
        scale={[1.85, 0.38]}
        borderColor="#8b5cf6"
      />

      <CentralGlassElevator />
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

  // Assign break-area slots deterministically when an employee is idle doing break activities
  const renderedAssignments = useMemo(() => {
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
        shirt: "#475569",
        hair: "#1e293b",
        pose: "desk" as const,
      };

      const breakPool = BREAK_SPOTS[agent.activity];
      const shouldMoveToBreakArea =
        agent.status === "IDLE" &&
        agent.id !== "tiktok-publisher" &&
        agent.id !== "lobby-admin" &&
        agent.activity !== "Kerja" &&
        breakPool.length > 0 &&
        workSpot.pose === "desk";

      if (shouldMoveToBreakArea) {
        const idx = slotCursor[agent.activity] % breakPool.length;
        slotCursor[agent.activity] += 1;
        const chosen = breakPool[idx];
        return {
          agent,
          workSpot,
          renderPos: chosen.position,
          renderRotY: chosen.rotationY,
          renderPose: chosen.pose,
        };
      }

      return {
        agent,
        workSpot,
        renderPos: workSpot.position,
        renderRotY: workSpot.rotationY,
        renderPose: workSpot.pose,
      };
    });
  }, [agents]);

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

        {renderedAssignments.map((item) => {
          const isHighlighted =
            highlightedActivity !== "ALL" &&
            item.agent.activity === highlightedActivity;
          return (
            <EmployeeCharacter
              key={item.agent.id}
              agent={item.agent}
              workSpot={item.workSpot}
              renderPos={item.renderPos}
              renderRotY={item.renderRotY}
              renderPose={item.renderPose}
              isSelected={selectedAgentId === item.agent.id}
              isHighlighted={isHighlighted}
              onSelect={() => onSelectAgent(item.agent)}
            />
          );
        })}

        <CameraRig preset={cameraPreset} />
      </Canvas>
    </div>
  );
}
