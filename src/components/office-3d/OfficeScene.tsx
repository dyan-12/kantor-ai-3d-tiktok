"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Billboard, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { AgentRecord, AgentStatus, OfficeMemoRecord } from "@/types/agency";

export type CameraPreset = "overview" | "floor2" | "floor1" | "qc";

interface OfficeSceneProps {
  agents: AgentRecord[];
  latestMemo: OfficeMemoRecord | null;
  selectedAgentId: string | null;
  onSelectAgent: (agent: AgentRecord) => void;
  cameraPreset: CameraPreset;
}

interface DeskLayout {
  position: [number, number, number];
  rotationY: number;
  accent: string;
}

const DESK_LAYOUTS: Record<string, DeskLayout> = {
  "ceo-orchestrator": {
    position: [0, 3.6, -3.5],
    rotationY: 0,
    accent: "#0f172a",
  },
  "video-analyst": {
    position: [-5.4, 0, 2.0],
    rotationY: 0.45,
    accent: "#0284c7",
  },
  "script-copywriter": {
    position: [-2.8, 0, -1.3],
    rotationY: 0.2,
    accent: "#0d9488",
  },
  "video-editor": {
    position: [0, 0, -2.5],
    rotationY: 0,
    accent: "#4f46e5",
  },
  "qc-approval-officer": {
    position: [2.8, 0, -1.3],
    rotationY: -0.2,
    accent: "#d97706",
  },
  "tiktok-publisher": {
    position: [5.4, 0, 2.0],
    rotationY: -0.45,
    accent: "#e11d48",
  },
};

function getStatusColor(status: AgentStatus, isLockedPublisher: boolean): string {
  if (isLockedPublisher && status === "IDLE") return "#dc2626";
  switch (status) {
    case "WORKING":
      return "#0284c7";
    case "WAITING_APPROVAL":
      return "#f59e0b";
    case "DONE":
      return "#10b981";
    default:
      return "#64748b";
  }
}

