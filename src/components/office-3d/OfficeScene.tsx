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

interface AgentSpot {
  position: [number, number, number];
  rotationY: number;
  shirt: string;
  hair: string;
  hijab?: boolean;
  pose: "desk" | "standing-game" | "lounge" | "reception";
}

const AGENT_SPOTS: Record<string, AgentSpot> = {
  // LANTAI 3 (y = 6.4)
  "ceo-orchestrator": {
    position: [0.6, 6.4, -1.6],
    rotationY: 0,
    shirt: "#1e293b",
    hair: "#334155",
    pose: "desk",
  },
  "creative-director": {
    position: [3.6, 6.4, -1.6],
    rotationY: -0.15,
    shirt: "#db2777",
    hair: "#451a03",
    hijab: true,
    pose: "desk",
  },
  "game-break-1": {
    position: [-6.8, 6.4, 0.4],
    rotationY: 0.6,
    shirt: "#7c3aed",
    hair: "#1e1b4b",
    pose: "standing-game",
  },

  // LANTAI 2 (y = 3.2)
  "lounge-coffee-1": {
    position: [-6.4, 3.2, 0.4],
    rotationY: 0.4,
    shirt: "#d97706",
    hair: "#292524",
    pose: "lounge",
  },
  "audio-engineer-1": {
    position: [-3.1, 3.2, -1.4],
    rotationY: 0.1,
    shirt: "#059669",
    hair: "#1f2937",
    pose: "desk",
  },
  "audio-engineer-2": {
    position: [-1.4, 3.2, 1.1],
    rotationY: -0.1,
    shirt: "#10b981",
    hair: "#3f2e21",
    hijab: true,
    pose: "desk",
  },
  "motion-designer-1": {
    position: [0.5, 3.2, -1.4],
    rotationY: 0,
    shirt: "#eab308",
    hair: "#0f172a",
    pose: "desk",
  },
  "motion-designer-2": {
    position: [2.0, 3.2, 1.1],
    rotationY: 0,
    shirt: "#ca8a04",
    hair: "#4a2511",
    pose: "desk",
  },
  "video-editor": {
    position: [4.1, 3.2, -1.4],
    rotationY: -0.1,
    shirt: "#ea580c",
    hair: "#1e293b",
    pose: "desk",
  },
  "video-editor-2": {
    position: [4.4, 3.2, 1.2],
    rotationY: -0.2,
    shirt: "#f97316",
    hair: "#3b2314",
    hijab: true,
    pose: "desk",
  },

  // LANTAI 1 (y = 0.0)
  "video-analyst": {
    position: [-7.7, 0, -1.5],
    rotationY: 0.15,
    shirt: "#0284c7",
    hair: "#111827",
    pose: "desk",
  },
  "research-analyst-2": {
    position: [-5.1, 0, -1.5],
    rotationY: 0.05,
    shirt: "#0ea5e9",
    hair: "#3e2723",
    hijab: true,
    pose: "desk",
  },
  "seo-specialist-1": {
    position: [-2.4, 0, -1.5],
    rotationY: 0,
    shirt: "#0d9488",
    hair: "#1e293b",
    pose: "desk",
  },
  "seo-specialist-2": {
    position: [-7.7, 0, 1.4],
    rotationY: 0.15,
    shirt: "#14b8a6",
    hair: "#27272a",
    pose: "desk",
  },
  "script-copywriter": {
    position: [-5.1, 0, 1.4],
    rotationY: 0.05,
    shirt: "#2563eb",
    hair: "#451a03",
    hijab: true,
    pose: "desk",
  },
  "script-copywriter-2": {
    position: [-2.4, 0, 1.4],
    rotationY: 0,
    shirt: "#4f46e5",
    hair: "#18181b",
    pose: "desk",
  },
  "qc-approval-officer": {
    position: [2.2, 0, -1.2],
    rotationY: -0.1,
    shirt: "#e11d48",
    hair: "#3b1d0a",
    hijab: true,
    pose: "desk",
  },
  "tiktok-publisher": {
    position: [3.9, 0, 1.4],
    rotationY: -0.2,
    shirt: "#be123c",
    hair: "#0f172a",
    pose: "desk",
  },
  "lobby-admin": {
    position: [7.2, 0, 2.1],
    rotationY: -0.35,
    shirt: "#7c3aed",
    hair: "#292524",
    pose: "reception",
  },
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
  scale = [1.85, 0.48],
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
    canvas.width = 480;
    canvas.height = subtext ? 132 : 92;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawRoundedRect(ctx, 6, 6, canvas.width - 12, canvas.height - 12, 22);
      ctx.fillStyle = bgColor;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = borderColor;
      ctx.stroke();

      if (dotColor) {
        ctx.beginPath();
        ctx.arc(38, subtext ? 44 : 46, 11, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
      }

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(text, dotColor ? 256 : 240, subtext ? 44 : 46, 410);

      if (subtext) {
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "600 21px ui-monospace, monospace";
        ctx.fillText(subtext, 240, 92, 430);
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
  if (lower.includes("citra")) return "seo-specialist-2";
  if (lower.includes("nadia") || lower.includes("naskah")) return "script-copywriter";
  if (lower.includes("vina")) return "script-copywriter-2";
  if (lower.includes("tio") || lower.includes("suara")) return "audio-engineer-1";
  if (lower.includes("laras")) return "audio-engineer-2";
  if (lower.includes("fajar") || lower.includes("motion")) return "motion-designer-1";
  if (lower.includes("salsa")) return "motion-designer-2";
  if (lower.includes("bima") || lower.includes("editor")) return "video-editor";
  if (lower.includes("putri")) return "video-editor-2";
  if (lower.includes("sinta") || lower.includes("qc")) return "qc-approval-officer";
  if (lower.includes("zeta") || lower.includes("publisher")) return "tiktok-publisher";
  if (lower.includes("tari")) return "lobby-admin";
  return null;
}

function CameraRig({ preset }: { preset: CameraPreset }) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(16.5, 13.8, 16.8));
  const lookAtPos = useRef(new THREE.Vector3(0, 3.3, 0));
  const animating = useRef(false);

  useEffect(() => {
    if (preset === "overview") {
      targetPos.current.set(16.5, 13.8, 16.8);
      lookAtPos.current.set(0, 3.3, 0);
    } else if (preset === "floor3") {
      targetPos.current.set(9.5, 11.2, 10.5);
      lookAtPos.current.set(0, 7.0, -0.5);
    } else if (preset === "floor2") {
      targetPos.current.set(10.5, 7.4, 11.5);
      lookAtPos.current.set(0, 3.8, -0.3);
    } else if (preset === "floor1") {
      targetPos.current.set(10.5, 4.4, 12.0);
      lookAtPos.current.set(-1.5, 0.8, 0.2);
    } else if (preset === "qc") {
      targetPos.current.set(7.8, 3.6, 6.8);
      lookAtPos.current.set(3.2, 0.8, 0.3);
    }
    animating.current = true;
  }, [preset]);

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
      maxDistance={34}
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
    const fromSpot = AGENT_SPOTS[fromId];
    const toSpot = AGENT_SPOTS[toId];
    if (!fromSpot || !toSpot) return null;
    const start = new THREE.Vector3(
      fromSpot.position[0],
      fromSpot.position[1] + 1.4,
      fromSpot.position[2]
    );
    const end = new THREE.Vector3(
      toSpot.position[0],
      toSpot.position[1] + 1.4,
      toSpot.position[2]
    );
    return { start, end };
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
      <mesh position={[0, 0.42, 0]} castShadow>
        <sphereGeometry args={[0.24, 12, 12]} />
        <meshStandardMaterial color="#16a34a" roughness={0.6} />
      </mesh>
      <mesh position={[0.08, 0.56, 0.04]} castShadow>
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

function GlassElevatorShaft() {
  const cabinRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  useFrame((_, delta) => {
    tRef.current += delta * 0.45;
    if (cabinRef.current) {
      // Smooth travel across Lantai 1 (0.7) -> Lantai 3 (7.1)
      const norm = (Math.sin(tRef.current) + 1) / 2;
      cabinRef.current.position.y = 0.75 + norm * 6.35;
    }
  });

  return (
    <group position={[7.5, 0, -2.0]}>
      {/* Glass Shaft Frame */}
      <mesh position={[0, 4.8, 0]}>
        <boxGeometry args={[1.65, 9.6, 1.65]} />
        <meshPhysicalMaterial
          color="#7dd3fc"
          transparent
          opacity={0.18}
          roughness={0.1}
        />
      </mesh>
      {/* Vertical Pillars */}
      {[
        [-0.8, 4.8, -0.8],
        [0.8, 4.8, -0.8],
        [-0.8, 4.8, 0.8],
        [0.8, 4.8, 0.8],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]}>
          <boxGeometry args={[0.07, 9.6, 0.07]} />
          <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
      {/* Moving Elevator Cabin */}
      <group ref={cabinRef} position={[0, 0.8, 0]}>
        <RoundedBox args={[1.3, 1.35, 1.3]} radius={0.05}>
          <meshStandardMaterial
            color="#475569"
            emissive="#1e293b"
            emissiveIntensity={0.4}
            roughness={0.3}
          />
        </RoundedBox>
        <mesh position={[0, 0.52, 0]}>
          <boxGeometry args={[1.1, 0.08, 1.1]} />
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
  spot,
  status,
  activity,
  statusColor,
}: {
  spot: AgentSpot;
  status: AgentStatus;
  activity: AgentActivity;
  statusColor: string;
}) {
  const headRef = useRef<THREE.Group>(null);
  const leftArmRef = useRef<THREE.Mesh>(null);
  const rightArmRef = useRef<THREE.Mesh>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  const isStanding = spot.pose === "standing-game";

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
        torsoRef.current.position.x = Math.sin(t * 2.2) * 0.14;
      }
    } else if (activity === "Ngobrol") {
      if (headRef.current) {
        headRef.current.rotation.y = Math.sin(t * 2.6) * 0.25;
      }
    } else if (activity === "Ngopi") {
      if (rightArmRef.current) {
        rightArmRef.current.rotation.x = -0.8 + Math.sin(t * 1.4) * 0.2;
      }
    } else {
      if (leftArmRef.current && rightArmRef.current) {
        leftArmRef.current.rotation.x = -0.4;
        rightArmRef.current.rotation.x = -0.4;
      }
    }
  });

  const seatY = isStanding ? 0.56 : 0.46;

  return (
    <group ref={torsoRef} position={[0, seatY, isStanding ? 0 : -0.34]}>
      {/* Legs */}
      {isStanding ? (
        <>
          <mesh position={[-0.09, -0.28, 0]} castShadow>
            <boxGeometry args={[0.12, 0.54, 0.14]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0.09, -0.28, 0]} castShadow>
            <boxGeometry args={[0.12, 0.54, 0.14]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
        </>
      ) : (
        <>
          {/* Thighs forward */}
          <mesh position={[-0.09, 0.04, 0.16]} castShadow>
            <boxGeometry args={[0.12, 0.12, 0.34]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          <mesh position={[0.09, 0.04, 0.16]} castShadow>
            <boxGeometry args={[0.12, 0.12, 0.34]} />
            <meshStandardMaterial color="#1e293b" />
          </mesh>
          {/* Shins down */}
          <mesh position={[-0.09, -0.18, 0.28]} castShadow>
            <boxGeometry args={[0.11, 0.38, 0.12]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.09, -0.18, 0.28]} castShadow>
            <boxGeometry args={[0.11, 0.38, 0.12]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        </>
      )}

      {/* Torso */}
      <RoundedBox
        args={[0.36, 0.44, 0.22]}
        radius={0.06}
        position={[0, 0.28, 0]}
        castShadow
      >
        <meshStandardMaterial color={spot.shirt} roughness={0.5} />
      </RoundedBox>

      {/* Arms */}
      <mesh ref={leftArmRef} position={[-0.23, 0.34, 0.08]} castShadow>
        <boxGeometry args={[0.1, 0.34, 0.1]} />
        <meshStandardMaterial color={spot.shirt} roughness={0.5} />
      </mesh>
      <mesh ref={rightArmRef} position={[0.23, 0.34, 0.08]} castShadow>
        <boxGeometry args={[0.1, 0.34, 0.1]} />
        <meshStandardMaterial color={spot.shirt} roughness={0.5} />
      </mesh>

      {/* Head + Hair / Hijab */}
      <group ref={headRef} position={[0, 0.66, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[0.17, 16, 16]} />
          <meshStandardMaterial color="#fed7aa" roughness={0.5} />
        </mesh>
        {spot.hijab ? (
          <mesh position={[0, 0.02, -0.02]}>
            <sphereGeometry args={[0.19, 16, 16]} />
            <meshStandardMaterial color={spot.shirt} roughness={0.55} />
          </mesh>
        ) : (
          <mesh position={[0, 0.08, -0.03]}>
            <sphereGeometry args={[0.18, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
            <meshStandardMaterial color={spot.hair} roughness={0.6} />
          </mesh>
        )}
        {/* Active Activity/Status Dot on Visor */}
        <mesh position={[0, 0.02, 0.16]}>
          <boxGeometry args={[0.18, 0.04, 0.04]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={1.2}
          />
        </mesh>
      </group>
    </group>
  );
}

function EmployeeStation({
  agent,
  spot,
  isSelected,
  isHighlighted,
  onSelect,
}: {
  agent: AgentRecord;
  spot: AgentSpot;
  isSelected: boolean;
  isHighlighted: boolean;
  onSelect: () => void;
}) {
  const ringRef = useRef<THREE.Mesh>(null);
  const lockRef = useRef<THREE.Group>(null);
  const tRef = useRef(0);

  const isPublisher = agent.id === "tiktok-publisher";
  const isLocked = isPublisher && agent.role.toLowerCase().includes("terkunci");
  const statusColor = getStatusColor(agent.status, isLocked);
  const activityColor = getActivityAccent(agent.activity);

  useFrame((_, delta) => {
    tRef.current += delta;
    if (ringRef.current) {
      ringRef.current.rotation.z =
        tRef.current * (agent.status === "WORKING" ? 1.8 : 0.35);
    }
    if (lockRef.current) {
      lockRef.current.rotation.y = tRef.current * 0.9;
      lockRef.current.position.y = 1.65 + Math.sin(tRef.current * 2) * 0.05;
    }
  });

  const isDesk = spot.pose === "desk";
  const deskWidth = agent.id === "ceo-orchestrator" ? 1.9 : 1.45;

  return (
    <group
      position={spot.position}
      rotation={[0, spot.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Selection / Activity Ring */}
      {(isSelected || isHighlighted || agent.status !== "IDLE") && (
        <mesh
          ref={ringRef}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.025, 0]}
        >
          <ringGeometry args={[0.72, isSelected ? 0.92 : 0.84, 28]} />
          <meshStandardMaterial
            color={isSelected ? "#38bdf8" : isHighlighted ? activityColor : statusColor}
            emissive={isSelected ? "#0284c7" : statusColor}
            emissiveIntensity={1.1}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* Desk & Monitor for Desk Workers */}
      {isDesk && (
        <>
          <RoundedBox
            args={[deskWidth, 0.07, 0.72]}
            radius={0.02}
            position={[0, 0.68, 0.25]}
            castShadow
            receiveShadow
          >
            <meshStandardMaterial
              color={agent.floor === 3 ? "#f1f5f9" : "#ffffff"}
              roughness={0.35}
            />
          </RoundedBox>
          {[
            [-deskWidth / 2 + 0.08, 0.34, -0.05],
            [deskWidth / 2 - 0.08, 0.34, -0.05],
            [-deskWidth / 2 + 0.08, 0.34, 0.54],
            [deskWidth / 2 - 0.08, 0.34, 0.54],
          ].map((p, idx) => (
            <mesh key={idx} position={p as [number, number, number]}>
              <boxGeometry args={[0.06, 0.68, 0.06]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
          ))}
          {/* Monitor */}
          <group position={[0, 0.96, 0.42]}>
            <mesh castShadow>
              <boxGeometry args={[0.76, 0.4, 0.04]} />
              <meshStandardMaterial color="#0f172a" />
            </mesh>
            <mesh position={[0, 0, -0.025]}>
              <planeGeometry args={[0.68, 0.34]} />
              <meshStandardMaterial
                color={statusColor}
                emissive={statusColor}
                emissiveIntensity={agent.status === "IDLE" ? 0.3 : 1.15}
              />
            </mesh>
          </group>
          {/* Ergonomic Office Chair */}
          <group position={[0, 0, -0.34]}>
            <mesh position={[0, 0.4, 0]}>
              <boxGeometry args={[0.42, 0.06, 0.4]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 0.66, -0.18]}>
              <boxGeometry args={[0.38, 0.46, 0.06]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 0.4, 8]} />
              <meshStandardMaterial color="#475569" />
            </mesh>
          </group>
        </>
      )}

      <HumanAvatar
        spot={spot}
        status={agent.status}
        activity={agent.activity}
        statusColor={statusColor}
      />

      {/* 3D Security Padlock on TikTok Publisher */}
      {isPublisher && (
        <group ref={lockRef} position={[0, 1.65, 0.25]}>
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

      {/* Compact Floating Name + Activity Badge */}
      <TextPillBillboard
        text={agent.name}
        subtext={`${agent.activity}${isLocked ? " • LOCKED" : agent.status !== "IDLE" ? ` • ${agent.status}` : ""}`}
        position={[0, isPublisher ? 2.15 : 1.72, 0]}
        scale={[1.5, 0.42]}
        borderColor={isSelected ? "#38bdf8" : statusColor}
        dotColor={activityColor}
        onClick={onSelect}
      />
    </group>
  );
}

function FloorStructure({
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
        <boxGeometry args={[19.2, 0.2, 9.6]} />
        <meshStandardMaterial color="#161f3b" roughness={0.65} metalness={0.15} />
      </mesh>
      {/* Subtle Neon Rim */}
      <mesh position={[0, -0.18, 4.81]}>
        <boxGeometry args={[19.2, 0.04, 0.04]} />
        <meshStandardMaterial
          color={accent}
          emissive={accent}
          emissiveIntensity={0.85}
        />
      </mesh>
      {/* Back Wall */}
      <mesh position={[0, 1.5, -4.7]} receiveShadow>
        <boxGeometry args={[19.2, 3.0, 0.18]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
      </mesh>
      {/* Row of Glowing Office Windows on Back Wall */}
      {[-7.8, -5.8, -3.8, -1.8, 0.2, 2.2, 4.2].map((wx, idx) => (
        <mesh key={idx} position={[wx, 1.75, -4.59]}>
          <planeGeometry args={[1.45, 1.05]} />
          <meshStandardMaterial
            color="#e0f2fe"
            emissive="#bae6fd"
            emissiveIntensity={0.55}
          />
        </mesh>
      ))}
      {/* Left Floor Indicator Pill */}
      <TextPillBillboard
        text={label}
        position={[-10.8, 1.2, 2.2]}
        scale={[1.85, 0.44]}
        borderColor={accent}
        bgColor="rgba(15, 23, 42, 0.95)"
      />
      {/* Corridor Plants & Water Dispenser */}
      <PottedPlant position={[9.0, 0, 4.2]} />
      <PottedPlant position={[5.9, 0, 4.2]} />
      <WaterDispenser position={[8.9, 0, -4.1]} />
    </group>
  );
}

function OfficeRooms() {
  return (
    <group>
      {/* LANTAI 3 (y = 6.4): Ruang Game (Kiri) + Ruang CEO & Strategi (Kanan) */}
      <FloorStructure y={6.4} label="LANTAI 3" accent="#a855f7" />
      {/* Game Room Dark Floor */}
      <mesh position={[-5.7, 6.41, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[6.6, 8.8]} />
        <meshStandardMaterial color="#131026" roughness={0.6} />
      </mesh>
      {/* Green Pingpong Table */}
      <group position={[-5.6, 6.4, -0.4]}>
        <mesh position={[0, 0.56, 0]} castShadow>
          <boxGeometry args={[2.1, 0.08, 1.2]} />
          <meshStandardMaterial color="#15803d" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.66, 0]}>
          <boxGeometry args={[0.04, 0.14, 1.22]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
        <mesh position={[0, 0.28, 0]}>
          <boxGeometry args={[1.4, 0.52, 0.8]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      </group>
      <TextPillBillboard
        text="Ruang Game"
        position={[-5.7, 8.95, -2.5]}
        scale={[1.8, 0.42]}
        borderColor="#a855f7"
      />
      {/* CEO Suite Carpet */}
      <mesh position={[1.9, 6.41, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[7.4, 8.2]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.7} />
      </mesh>
      {/* CEO Carpet Runner */}
      <mesh position={[1.9, 6.42, 0.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.4, 2.1]} />
        <meshStandardMaterial color="#6366f1" roughness={0.65} />
      </mesh>
      <TextPillBillboard
        text="Ruang CEO & Strategi"
        position={[1.9, 8.95, -2.5]}
        scale={[2.4, 0.42]}
        borderColor="#6366f1"
      />

      {/* LANTAI 2 (y = 3.2): Lounge + Studio Suara + Studio Motion + Ruang Editing */}
      <FloorStructure y={3.2} label="LANTAI 2" accent="#f59e0b" />
      {/* Lounge & Pantry */}
      <mesh position={[-6.7, 3.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.6, 8.6]} />
        <meshStandardMaterial color="#e7dcc8" roughness={0.75} />
      </mesh>
      {/* Red Sofa + Coffee Table */}
      <group position={[-7.3, 3.2, -1.3]}>
        <RoundedBox args={[1.6, 0.42, 0.72]} radius={0.05} position={[0, 0.25, 0]}>
          <meshStandardMaterial color="#dc2626" roughness={0.6} />
        </RoundedBox>
        <RoundedBox args={[1.6, 0.45, 0.18]} radius={0.04} position={[0, 0.55, -0.27]}>
          <meshStandardMaterial color="#b91c1c" roughness={0.6} />
        </RoundedBox>
        <mesh position={[0, 0.22, 1.0]}>
          <boxGeometry args={[1.1, 0.36, 0.6]} />
          <meshStandardMaterial color="#78350f" />
        </mesh>
      </group>
      <TextPillBillboard
        text="Lounge & Pantry"
        position={[-6.7, 5.75, -2.5]}
        scale={[1.9, 0.42]}
        borderColor="#d97706"
      />
      {/* Studio Suara (Green) */}
      <mesh position={[-2.3, 3.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.4, 8.4]} />
        <meshStandardMaterial color="#10b981" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Studio Suara"
        position={[-2.3, 5.75, -2.5]}
        scale={[1.8, 0.42]}
        borderColor="#10b981"
      />
      {/* Studio Motion (Yellow/Amber) */}
      <mesh position={[1.2, 3.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.2, 8.4]} />
        <meshStandardMaterial color="#facc15" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Studio Motion"
        position={[1.2, 5.75, -2.5]}
        scale={[1.8, 0.42]}
        borderColor="#eab308"
      />
      {/* Ruang Editing (Orange) */}
      <mesh position={[4.3, 3.21, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.8, 8.4]} />
        <meshStandardMaterial color="#f97316" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Ruang Editing"
        position={[4.3, 5.75, -2.5]}
        scale={[1.8, 0.42]}
        borderColor="#f97316"
      />

      {/* LANTAI 1 (y = 0.0): Riset/SEO/Naskah + QC/Publisher + Lobby Resepsionis */}
      <FloorStructure y={0} label="LANTAI 1" accent="#06b6d4" />
      {/* Riset, SEO & Naskah (Cyan) */}
      <mesh position={[-5.0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8.0, 8.4]} />
        <meshStandardMaterial color="#06b6d4" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Riset, SEO & Naskah"
        position={[-5.0, 2.55, -2.5]}
        scale={[2.3, 0.42]}
        borderColor="#06b6d4"
      />
      {/* Ruang QC & Publisher (Rose/Crimson) */}
      <mesh position={[3.0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.2, 8.4]} />
        <meshStandardMaterial color="#e11d48" roughness={0.7} />
      </mesh>
      <TextPillBillboard
        text="Ruang QC & Publisher"
        position={[3.0, 2.55, -2.5]}
        scale={[2.35, 0.42]}
        borderColor="#e11d48"
      />
      {/* Lobby Resepsionis (Purple Desk) */}
      <group position={[7.2, 0, 2.9]}>
        <RoundedBox args={[1.9, 0.82, 0.58]} radius={0.05} position={[0, 0.41, 0]}>
          <meshStandardMaterial color="#7c3aed" roughness={0.45} />
        </RoundedBox>
      </group>
      <TextPillBillboard
        text="Lobby Resepsionis"
        position={[7.2, 2.55, 1.5]}
        scale={[2.0, 0.42]}
        borderColor="#8b5cf6"
      />

      {/* Glass Partitions Between Zones */}
      {[
        { pos: [-2.3, 7.8, 0] as [number, number, number] },
        { pos: [-4.2, 4.6, 0] as [number, number, number] },
        { pos: [-0.45, 4.6, 0] as [number, number, number] },
        { pos: [2.85, 4.6, 0] as [number, number, number] },
        { pos: [0.85, 1.4, 0] as [number, number, number] },
        { pos: [5.35, 1.4, 0] as [number, number, number] },
      ].map((p, idx) => (
        <mesh key={idx} position={p.pos}>
          <boxGeometry args={[0.05, 2.7, 8.6]} />
          <meshPhysicalMaterial
            color="#bae6fd"
            transparent
            opacity={0.22}
            roughness={0.08}
          />
        </mesh>
      ))}

      {/* Glass Elevator Shaft */}
      <GlassElevatorShaft />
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
      <div className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-6 text-center text-slate-200">
        <p className="text-sm font-semibold">WebGL tidak aktif di browser ini</p>
        <p className="mt-1 text-xs text-slate-400">
          Status 19 karyawan tetap tersinkronisasi secara real-time di panel aktivitas.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full min-h-[460px] overflow-hidden rounded-xl bg-[#070b14]">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ position: [16.5, 13.8, 16.8], fov: 38 }}
      >
        <color attach="background" args={["#070b14"]} />
        <fog attach="fog" args={["#070b14", 26, 52]} />

        <ambientLight intensity={0.85} />
        <directionalLight
          position={[14, 22, 16]}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight position={[-5, 8.6, 0]} intensity={0.9} color="#c084fc" />
        <pointLight position={[0, 5.4, 2]} intensity={0.8} color="#fef3c7" />
        <pointLight position={[-3, 2.2, 2]} intensity={0.8} color="#e0f2fe" />

        <OfficeRooms />
        <MemoSignalBeam latestMemo={latestMemo} />

        {agents.map((agent) => {
          const spot = AGENT_SPOTS[agent.id] ?? {
            position: [0, 0, 0],
            rotationY: 0,
            shirt: "#475569",
            hair: "#1e293b",
            pose: "desk",
          };
          const isHighlighted =
            highlightedActivity !== "ALL" && agent.activity === highlightedActivity;
          return (
            <EmployeeStation
              key={agent.id}
              agent={agent}
              spot={spot}
              isSelected={selectedAgentId === agent.id}
              isHighlighted={isHighlighted}
              onSelect={() => onSelectAgent(agent)}
            />
          );
        })}

        <CameraRig preset={cameraPreset} />
      </Canvas>
    </div>
  );
}
