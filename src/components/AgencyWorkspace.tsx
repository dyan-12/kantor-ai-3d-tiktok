"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Building2,
  Database,
  FileText,
  KeyRound,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
} from "lucide-react";
import type {
  AgencySnapshot,
  AgentActivity,
  AgentRecord,
  OfficeMemoRecord,
  ProjectStatus,
  VideoProjectRecord,
} from "@/types/agency";
import type { CameraPreset } from "./office-3d/OfficeScene";
import { ApiSettingsModal } from "./ApiSettingsModal";
import { ApprovalReportPanel } from "./ApprovalReportPanel";
import { NewProjectModal } from "./NewProjectModal";
import { TeamMonitorPanel } from "./TeamMonitorPanel";

const OfficeScene = dynamic(() => import("./office-3d/OfficeScene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[460px] items-center justify-center rounded-xl border border-slate-800 bg-[#070b14] text-xs text-slate-400">
      Memuat Kantor 3D Isometrik (3 Lantai &bull; 19 Karyawan)...
    </div>
  ),
});

const GEMINI_KEY_STORAGE = "kantor_ai_gemini_key";
const GEMINI_MODEL_STORAGE = "kantor_ai_gemini_model";
const DEFAULT_MODEL = "gemini-3.5-flash-lite";

const ACTIVITY_PILLS: Array<{
  key: AgentActivity;
  dotColor: string;
}> = [
  { key: "Kerja", dotColor: "bg-indigo-400" },
  { key: "Ngobrol", dotColor: "bg-cyan-400" },
  { key: "Makan", dotColor: "bg-amber-400" },
  { key: "Ngopi", dotColor: "bg-orange-400" },
  { key: "Istirahat", dotColor: "bg-emerald-400" },
  { key: "Main Game", dotColor: "bg-pink-400" },
  { key: "Jalan", dotColor: "bg-slate-400" },
];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function AgencyWorkspace() {
  const [snapshot, setSnapshot] = useState<AgencySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<AgentRecord | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("overview");
  const [highlightedActivity, setHighlightedActivity] = useState<
    AgentActivity | "ALL"
  >("ALL");

  // Search & Filter (executed on backend)
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "ALL">("ALL");

  // Modals & Mobile Tabs
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"3d" | "projects" | "team">("3d");

  // Gemini Settings (client localStorage)
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState(DEFAULT_MODEL);

  // Pipeline state
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "info" | "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const searchRef = useRef(searchQuery);
  const statusRef = useRef(statusFilter);

  useEffect(() => {
    searchRef.current = searchQuery;
    statusRef.current = statusFilter;
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const savedKey = window.localStorage.getItem(GEMINI_KEY_STORAGE) ?? "";
      const savedModel =
        window.localStorage.getItem(GEMINI_MODEL_STORAGE) ?? DEFAULT_MODEL;
      setGeminiKey(savedKey);
      setGeminiModel(savedModel);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const fetchSnapshot = useCallback(async (manual = false) => {
    try {
      const params = new URLSearchParams({
        limit: "25",
        offset: "0",
      });
      if (searchRef.current.trim()) {
        params.set("search", searchRef.current.trim());
      }
      if (statusRef.current !== "ALL") {
        params.set("status", statusRef.current);
      }
      const res = await fetch(`/api/agency?${params.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Gagal mengambil data agensi.");
      const data = (await res.json()) as AgencySnapshot;
      setSnapshot(data);

      setSelectedProjectId((prev) => {
        if (prev && data.projects.some((p) => p.id === prev)) return prev;
        return data.projects[0]?.id ?? null;
      });
      setSelectedAgent((prev) => {
        if (!prev) return data.agents[0] ?? null;
        return data.agents.find((a) => a.id === prev.id) ?? data.agents[0] ?? null;
      });
    } catch {
      if (manual) {
        setToast({
          type: "error",
          text: "Gagal menyinkronkan data terbaru dari server.",
        });
      }
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, []);

  async function handleManualRefresh() {
    setRefreshing(true);
    await fetchSnapshot(true);
  }

  useEffect(() => {
    const initial = window.setTimeout(() => {
      void fetchSnapshot(false);
    }, 0);
    const timer = window.setInterval(() => {
      void fetchSnapshot(false);
    }, 2500);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [fetchSnapshot]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSnapshot(false);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, statusFilter, fetchSnapshot]);

  const activeProject: VideoProjectRecord | null = useMemo(() => {
    if (!snapshot || snapshot.projects.length === 0) return null;
    return (
      snapshot.projects.find((p) => p.id === selectedProjectId) ??
      snapshot.projects[0]
    );
  }, [snapshot, selectedProjectId]);

  const publisherAgent = useMemo(() => {
    return snapshot?.agents.find((a) => a.id === "tiktok-publisher") ?? null;
  }, [snapshot]);

  const isPublisherLocked = Boolean(
    publisherAgent && publisherAgent.role.toLowerCase().includes("terkunci")
  );

  const pendingApprovalCount = useMemo(() => {
    return (
      snapshot?.projects.filter((p) => p.status === "PENDING_APPROVAL").length ??
      0
    );
  }, [snapshot]);

  const publishedOrApprovedCount = useMemo(() => {
    return (
      snapshot?.projects.filter(
        (p) => p.status === "APPROVED" || p.status === "PUBLISHED"
      ).length ?? 0
    );
  }, [snapshot]);

  const activityCounts = useMemo(() => {
    const counts: Record<AgentActivity, number> = {
      Kerja: 0,
      Ngobrol: 0,
      Makan: 0,
      Ngopi: 0,
      Istirahat: 0,
      "Main Game": 0,
      Jalan: 0,
    };
    for (const a of snapshot?.agents ?? []) {
      counts[a.activity] = (counts[a.activity] ?? 0) + 1;
    }
    return counts;
  }, [snapshot]);

  function handleSaveApiSettings(nextKey: string, nextModel: string) {
    setGeminiKey(nextKey);
    setGeminiModel(nextModel);
    window.localStorage.setItem(GEMINI_KEY_STORAGE, nextKey);
    window.localStorage.setItem(GEMINI_MODEL_STORAGE, nextModel);
    setToast({
      type: "success",
      text: `Pengaturan Gemini disimpan (Model: ${nextModel}).`,
    });
  }

  const runPipelineForProject = useCallback(
    async (projectId: string, fromEditorOnly = false) => {
      const stages: Array<{
        key: "ANALYST" | "COPYWRITER" | "EDITOR" | "QC";
        label: string;
      }> = fromEditorOnly
        ? [
            {
              key: "EDITOR",
              label: "Tim Lantai 2 (Suara, Motion, Editing) merender revisi FFmpeg...",
            },
            {
              key: "QC",
              label:
                "Sinta (QC & Approval Officer) menyiapkan Laporan Pratinjau Siap Upload...",
            },
          ]
        : [
            {
              key: "ANALYST",
              label:
                "Tim Riset & Analyst (Lantai 1) menganalisis video via Gemini Multimodal...",
            },
            {
              key: "COPYWRITER",
              label:
                "Tim SEO & Penulis Naskah (Lantai 1) meracik hook, caption, dan hashtag...",
            },
            {
              key: "EDITOR",
              label:
                "Studio Suara, Motion & Editing (Lantai 2) memproduksi klip FFmpeg 9:16...",
            },
            {
              key: "QC",
              label:
                "Sinta (QC) menghentikan pipeline di PENDING_APPROVAL untuk Owner...",
            },
          ];

      let lastWarning: string | undefined;
      for (const step of stages) {
        setBusyStage(step.label);
        const res = await fetch(`/api/projects/${projectId}/advance`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
          },
          body: JSON.stringify({
            stage: step.key,
            model: geminiModel,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          warning?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Gagal pada tahap ${step.key}.`);
        }
        if (data.warning) {
          lastWarning = data.warning;
        }
        await fetchSnapshot(false);
        await delay(550);
      }

      setBusyStage(null);
      setToast({
        type: lastWarning ? "warning" : "success",
        text: lastWarning
          ? `Laporan Pratinjau siap di QC (${lastWarning}).`
          : "Laporan Pratinjau Siap Upload menunggu persetujuan manual Owner!",
      });
    },
    [fetchSnapshot, geminiKey, geminiModel]
  );

  async function handleCreateAndRunBrief(payload: {
    title: string;
    rawVideoUrl: string;
    targetInstruction: string;
  }) {
    setBusyStage("Pak Arya (CEO Lantai 3) menerima brief dan mendelegasikan tugas...");
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          model: geminiModel,
        }),
      });
      const data = (await res.json()) as {
        project?: VideoProjectRecord;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || "Gagal membuat proyek baru.");
      }

      setSelectedProjectId(data.project.id);
      setMobileTab("projects");
      await fetchSnapshot(false);
      await delay(500);
      await runPipelineForProject(data.project.id, false);
    } catch (err) {
      setBusyStage(null);
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Pipeline gagal dijalankan.",
      });
      throw err;
    }
  }

  async function handleSaveMetadata(
    projectId: string,
    payload: { caption: string; hashtags: string }
  ) {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      throw new Error(data.error || "Gagal memperbarui caption & hashtag.");
    }
    await fetchSnapshot(false);
  }

  async function handleApproveAndUnlock(projectId: string) {
    setBusyStage(
      "Persetujuan Owner diterima — membuka kunci TikTok Publisher (Zeta)..."
    );
    try {
      const approveRes = await fetch(`/api/projects/${projectId}/approve`, {
        method: "POST",
      });
      const approveData = (await approveRes.json()) as { error?: string };
      if (!approveRes.ok) {
        throw new Error(approveData.error || "Gagal menyetujui proyek.");
      }
      await fetchSnapshot(false);
      await delay(900);

      setBusyStage(
        "Zeta (TikTok Publisher Terbuka) menuntaskan tahapan akhir publikasi..."
      );
      const pubRes = await fetch(`/api/projects/${projectId}/publish`, {
        method: "POST",
      });
      const pubData = (await pubRes.json()) as { error?: string };
      if (!pubRes.ok) {
        throw new Error(pubData.error || "Gagal mengeksekusi Publisher.");
      }

      await fetchSnapshot(false);
      setToast({
        type: "success",
        text: "Disetujui Owner! TikTok Publisher terbuka dan tahapan akhir selesai.",
      });
    } finally {
      setBusyStage(null);
    }
  }

  async function handleRequestRevision(projectId: string, notes: string) {
    setBusyStage("Mengembalikan proyek ke Video Editor Lantai 2 dengan catatan revisi...");
    try {
      const res = await fetch(`/api/projects/${projectId}/revision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionNotes: notes }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengirim permintaan revisi.");
      }
      await fetchSnapshot(false);
      await delay(600);
      await runPipelineForProject(projectId, true);
    } finally {
      setBusyStage(null);
    }
  }

  async function handleDeleteProject(projectId: string) {
    const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
    if (res.ok) {
      setToast({ type: "info", text: `Proyek ${projectId} dihapus.` });
      await fetchSnapshot(false);
    }
  }

  async function handleSendOwnerChat(payload: {
    projectId: string;
    toAgent: string;
    message: string;
  }) {
    const res = await fetch("/api/memos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: payload.projectId,
        fromAgent: "Owner",
        toAgent: payload.toAgent,
        message: payload.message,
      }),
    });
    if (!res.ok) {
      setToast({ type: "error", text: "Gagal mengirim pesan ke obrolan tim." });
      return;
    }
    await fetchSnapshot(false);
  }

  const latestMemo: OfficeMemoRecord | null = snapshot?.memos[0] ?? null;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400 ring-1 ring-sky-500/30">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
                Kantor AI 3D — Agensi Konten TikTok
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Database className="h-3 w-3 text-emerald-400" />
                  <span>
                    {snapshot?.storageMode === "neon"
                      ? "Neon PostgreSQL Terhubung"
                      : "Mode Dev Lokal (Siap Neon DATABASE_URL)"}
                  </span>
                </span>
                <span className="hidden sm:inline">&bull;</span>
                <span className="hidden sm:inline text-slate-300">
                  3 Lantai &bull; {snapshot?.agents.length ?? 19} Karyawan AI
                </span>
                <span className="hidden md:inline">&bull;</span>
                <span className="hidden md:inline text-slate-300">
                  Model:{" "}
                  {geminiModel === DEFAULT_MODEL
                    ? "Gemini Hydrogen (3.5 Flash Lite)"
                    : geminiModel}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden sm:inline">Sinkron</span>
            </button>

            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
            >
              <KeyRound
                className={`h-3.5 w-3.5 ${
                  geminiKey ? "text-emerald-400" : "text-amber-400"
                }`}
              />
              <span>Pengaturan API</span>
            </button>

            <button
              type="button"
              onClick={() => setNewProjectModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Proyek Baru</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1480px] space-y-5 px-4 py-5 sm:px-6">
        {/* Toast Alert */}
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs ${
              toast.type === "success"
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
                : toast.type === "warning"
                  ? "border-amber-500/40 bg-amber-950/50 text-amber-200"
                  : toast.type === "error"
                    ? "border-rose-500/40 bg-rose-950/50 text-rose-200"
                    : "border-sky-500/40 bg-sky-950/50 text-sky-200"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-[11px] underline opacity-80 hover:opacity-100"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Compact 2-4 Column Metric Cards */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Total Proyek Video</span>
              <FileText className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-slate-100">
              {snapshot?.totalProjects ?? 0}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Menunggu Persetujuan</span>
              <Activity className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-amber-300">
              {pendingApprovalCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Disetujui / Rilis</span>
              <Layers className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-1.5 text-2xl font-semibold text-emerald-300">
              {publishedOrApprovedCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Terminal Publisher</span>
              {isPublisherLocked ? (
                <Lock className="h-4 w-4 text-rose-400" />
              ) : (
                <Unlock className="h-4 w-4 text-emerald-400" />
              )}
            </div>
            <p
              className={`mt-1.5 text-sm font-semibold ${
                isPublisherLocked ? "text-rose-300" : "text-emerald-300"
              }`}
            >
              {isPublisherLocked
                ? "Terkunci (Human-in-the-Loop)"
                : "Terbuka (Disetujui Owner)"}
            </p>
          </div>
        </section>

        {/* Mobile View Switcher */}
        <div className="flex rounded-xl border border-slate-800 bg-slate-900 p-1 lg:hidden">
          {[
            { id: "3d", label: "Kantor 3D" },
            { id: "team", label: "Progres & Tim" },
            { id: "projects", label: "Proyek & QC" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id as "3d" | "projects" | "team")}
              className={`flex-1 rounded-lg py-2 text-xs font-medium transition-colors ${
                mobileTab === tab.id
                  ? "bg-sky-600 text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Main Split Workspace */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: 3-Floor Isometric Office + Activity Bar + Inspector + Progress/Chat/Team */}
          <div
            className={`space-y-4 lg:col-span-7 ${
              mobileTab === "projects" ? "hidden lg:block" : ""
            }`}
          >
            {/* 3D Viewport Card */}
            <div
              className={`rounded-2xl border border-slate-800 bg-slate-900/90 p-3 ${
                mobileTab === "team" ? "hidden lg:block" : ""
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Kantor AI 3D Isometrik (3 Lantai)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    L3: CEO &amp; Game &bull; L2: Studio Suara, Motion, Editing &amp; Lounge
                    &bull; L1: Riset/SEO/Naskah, QC &amp; Lobby
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "overview", label: "Isometrik 3L" },
                      { id: "floor3", label: "L3: CEO & Game" },
                      { id: "floor2", label: "L2: Studio & Edit" },
                      { id: "floor1", label: "L1: Riset & QC" },
                      { id: "qc", label: "Fokus QC" },
                    ] as const
                  ).map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCameraPreset(preset.id)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        cameraPreset === preset.id
                          ? "border-sky-500 bg-sky-500/20 text-sky-200"
                          : "border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-[480px] w-full">
                <OfficeScene
                  agents={snapshot?.agents ?? []}
                  latestMemo={latestMemo}
                  selectedAgentId={selectedAgent?.id ?? null}
                  highlightedActivity={highlightedActivity}
                  onSelectAgent={(agent) => setSelectedAgent(agent)}
                  cameraPreset={cameraPreset}
                />
              </div>

              {/* Bottom Activity Status Bar (Live Counts from Neon Agents) */}
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/95 px-3 py-2.5">
                {ACTIVITY_PILLS.map((pill) => {
                  const count = activityCounts[pill.key] ?? 0;
                  const active = highlightedActivity === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      onClick={() =>
                        setHighlightedActivity((prev) =>
                          prev === pill.key ? "ALL" : pill.key
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? "border-sky-400 bg-sky-500/20 text-sky-100"
                          : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800"
                      }`}
                    >
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${pill.dotColor}`}
                      />
                      <span>{pill.key}</span>
                      <span className="font-mono font-semibold text-slate-100">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Employee Spotlight */}
              {selectedAgent && (
                <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/80 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bot className="h-4 w-4 text-sky-400" />
                      <span className="text-xs font-semibold text-slate-100">
                        {selectedAgent.name} — {selectedAgent.role}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        Lantai {selectedAgent.floor} &bull; {selectedAgent.room}
                      </span>
                    </div>
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                      {selectedAgent.activity} &bull; {selectedAgent.status}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-emerald-300">
                    Sedang sibuk: {selectedAgent.currentTask}
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {selectedAgent.systemPrompt}
                  </p>
                </div>
              )}
            </div>

            {/* Progres, Obrolan Tim & Aktivitas 19 Karyawan */}
            <div className={mobileTab === "3d" ? "hidden lg:block" : ""}>
              <TeamMonitorPanel
                agents={snapshot?.agents ?? []}
                memos={snapshot?.memos ?? []}
                activeProject={activeProject}
                busyStage={busyStage}
                selectedAgentId={selectedAgent?.id ?? null}
                highlightedActivity={highlightedActivity}
                onSelectActivity={setHighlightedActivity}
                onSelectAgent={(agent) => setSelectedAgent(agent)}
                onSendOwnerChat={handleSendOwnerChat}
              />
            </div>
          </div>

          {/* Right Column: Project List + Approval Report Panel */}
          <div
            className={`space-y-4 lg:col-span-5 ${
              mobileTab !== "projects" ? "hidden lg:block" : ""
            }`}
          >
            {/* Project Filter & Selector */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  Antrean Proyek Konten
                </h2>
                <button
                  type="button"
                  onClick={() => setNewProjectModalOpen(true)}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  + Tambah Brief
                </button>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    id="project-search-input"
                    name="projectSearch"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari ID / judul proyek..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <select
                  id="project-status-filter"
                  name="projectStatusFilter"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as ProjectStatus | "ALL")
                  }
                  aria-label="Filter status proyek"
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                  <option value="ANALYZING">ANALYZING</option>
                  <option value="EDITING">EDITING</option>
                  <option value="REVISION">REVISION</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                </select>
              </div>

              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1">
                {loading ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    Memuat proyek dari database...
                  </p>
                ) : snapshot && snapshot.projects.length > 0 ? (
                  snapshot.projects.map((proj) => {
                    const isActive = activeProject?.id === proj.id;
                    return (
                      <div
                        key={proj.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition-colors ${
                          isActive
                            ? "border-sky-500/70 bg-slate-800/90"
                            : "border-slate-800 bg-slate-950/70 hover:bg-slate-800/50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedProjectId(proj.id)}
                          className="flex flex-1 flex-col items-start text-left"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-sky-400">
                              {proj.id}
                            </span>
                            <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                              {proj.status}
                            </span>
                          </div>
                          <span className="mt-1 text-xs font-medium text-slate-100">
                            {proj.title}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDeleteProject(proj.id)}
                          className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-900 hover:text-rose-400"
                          aria-label={`Hapus proyek ${proj.id}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-5 text-center">
                    <p className="text-xs font-medium text-slate-300">
                      Belum ada proyek video aktif
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Klik &ldquo;Proyek Baru&rdquo; untuk mengirim video mentah ke
                      CEO (Lantai 3).
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Active Project & Owner Approval Report */}
            {activeProject && (
              <ApprovalReportPanel
                key={`${activeProject.id}:${activeProject.status}:${activeProject.caption}:${activeProject.hashtags}`}
                project={activeProject}
                busyStage={busyStage}
                onSaveMetadata={handleSaveMetadata}
                onApproveAndUnlock={handleApproveAndUnlock}
                onRequestRevision={handleRequestRevision}
                onRunPipeline={runPipelineForProject}
              />
            )}
          </div>
        </div>
      </main>

      {apiModalOpen && (
        <ApiSettingsModal
          open={apiModalOpen}
          apiKey={geminiKey}
          model={geminiModel}
          onClose={() => setApiModalOpen(false)}
          onSave={handleSaveApiSettings}
        />
      )}

      {newProjectModalOpen && (
        <NewProjectModal
          open={newProjectModalOpen}
          onClose={() => setNewProjectModalOpen(false)}
          onSubmitBrief={handleCreateAndRunBrief}
        />
      )}
    </div>
  );
}