function getBadgePalette(
  status: AgentStatus,
  isLocked: boolean
): { bg: string; border: string; title: string; sub: string } {
  if (isLocked && status === "IDLE") {
    return {
      bg: "rgba(69, 10, 10, 0.92)",
      border: "#ef4444",
      title: "#fecdd3",
      sub: "#fda4af",
    };
  }
  switch (status) {
    case "WORKING":
      return {
        bg: "rgba(8, 47, 73, 0.92)",
        border: "#38bdf8",
        title: "#e0f2fe",
        sub: "#7dd3fc",
      };
    case "WAITING_APPROVAL":
      return {
        bg: "rgba(69, 26, 3, 0.92)",
        border: "#f59e0b",
        title: "#fef3c7",
        sub: "#fcd34d",
      };
    case "DONE":
      return {
        bg: "rgba(6, 78, 59, 0.92)",
        border: "#10b981",
        title: "#d1fae5",
        sub: "#6ee7b7",
      };
    default:
      return {
        bg: "rgba(15, 23, 42, 0.92)",
        border: "#475569",
        title: "#e2e8f0",
        sub: "#94a3b8",
      };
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

function AgentStatusBillboard({
  agent,
  isLocked,
  isSelected,
  yOffset,
  onSelect,
}: {
  agent: AgentRecord;
  isLocked: boolean;
  isSelected: boolean;
  yOffset: number;
  onSelect: () => void;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 560;
    canvas.height = 148;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const palette = getBadgePalette(agent.status, isLocked);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      drawRoundedRect(ctx, 8, 8, 544, 132, 22);
      ctx.fillStyle = palette.bg;
      ctx.fill();
      ctx.lineWidth = isSelected ? 6 : 3.5;
      ctx.strokeStyle = isSelected ? "#38bdf8" : palette.border;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = palette.title;
      ctx.font = "600 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(`${agent.name} — ${agent.role}`, 280, 54, 512);

      ctx.fillStyle = palette.sub;
      ctx.font = "700 22px ui-monospace, monospace";
      const subText = `${isLocked ? "LOCKED • " : ""}${agent.status}`;
      ctx.fillText(subText, 280, 102, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }, [agent.name, agent.role, agent.status, isLocked, isSelected]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <Billboard position={[0, yOffset, 0]} follow lockX={false} lockY={false} lockZ={false}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
      >
        <planeGeometry args={[2.15, 0.57]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} />
      </mesh>
    </Billboard>
  );
}

function resolveAgentIdByLabel(label: string): string | null {
  const lower = label.toLowerCase();
  if (lower.includes("ceo") || lower.includes("orchestrator")) return "ceo-orchestrator";
  if (lower.includes("analyst")) return "video-analyst";
  if (lower.includes("script") || lower.includes("copywriter")) return "script-copywriter";
  if (lower.includes("editor")) return "video-editor";
  if (lower.includes("qc") || lower.includes("approval")) return "qc-approval-officer";
  if (lower.includes("publisher")) return "tiktok-publisher";
  return null;
}

function CameraRig({ preset }: { preset: CameraPreset }) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const targetPos = useRef(new THREE.Vector3(10.5, 8.2, 11.8));
  const lookAtPos = useRef(new THREE.Vector3(0, 1.5, -0.5));
  const animating = useRef(false);

  useEffect(() => {
    if (preset === "overview") {
      targetPos.current.set(10.5, 8.2, 11.8);
      lookAtPos.current.set(0, 1.5, -0.5);
    } else if (preset === "floor2") {
      targetPos.current.set(4.5, 6.4, 3.2);
      lookAtPos.current.set(0, 4.3, -3.5);
    } else if (preset === "floor1") {
      targetPos.current.set(0, 5.2, 10.2);
      lookAtPos.current.set(0, 0.8, -0.5);
    } else if (preset === "qc") {
      targetPos.current.set(6.8, 3.8, 5.8);
      lookAtPos.current.set(4.1, 1.0, 0.4);
    }
    animating.current = true;
  }, [preset]);

  useFrame((_, delta) => {
    if (!animating.current) return;
    const step = Math.min(1, delta * 3.5);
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
      minDistance={5}
      maxDistance={24}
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
    const fromLayout = DESK_LAYOUTS[fromId];
    const toLayout = DESK_LAYOUTS[toId];
    if (!fromLayout || !toLayout) return null;
    const start = new THREE.Vector3(
      fromLayout.position[0],
      fromLayout.position[1] + 1.8,
      fromLayout.position[2]
    );
    const end = new THREE.Vector3(
      toLayout.position[0],
      toLayout.position[1] + 1.8,
      toLayout.position[2]
    );
    return { start, end };
  }, [latestMemo]);

  useFrame((_, delta) => {
    if (!pulseRef.current || !endpoints) return;
    elapsedRef.current += delta;
    const t = (elapsedRef.current * 0.7) % 1;
    pulseRef.current.position.lerpVectors(endpoints.start, endpoints.end, t);
    pulseRef.current.position.y += Math.sin(t * Math.PI) * 1.1;
  });

  if (!endpoints) return null;

  return (
    <mesh ref={pulseRef}>
      <sphereGeometry args={[0.16, 16, 16]} />
      <meshStandardMaterial
        color="#38bdf8"
        emissive="#0ea5e9"
        emissiveIntensity={2.2}
      />
    </mesh>
  );
}

function AgentWorkstation({
  agent,
  layout,
  isSelected,
  onSelect,
}: {
  agent: AgentRecord;
  layout: DeskLayout;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const bodyRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const lockRef = useRef<THREE.Group>(null);
  const timeRef = useRef(0);

  const isPublisher = agent.id === "tiktok-publisher";
  const isLocked = isPublisher && agent.role.toLowerCase().includes("terkunci");
  const statusColor = getStatusColor(agent.status, isLocked);

  useFrame((_, delta) => {
    timeRef.current += delta;
    const t = timeRef.current;
    if (bodyRef.current) {
      if (agent.status === "WORKING") {
        bodyRef.current.position.y = Math.sin(t * 6) * 0.05;
        bodyRef.current.rotation.z = Math.sin(t * 4) * 0.04;
      } else if (agent.status === "WAITING_APPROVAL") {
        bodyRef.current.position.y = Math.sin(t * 2.5) * 0.04;
        bodyRef.current.rotation.z = 0;
      } else {
        bodyRef.current.position.y = Math.sin(t * 1.4) * 0.02;
        bodyRef.current.rotation.z = 0;
      }
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = t * (agent.status === "WORKING" ? 1.8 : 0.4);
    }
    if (lockRef.current) {
      lockRef.current.rotation.y = t * 0.8;
      lockRef.current.position.y = 2.05 + Math.sin(t * 2) * 0.06;
    }
  });

  const isCeo = agent.floor === 2;
  const deskWidth = isCeo ? 2.6 : 1.95;

  return (
    <group
      position={layout.position}
      rotation={[0, layout.rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Selection Ring on Floor */}
      <mesh
        ref={ringRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.02, 0]}
      >
        <ringGeometry args={[1.15, isSelected ? 1.38 : 1.28, 32]} />
        <meshStandardMaterial
          color={isSelected ? "#38bdf8" : statusColor}
          emissive={isSelected ? "#0284c7" : statusColor}
          emissiveIntensity={agent.status === "WORKING" || isSelected ? 1.2 : 0.4}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Workstation Desk */}
      <RoundedBox
        args={[deskWidth, 0.1, 1.05]}
        radius={0.03}
        position={[0, 0.78, 0.25]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={isCeo ? "#1e293b" : "#f1f5f9"} roughness={0.4} />
      </RoundedBox>

      {/* Desk Legs */}
      {[
        [-deskWidth / 2 + 0.12, 0.39, -0.18],
        [deskWidth / 2 - 0.12, 0.39, -0.18],
        [-deskWidth / 2 + 0.12, 0.39, 0.68],
        [deskWidth / 2 - 0.12, 0.39, 0.68],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos as [number, number, number]} castShadow>
          <boxGeometry args={[0.08, 0.78, 0.08]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}

      {/* Dual / Ultrawide Monitors */}
      <group position={[0, 1.12, 0.46]}>
        <mesh castShadow>
          <boxGeometry args={[isCeo ? 1.35 : 0.96, 0.54, 0.05]} />
          <meshStandardMaterial color="#0f172a" roughness={0.3} />
        </mesh>
        <mesh position={[0, 0, -0.03]}>
          <planeGeometry args={[isCeo ? 1.26 : 0.88, 0.46]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={agent.status === "IDLE" ? 0.35 : 1.1}
          />
        </mesh>
        {/* Monitor Stand */}
        <mesh position={[0, -0.31, 0]}>
          <cylinderGeometry args={[0.04, 0.06, 0.16, 12]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      </group>

      {/* Office Chair */}
      <group position={[0, 0, -0.45]}>
        <mesh position={[0, 0.46, 0]} castShadow>
          <boxGeometry args={[0.52, 0.08, 0.48]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 0.78, -0.22]} castShadow>
          <boxGeometry args={[0.48, 0.56, 0.08]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
        <mesh position={[0, 0.23, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.46, 10]} />
          <meshStandardMaterial color="#475569" />
        </mesh>
      </group>

      {/* Stylized 3D AI Agent Avatar */}
      <group ref={bodyRef} position={[0, 0, -0.32]}>
        {/* Torso */}
        <RoundedBox
          args={[0.44, 0.54, 0.28]}
          radius={0.08}
          position={[0, 0.92, 0]}
          castShadow
        >
          <meshStandardMaterial color={layout.accent} roughness={0.45} />
        </RoundedBox>
        {/* Head */}
        <mesh position={[0, 1.38, 0]} castShadow>
          <sphereGeometry args={[0.21, 20, 20]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.35} />
        </mesh>
        {/* AI Visor */}
        <mesh position={[0, 1.4, 0.16]}>
          <boxGeometry args={[0.26, 0.09, 0.1]} />
          <meshStandardMaterial
            color={statusColor}
            emissive={statusColor}
            emissiveIntensity={1.3}
          />
        </mesh>
      </group>

      {/* 3D Security Padlock Barrier for TikTok Publisher when Locked */}
      {isPublisher && (
        <group ref={lockRef} position={[0, 2.05, 0.2]}>
          <mesh>
            <boxGeometry args={[0.34, 0.26, 0.16]} />
            <meshStandardMaterial
              color={isLocked ? "#ef4444" : "#10b981"}
              emissive={isLocked ? "#b91c1c" : "#059669"}
              emissiveIntensity={0.9}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, 0.18, 0]}>
            <torusGeometry args={[0.11, 0.032, 10, 20, Math.PI]} />
            <meshStandardMaterial
              color={isLocked ? "#fca5a5" : "#a7f3d0"}
              metalness={0.7}
              roughness={0.2}
            />
          </mesh>
        </group>
      )}

      {/* WebGL Billboard Badge (Zero DOM Portal Overhead) */}
      <AgentStatusBillboard
        agent={agent}
        isLocked={isLocked}
        isSelected={isSelected}
        yOffset={isPublisher ? 2.65 : 2.15}
        onSelect={onSelect}
      />
    </group>
  );
}

function OfficeArchitecture() {
  return (
    <group>
      {/* Floor 1 Slab */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[17, 11.5]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.65} metalness={0.05} />
      </mesh>

      {/* Floor 1 Subtle Studio Grid */}
      <gridHelper args={[16, 16, "#94a3b8", "#e2e8f0"]} position={[0, 0.005, 0]} />

      {/* Back Wall */}
      <mesh position={[0, 3.6, -5.6]} receiveShadow>
        <boxGeometry args={[17, 7.2, 0.25]} />
        <meshStandardMaterial color="#1e293b" roughness={0.7} />
      </mesh>

      {/* Glass Side Walls */}
      <mesh position={[-8.4, 3.6, 0]}>
        <boxGeometry args={[0.12, 7.2, 11.5]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.18}
          roughness={0.1}
        />
      </mesh>
      <mesh position={[8.4, 3.6, 0]}>
        <boxGeometry args={[0.12, 7.2, 11.5]} />
        <meshPhysicalMaterial
          color="#bae6fd"
          transparent
          opacity={0.18}
          roughness={0.1}
        />
      </mesh>

      {/* Floor 2 Mezzanine Slab (CEO Executive Suite) */}
      <RoundedBox
        args={[7.8, 0.24, 4.6]}
        radius={0.04}
        position={[0, 3.48, -3.3]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color="#334155" roughness={0.5} metalness={0.2} />
      </RoundedBox>

      {/* Structural Support Columns */}
      {[-3.6, 3.6].map((x) => (
        <mesh key={x} position={[x, 1.75, -1.2]} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 3.5, 16]} />
          <meshStandardMaterial color="#475569" metalness={0.6} roughness={0.3} />
        </mesh>
      ))}

      {/* Floor 2 Glass Balustrade */}
      <mesh position={[0, 4.1, -1.05]}>
        <boxGeometry args={[7.6, 1.0, 0.06]} />
        <meshPhysicalMaterial
          color="#7dd3fc"
          transparent
          opacity={0.28}
          roughness={0.08}
        />
      </mesh>

      {/* Architectural Staircase from Floor 1 to Floor 2 */}
      <group position={[-5.3, 0, -3.2]}>
        {Array.from({ length: 10 }).map((_, idx) => (
          <mesh
            key={idx}
            position={[idx * 0.18, idx * 0.35 + 0.17, 0]}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[0.26, 0.14, 1.1]} />
            <meshStandardMaterial color="#475569" roughness={0.45} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export default function OfficeScene({
  agents,
  latestMemo,
  selectedAgentId,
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
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-6 text-center text-slate-200">
        <p className="text-sm font-semibold">WebGL tidak aktif di browser ini</p>
        <p className="mt-1 text-xs text-slate-400">
          Status agen tetap tersinkronisasi secara real-time di panel daftar agen.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full min-h-[420px] overflow-hidden rounded-xl bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900">
      <Canvas
        shadows={{ type: THREE.PCFShadowMap }}
        dpr={[1, 2]}
        camera={{ position: [10.5, 8.2, 11.8], fov: 44 }}
      >
        <color attach="background" args={["#0b1120"]} />
        <fog attach="fog" args={["#0b1120", 18, 36]} />

        <ambientLight intensity={0.75} />
        <directionalLight
          position={[8, 14, 10]}
          intensity={1.35}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <pointLight position={[0, 6.2, -3.2]} intensity={1.2} color="#fef3c7" />
        <pointLight position={[0, 2.8, 2.5]} intensity={0.8} color="#e0f2fe" />

        <OfficeArchitecture />
        <MemoSignalBeam latestMemo={latestMemo} />

        {agents.map((agent) => {
          const layout = DESK_LAYOUTS[agent.id] ?? {
            position: [0, 0, 0],
            rotationY: 0,
            accent: "#334155",
          };
          return (
            <AgentWorkstation
              key={agent.id}
              agent={agent}
              layout={layout}
              isSelected={selectedAgentId === agent.id}
              onSelect={() => onSelectAgent(agent)}
            />
          );
        })}

        <CameraRig preset={cameraPreset} />
      </Canvas>
    </div>
  );
}
