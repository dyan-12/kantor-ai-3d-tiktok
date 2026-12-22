"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Box,
  ClipboardCheck,
  Clock,
  Database,
  Eye,
  FileText,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCog,
} from "lucide-react";
import { getDeviceClockInfo, type DeviceClockInfo } from "@/lib/device-clock";
import { DEFAULT_GEMINI_MODEL } from "@/lib/gemini-models";
import type {
  AgencySnapshot,
  AgentAccessory,
  AgentActivity,
  AgentGender,
  AgentHairStyle,
  AgentRecord,
  DailyAnalyticsReport,
  OfficeMemoRecord,
  ProjectStatus,
  SocialConnectionSummary,
  SocialPlatformId,
  VideoProjectRecord,
} from "@/types/agency";
import type {
  CameraFocusTarget,
  CameraPreset,
  RoomId,
} from "./office-3d/OfficeScene";
import { AccountSettingsModal } from "./AccountSettingsModal";
import { AnalyticsReportPanel } from "./AnalyticsReportPanel";
import { ApiSettingsModal } from "./ApiSettingsModal";
import { ApprovalReportPanel } from "./ApprovalReportPanel";
import { CharacterEditorModal } from "./CharacterEditorModal";
import { LoginScreen } from "./LoginScreen";
import { NewProjectModal } from "./NewProjectModal";
import { TeamMonitorPanel } from "./TeamMonitorPanel";

const OfficeScene = dynamic(() => import("./office-3d/OfficeScene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full min-h-[340px] sm:min-h-[480px] items-center justify-center rounded-xl border border-slate-800 bg-[#070b14] text-xs text-slate-400">
      Memuat Kantor 3D Isometrik (3 Lantai &bull; 35 Karyawan)...
    </div>
  ),
});

const GEMINI_KEY_STORAGE = "kantor_ai_gemini_key";
const GEMINI_MODEL_STORAGE = "kantor_ai_gemini_model";
const PEXELS_KEY_STORAGE = "kantor_ai_pexels_key";
const DEFAULT_MODEL = DEFAULT_GEMINI_MODEL;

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
  { key: "Karaoke", dotColor: "bg-fuchsia-400" },
  { key: "Jalan", dotColor: "bg-slate-400" },
];

export function AgencyWorkspace() {
  const [authState, setAuthState] = useState<{
    loading: boolean;
    authenticated: boolean;
    role: "owner" | "guest" | null;
    username: string | null;
  }>({ loading: true, authenticated: false, role: null, username: null });
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [deviceClock, setDeviceClock] = useState<DeviceClockInfo | null>(null);
  const [socialSummary, setSocialSummary] =
    useState<SocialConnectionSummary | null>(null);

  const [snapshot, setSnapshot] = useState<AgencySnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<AgentRecord | null>(null);
  const [focusTarget, setFocusTarget] = useState<CameraFocusTarget>({
    kind: "preset",
    preset: "overview",
  });
  const [highlightedActivity, setHighlightedActivity] = useState<
    AgentActivity | "ALL"
  >("ALL");

  const handleSelectAgentAndFocus = useCallback((agent: AgentRecord) => {
    setSelectedAgent(agent);
    setFocusTarget({ kind: "employee", agentId: agent.id });
  }, []);

  const handleSelectRoomAndFocus = useCallback((roomId: RoomId) => {
    setFocusTarget({ kind: "room", roomId });
  }, []);

  const handleSelectPresetAndFocus = useCallback((preset: CameraPreset) => {
    setFocusTarget({ kind: "preset", preset });
  }, []);

  const focusLabel = useMemo(() => {
    if (focusTarget.kind === "room") return `Ruangan: ${focusTarget.roomId}`;
    if (focusTarget.kind === "employee") {
      const targetAgent =
        snapshot?.agents.find((item) => item.id === focusTarget.agentId) ??
        selectedAgent;
      return `Karyawan: ${targetAgent?.name ?? "Terpilih"}`;
    }
    return null;
  }, [focusTarget, selectedAgent, snapshot?.agents]);

  // Quick Command Bar (works directly from Phone & Laptop)
  const [quickPrompt, setQuickPrompt] = useState("");
  const [sendingQuick, setSendingQuick] = useState(false);

  // Search & Filter (executed on backend)
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | "ALL">("ALL");

  // Modals & Mobile Tabs & Overflow menu
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<AgentRecord | null>(null);
  const [dailyReports, setDailyReports] = useState<DailyAnalyticsReport[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"3d" | "reports" | "team">("3d");

  // Gemini & Pexels Settings (client localStorage)
  const [geminiKey, setGeminiKey] = useState("");
  const [geminiModel, setGeminiModel] = useState(DEFAULT_MODEL);
  const [pexelsKey, setPexelsKey] = useState("");

  // Pipeline state
  const [busyStage, setBusyStage] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "info" | "success" | "warning" | "error";
    text: string;
  } | null>(null);

  const searchRef = useRef(searchQuery);
  const statusRef = useRef(statusFilter);
  const mutationEpochRef = useRef(0);

  const upsertLocalProject = useCallback((project: VideoProjectRecord) => {
    mutationEpochRef.current += 1;
    setSnapshot((prev) => {
      if (!prev) return prev;
      const exists = prev.projects.some((p) => p.id === project.id);
      const nextProjects = exists
        ? prev.projects.map((p) => (p.id === project.id ? project : p))
        : [project, ...prev.projects];
      return {
        ...prev,
        projects: nextProjects,
        totalProjects: exists ? prev.totalProjects : prev.totalProjects + 1,
      };
    });
  }, []);

  useEffect(() => {
    searchRef.current = searchQuery;
    statusRef.current = statusFilter;
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    let active = true;
    const checkAuth = async () => {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const data = (await res.json()) as {
          authenticated?: boolean;
          role?: "owner" | "guest" | null;
          username?: string | null;
        };
        if (active) {
          setAuthState({
            loading: false,
            authenticated: Boolean(data.authenticated),
            role: data.role ?? null,
            username: data.username ?? null,
          });
        }
      } catch {
        if (active) {
          setAuthState({
            loading: false,
            authenticated: false,
            role: null,
            username: null,
          });
        }
      }
      try {
        const sRes = await fetch("/api/social/settings", { cache: "no-store" });
        if (sRes.ok) {
          const sData = (await sRes.json()) as {
            summary?: SocialConnectionSummary;
          };
          if (active && sData.summary) setSocialSummary(sData.summary);
        }
      } catch {
        // non-blocking
      }
      try {
        const aRes = await fetch("/api/analytics/daily", { cache: "no-store" });
        if (aRes.ok) {
          const aData = (await aRes.json()) as {
            reports?: DailyAnalyticsReport[];
          };
          if (active && Array.isArray(aData.reports)) {
            setDailyReports(aData.reports);
          }
        }
      } catch {
        // non-blocking
      }
    };
    void checkAuth();

    const syncClock = () => setDeviceClock(getDeviceClockInfo(new Date()));
    const raf = window.requestAnimationFrame(syncClock);
    const clockTimer = window.setInterval(syncClock, 1000);

    const frame = window.requestAnimationFrame(() => {
      const savedKey = window.localStorage.getItem(GEMINI_KEY_STORAGE) ?? "";
      const savedModel =
        window.localStorage.getItem(GEMINI_MODEL_STORAGE) ?? DEFAULT_MODEL;
      const savedPexels = window.localStorage.getItem(PEXELS_KEY_STORAGE) ?? "";
      setGeminiKey(savedKey);
      setGeminiModel(savedModel);
      setPexelsKey(savedPexels);
    });
    return () => {
      active = false;
      window.cancelAnimationFrame(raf);
      window.clearInterval(clockTimer);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  const fetchSnapshot = useCallback(async (manual = false) => {
    const startEpoch = mutationEpochRef.current;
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
      if (!manual && mutationEpochRef.current !== startEpoch) {
        return;
      }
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
    }, 5000);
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

  const waitingOwnerCount = useMemo(() => {
    return (
      snapshot?.projects.filter(
        (p) =>
          p.status === "IDEA_REVIEW" ||
          p.status === "SCRIPT_REVIEW" ||
          p.status === "PENDING_APPROVAL"
      ).length ?? 0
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
      Karaoke: 0,
      Jalan: 0,
    };
    for (const a of snapshot?.agents ?? []) {
      counts[a.activity] = (counts[a.activity] ?? 0) + 1;
    }
    return counts;
  }, [snapshot]);

  function handleSaveApiSettings(
    nextKey: string,
    nextModel: string,
    nextPexelsKey: string
  ) {
    setGeminiKey(nextKey);
    setGeminiModel(nextModel);
    setPexelsKey(nextPexelsKey);
    window.localStorage.setItem(GEMINI_KEY_STORAGE, nextKey);
    window.localStorage.setItem(GEMINI_MODEL_STORAGE, nextModel);
    window.localStorage.setItem(PEXELS_KEY_STORAGE, nextPexelsKey);
    setToast({
      type: "success",
      text: `Pengaturan API disimpan (Model: ${nextModel}${nextPexelsKey ? " + Pexels Video Aktif" : ""}).`,
    });
  }

  async function handleCreateAndRunBrief(payload: {
    title?: string;
    rawVideoUrl: string;
    rawVideoUrls?: string[];
    targetInstruction: string;
  }) {
    setBusyStage(
      "Pak Arya (CEO) & Tim Riset menyiapkan 3 pilihan ide lolos QC..."
    );
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
        },
        body: JSON.stringify({
          ...payload,
          model: geminiModel,
          autoRunIdeas: true,
        }),
      });
      const data = (await res.json()) as {
        project?: VideoProjectRecord;
        warning?: string;
        error?: string;
      };
      if (!res.ok || !data.project) {
        throw new Error(data.error || "Gagal membuat proyek baru.");
      }

      upsertLocalProject(data.project);
      setSelectedProjectId(data.project.id);
      setMobileTab("reports");
      void fetchSnapshot(false);
      setToast({
        type: data.warning ? "warning" : "success",
        text: data.warning
          ? `Laporan 1 (Pilih Ide) siap di panel Anda (${data.warning}).`
          : "Laporan 1 siap! Silakan pilih 1 ide lolos QC di panel Anda.",
      });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Perintah gagal dijalankan.",
      });
      throw err;
    } finally {
      setBusyStage(null);
    }
  }

  async function handleQuickCommandSubmit(e: React.FormEvent) {
    e.preventDefault();
    const text = quickPrompt.trim();
    if (text.length < 5) {
      setToast({
        type: "warning",
        text: "Tuliskan perintah tugas minimal 5 karakter (contoh: bikinin vidio tiktok soal tools ai, durasi 45 detik).",
      });
      return;
    }
    setSendingQuick(true);
    try {
      await handleCreateAndRunBrief({
        rawVideoUrl: "",
        targetInstruction: text,
      });
      setQuickPrompt("");
    } finally {
      setSendingQuick(false);
    }
  }

  async function handleSelectIdea(projectId: string, ideaId: string) {
    setBusyStage("Tim SEO & Penulis Naskah sedang menyusun naskah lengkap...");
    try {
      const res = await fetch(`/api/projects/${projectId}/select-idea`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
        },
        body: JSON.stringify({
          action: "select",
          ideaId,
          model: geminiModel,
        }),
      });
      const data = (await res.json()) as {
        project?: VideoProjectRecord;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal membuat naskah dari ide terpilih.");
      }
      if (data.project) upsertLocalProject(data.project);
      void fetchSnapshot(false);
      setToast({
        type: "success",
        text: "Laporan 2 siap! Silakan periksa & setujui naskah di panel Anda.",
      });
    } finally {
      setBusyStage(null);
    }
  }

  async function handleRegenerateIdeas(projectId: string) {
    setBusyStage("Tim Riset & QC mencari 3 pilihan ide baru...");
    try {
      const res = await fetch(`/api/projects/${projectId}/select-idea`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
        },
        body: JSON.stringify({
          action: "regenerate",
          model: geminiModel,
        }),
      });
      const data = (await res.json()) as {
        project?: VideoProjectRecord;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mencari ide baru.");
      }
      if (data.project) upsertLocalProject(data.project);
      void fetchSnapshot(false);
    } finally {
      setBusyStage(null);
    }
  }

  async function handleApproveScript(
    projectId: string,
    payload: {
      action: "approve" | "revise";
      hook?: string;
      cta?: string;
      caption?: string;
      hashtags?: string;
      revisionNotes?: string;
    }
  ) {
    setBusyStage(
      payload.action === "revise"
        ? "Penulis Naskah memperbaiki skrip sesuai catatan Anda..."
        : "Studio Suara, Studio Motion & Editing sedang memproduksi video..."
    );
    try {
      const res = await fetch(`/api/projects/${projectId}/approve-script`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
        },
        body: JSON.stringify({
          ...payload,
          model: geminiModel,
        }),
      });
      const data = (await res.json()) as {
        project?: VideoProjectRecord;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal memproses naskah.");
      }
      if (data.project) upsertLocalProject(data.project);
      void fetchSnapshot(false);
      setToast({
        type: "success",
        text:
          payload.action === "revise"
            ? "Naskah diperbarui! Silakan tinjau kembali."
            : "Produksi selesai! Laporan 3 (Pratinjau Siap Upload) menunggu konfirmasi Anda.",
      });
    } finally {
      setBusyStage(null);
    }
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
              label:
                "Tim Suara, Motion & Editing memproses ulang revisi Anda...",
            },
          ]
        : [
            {
              key: "ANALYST",
              label: "Tim Riset menyusun ulang ide...",
            },
          ];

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
          project?: VideoProjectRecord;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || `Gagal pada tahap ${step.key}.`);
        }
        if (data.project) upsertLocalProject(data.project);
        void fetchSnapshot(false);
      }

      setBusyStage(null);
      setToast({
        type: "success",
        text: "Laporan Pratinjau Siap Upload menunggu konfirmasi Anda!",
      });
    },
    [fetchSnapshot, geminiKey, geminiModel, upsertLocalProject]
  );

  async function handleSaveMetadata(
    projectId: string,
    payload: {
      title?: string;
      caption?: string;
      hashtags?: string;
      rawVideoUrls?: string[];
      editedVideoUrl?: string;
    }
  ) {
    const res = await fetch(`/api/projects/${projectId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      project?: VideoProjectRecord;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || "Gagal memperbarui proyek.");
    }
    if (data.project) {
      upsertLocalProject(data.project);
    }
    void fetchSnapshot(false);
  }

  async function handleApproveAndUnlock(
    projectId: string,
    platforms: SocialPlatformId[] = ["manual_pack"]
  ) {
    setBusyStage(
      "Konfirmasi Owner diterima — membuka kunci Publisher & menyiapkan distribusi..."
    );
    try {
      const approveRes = await fetch(`/api/projects/${projectId}/approve`, {
        method: "POST",
      });
      const approveData = (await approveRes.json()) as {
        project?: VideoProjectRecord;
        error?: string;
      };
      if (!approveRes.ok) {
        throw new Error(approveData.error || "Gagal menyetujui proyek.");
      }
      if (approveData.project) upsertLocalProject(approveData.project);

      setBusyStage(
        "Zeta (Publisher Terbuka) menuntaskan rilis ke jalur terpilih..."
      );
      const pubRes = await fetch(`/api/projects/${projectId}/publish`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
        },
        body: JSON.stringify({ platforms }),
      });
      const pubData = (await pubRes.json()) as {
        project?: VideoProjectRecord;
        error?: string;
        dailyReport?: DailyAnalyticsReport;
      };
      if (!pubRes.ok) {
        throw new Error(pubData.error || "Gagal mengeksekusi Publisher.");
      }

      if (pubData.project) upsertLocalProject(pubData.project);
      if (pubData.dailyReport) {
        const fresh = pubData.dailyReport;
        setDailyReports((prev) => [
          fresh,
          ...prev.filter((r) => r.dateKey !== fresh.dateKey),
        ]);
      }

      void fetchSnapshot(false);
      setToast({
        type: "success",
        text: "Disetujui Owner! Publisher selesai & Divisi Analisa telah memperbarui Laporan Harian.",
      });
    } finally {
      setBusyStage(null);
    }
  }

  async function handleRefreshDailyReport() {
    const res = await fetch("/api/analytics/daily", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(geminiKey ? { "x-gemini-api-key": geminiKey } : {}),
      },
      body: JSON.stringify({ model: geminiModel }),
    });
    const data = (await res.json()) as {
      reports?: DailyAnalyticsReport[];
      error?: string;
    };
    if (!res.ok) {
      setToast({
        type: "error",
        text: data.error || "Gagal memperbarui laporan harian Divisi Analisa.",
      });
      return;
    }
    if (Array.isArray(data.reports)) {
      setDailyReports(data.reports);
    }
    await fetchSnapshot(false);
    setToast({
      type: "success",
      text: "Laporan Harian Divisi Analisa berhasil diperbarui!",
    });
  }

  async function handleRequestRevision(projectId: string, notes: string) {
    setBusyStage(
      "Mengembalikan proyek ke Video Editor Lantai 2 dengan catatan revisi..."
    );
    try {
      const res = await fetch(`/api/projects/${projectId}/revision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revisionNotes: notes }),
      });
      const data = (await res.json()) as {
        project?: VideoProjectRecord;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengirim permintaan revisi.");
      }
      if (data.project) upsertLocalProject(data.project);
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

  async function handleSaveCharacter(
    agentId: string,
    payload: {
      name: string;
      gender: AgentGender;
      hairStyle: AgentHairStyle;
      hasGlasses: boolean;
      hasIdCard: boolean;
      accessory: AgentAccessory;
      shirtColor: string;
    }
  ) {
    const res = await fetch("/api/agents", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: agentId, ...payload }),
    });
    const data = (await res.json()) as {
      agent?: AgentRecord;
      error?: string;
    };
    if (!res.ok || !data.agent) {
      throw new Error(data.error || "Gagal menyimpan karakter karyawan.");
    }
    mutationEpochRef.current += 1;
    setSelectedAgent(data.agent);
    setSnapshot((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        agents: prev.agents.map((a) => (a.id === data.agent!.id ? data.agent! : a)),
      };
    });
    void fetchSnapshot(false);
    setToast({
      type: "success",
      text: `Karakter ${data.agent.name} diperbarui dan langsung tersinkron ke database!`,
    });
  }

  const latestMemo: OfficeMemoRecord | null = snapshot?.memos[0] ?? null;
  const isGuest = authState.role === "guest";

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setMobileMenuOpen(false);
    setAuthState({
      loading: false,
      authenticated: false,
      role: null,
      username: null,
    });
  }

  if (authState.loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#070b14] text-slate-300">
        <Loader2 className="h-6 w-6 animate-spin text-sky-400" />
        <p className="text-xs">Memeriksa sesi Agen AI Bg Dyan...</p>
      </div>
    );
  }

  if (!authState.authenticated) {
    return (
      <LoginScreen
        onSuccess={(sess) =>
          setAuthState({
            loading: false,
            authenticated: true,
            role: sess.role,
            username: sess.username,
          })
        }
      />
    );
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#070b14] pb-20 text-slate-100 lg:pb-6">
      {/* Top Navbar (Mobile + Laptop Friendly with Live Device Clock & Auth Controls) */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1480px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-slate-700 bg-slate-200 sm:h-10 sm:w-10">
              <Image
                src="/logo-agen.jpg"
                alt="Logo Agen AI Bg Dyan"
                fill
                sizes="40px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
                  Agen AI Bg Dyan
                </h1>
                {isGuest ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    <Eye className="h-3 w-3" />
                    <span className="hidden xs:inline">Tamu (Hanya Lihat)</span>
                    <span className="xs:hidden">Tamu</span>
                  </span>
                ) : (
                  <span className="hidden shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 sm:inline-flex">
                    <ShieldCheck className="h-3 w-3" />
                    <span>{authState.username ?? "bosdyan"}</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Database className="h-3 w-3 text-emerald-400" />
                  <span className="hidden sm:inline">
                    {snapshot?.storageMode === "neon"
                      ? "Neon PostgreSQL"
                      : "Mode Dev Lokal"}
                  </span>
                </span>
                <span className="hidden sm:inline">&bull;</span>
                <span className="hidden text-slate-300 sm:inline">
                  3 Lantai &bull; {snapshot?.agents.length ?? 35} Karyawan
                </span>
              </div>
            </div>
          </div>

          {/* Live Device Time & Zone Display */}
          {deviceClock && (
            <div
              title={deviceClock.zoneFull}
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900/95 px-2.5 py-1.5 text-[11px] text-slate-200 sm:gap-2 sm:px-3"
            >
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              <div className="flex flex-col leading-tight sm:flex-row sm:items-center sm:gap-2">
                <span className="font-mono font-semibold text-sky-300">
                  {deviceClock.timeText} {deviceClock.zoneCode}
                </span>
                <span className="hidden text-[10px] text-slate-400 md:inline">
                  &bull; {deviceClock.dateText}
                </span>
              </div>
            </div>
          )}

          {/* Desktop Buttons */}
          <div className="hidden items-center gap-2 sm:flex">
            <button
              type="button"
              onClick={() => void handleManualRefresh()}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span className="hidden lg:inline">Sinkron</span>
            </button>

            {!isGuest && (
              <>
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
                  <span className="hidden xl:inline">Pengaturan API</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAccountModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800"
                  title="Edit Username & Password"
                >
                  <UserCog className="h-3.5 w-3.5 text-violet-400" />
                  <span className="hidden lg:inline">Akun</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewProjectModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-sky-500"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Upload / Proyek</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-rose-500/50 hover:text-rose-200"
              title={isGuest ? "Masuk sebagai Owner" : "Keluar dari sesi"}
            >
              <LogOut className="h-3.5 w-3.5 text-rose-400" />
              <span>{isGuest ? "Login Owner" : "Keluar"}</span>
            </button>
          </div>

          {/* Mobile Overflow Menu Button */}
          <div className="relative sm:hidden">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-200"
              aria-label="Menu lainnya"
            >
              <Menu className="h-5 w-5" />
            </button>
            {mobileMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-800 bg-slate-900 p-1.5 shadow-xl">
                {!isGuest && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setNewProjectModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-slate-800"
                    >
                      <Plus className="h-4 w-4 text-sky-400" />
                      <span>Upload / Brief Detail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setApiModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-slate-800"
                    >
                      <KeyRound className="h-4 w-4 text-amber-400" />
                      <span>Pengaturan API</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setAccountModalOpen(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-slate-800"
                    >
                      <UserCog className="h-4 w-4 text-violet-400" />
                      <span>Edit Username / Password</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleManualRefresh();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-100 hover:bg-slate-800"
                >
                  <RefreshCw className="h-4 w-4 text-emerald-400" />
                  <span>Sinkron Data</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs text-rose-200 hover:bg-slate-800"
                >
                  <LogOut className="h-4 w-4 text-rose-400" />
                  <span>{isGuest ? "Login sebagai Owner" : "Keluar"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1480px] space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-5">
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

        {/* Owner Quick Command Bar (Locked in Guest Mode) */}
        <section className="rounded-2xl border border-sky-500/30 bg-slate-900/90 p-3.5 sm:p-4">
          {isGuest ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Mode Tamu (Hanya Lihat):</strong> Anda dapat melihat
                  aktivitas kantor 3D, obrolan tim, dan laporan tanpa dapat
                  mengedit atau memberi perintah.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-900/50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Login Owner</span>
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleQuickCommandSubmit}
              className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
            >
              <div className="flex-1">
                <label
                  htmlFor="quick-owner-command"
                  className="mb-1 block text-[11px] font-medium text-sky-300"
                >
                  Perintahkan Tim AI (langsung dari HP atau Laptop)
                </label>
                <input
                  id="quick-owner-command"
                  name="quickOwnerCommand"
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  disabled={sendingQuick || Boolean(busyStage)}
                  placeholder="Contoh: bikinin vidio tiktok soal tools ai, durasi 45 detik"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 sm:text-sm"
                />
              </div>

              <div className="flex gap-2 sm:self-end">
                <button
                  type="submit"
                  disabled={sendingQuick || Boolean(busyStage)}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-50 sm:flex-none"
                >
                  {sendingQuick ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>Kirim Perintah</span>
                </button>

                <button
                  type="button"
                  onClick={() => setNewProjectModalOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-700"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Upload Video</span>
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Compact 2-4 Column Metric Cards */}
        <section className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Total Proyek</span>
              <FileText className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-1 text-xl font-semibold text-slate-100 sm:text-2xl">
              {snapshot?.totalProjects ?? 0}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Menunggu Keputusan</span>
              <Activity className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-1 text-xl font-semibold text-amber-300 sm:text-2xl">
              {waitingOwnerCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Disetujui / Rilis</span>
              <Layers className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-1 text-xl font-semibold text-emerald-300 sm:text-2xl">
              {publishedOrApprovedCount}
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Terminal Publisher</span>
              {isPublisherLocked ? (
                <Lock className="h-4 w-4 text-rose-400" />
              ) : (
                <Unlock className="h-4 w-4 text-emerald-400" />
              )}
            </div>
            <p
              className={`mt-1 text-xs font-semibold sm:text-sm ${
                isPublisherLocked ? "text-rose-300" : "text-emerald-300"
              }`}
            >
              {isPublisherLocked ? "Terkunci (Menunggu Owner)" : "Terbuka"}
            </p>
          </div>
        </section>

        {/* Main Split Workspace */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Column: 3-Floor Central-Corridor Office + Activity Bar + Progress/Chat/Team */}
          <div
            className={`min-w-0 space-y-4 lg:col-span-7 ${
              mobileTab === "reports" ? "hidden lg:block" : ""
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
                    Kantor 3D Agen AI Bg Dyan (3 Lantai)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Ruang CEO Privasi &bull; Lift otomatis saat ada yang naik/turun
                    &bull; Monitor menyala saat bekerja
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {focusLabel && (
                    <button
                      type="button"
                      onClick={() =>
                        setFocusTarget({ kind: "preset", preset: "overview" })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/25"
                      title="Klik untuk reset kamera ke seluruh gedung"
                    >
                      <span>{focusLabel}</span>
                      <span className="rounded bg-emerald-950/80 px-1 text-[10px] text-emerald-300">
                        Reset
                      </span>
                    </button>
                  )}
                  {(
                    [
                      { id: "overview", label: "Seluruh Kantor" },
                      { id: "floor1", label: "Lantai 1" },
                      { id: "floor2", label: "Lantai 2" },
                      { id: "floor3", label: "Lantai 3" },
                      { id: "qc", label: "Fokus QC" },
                    ] as const
                  ).map((preset: { id: CameraPreset; label: string }) => {
                    const isActivePreset =
                      focusTarget.kind === "preset" &&
                      focusTarget.preset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPresetAndFocus(preset.id)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                          isActivePreset
                            ? "border-sky-500 bg-sky-500/20 text-sky-200"
                            : "border-slate-700 bg-slate-950 text-slate-300 hover:bg-slate-800"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-[360px] w-full sm:h-[490px]">
                <OfficeScene
                  agents={snapshot?.agents ?? []}
                  latestMemo={latestMemo}
                  selectedAgentId={selectedAgent?.id ?? null}
                  highlightedActivity={highlightedActivity}
                  focusTarget={focusTarget}
                  onSelectAgent={handleSelectAgentAndFocus}
                  onSelectRoom={handleSelectRoomAndFocus}
                  onSelectPreset={handleSelectPresetAndFocus}
                />
              </div>

              {/* Bottom Activity Status Bar */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/95 px-2.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5">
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
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors sm:text-xs ${
                        active
                          ? "border-sky-400 bg-sky-500/20 text-sky-100"
                          : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:bg-slate-800"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 rounded-full sm:h-2.5 sm:w-2.5 ${pill.dotColor}`}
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
                    <div className="flex flex-wrap items-center gap-2">
                      <Bot className="h-4 w-4 text-sky-400" />
                      <span className="text-xs font-semibold text-slate-100">
                        {selectedAgent.name} &mdash; {selectedAgent.role}
                      </span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        L{selectedAgent.floor} &bull; {selectedAgent.division}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                        {selectedAgent.activity} &bull; {selectedAgent.status}
                      </span>
                      {!isGuest && (
                        <button
                          type="button"
                          onClick={() => setEditingAgent(selectedAgent)}
                          className="inline-flex items-center gap-1 rounded-lg border border-violet-500/50 bg-violet-950/50 px-2.5 py-1 text-[11px] font-semibold text-violet-200 transition-colors hover:bg-violet-900/60"
                        >
                          <UserCog className="h-3.5 w-3.5" />
                          <span>Edit Karakter</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-emerald-300">
                    Sedang sibuk: {selectedAgent.currentTask}
                  </p>
                </div>
              )}
            </div>

            {/* Progres, Obrolan Tim & Aktivitas 31 Karyawan */}
            <div className={mobileTab === "3d" ? "hidden lg:block" : ""}>
              <TeamMonitorPanel
                agents={snapshot?.agents ?? []}
                memos={snapshot?.memos ?? []}
                activeProject={activeProject}
                busyStage={busyStage}
                selectedAgentId={selectedAgent?.id ?? null}
                highlightedActivity={highlightedActivity}
                readOnly={isGuest}
                onSelectActivity={setHighlightedActivity}
                onSelectAgent={handleSelectAgentAndFocus}
                onEditCharacter={(agent) => {
                  if (!isGuest) setEditingAgent(agent);
                }}
                onSendOwnerChat={handleSendOwnerChat}
              />
            </div>
          </div>

          {/* Right Column: Project Queue + 3-Gate Owner Report Panel */}
          <div
            className={`min-w-0 space-y-4 lg:col-span-5 ${
              mobileTab !== "reports" ? "hidden lg:block" : ""
            }`}
          >
            {/* Project Filter & Selector */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  Laporan &amp; Antrean Proyek
                </h2>
                {!isGuest && (
                  <button
                    type="button"
                    onClick={() => setNewProjectModalOpen(true)}
                    className="text-xs font-medium text-sky-400 hover:text-sky-300"
                  >
                    + Upload / Brief
                  </button>
                )}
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
                  <option value="IDEA_REVIEW">IDEA_REVIEW (Pilih Ide)</option>
                  <option value="SCRIPT_REVIEW">SCRIPT_REVIEW (Setujui Naskah)</option>
                  <option value="PENDING_APPROVAL">PENDING_APPROVAL (Upload)</option>
                  <option value="REVISION">REVISION</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                </select>
              </div>

              <div className="mt-3 max-h-44 space-y-2 overflow-y-auto pr-1">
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

                        {!isGuest && (
                          <button
                            type="button"
                            onClick={() => void handleDeleteProject(proj.id)}
                            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-900 hover:text-rose-400"
                            aria-label={`Hapus proyek ${proj.id}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/50 p-5 text-center">
                    <p className="text-xs font-medium text-slate-300">
                      Belum ada laporan masuk
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Ketik perintah di kotak atas (mis. &ldquo;bikinin vidio tiktok
                      soal tools ai, durasi 45 detik&rdquo;) untuk memulai.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Active Project 3-Gate Owner Report Panel */}
            {activeProject && (
              <ApprovalReportPanel
                key={`${activeProject.id}:${activeProject.title}:${activeProject.status}:${activeProject.caption}:${activeProject.hashtags}`}
                project={activeProject}
                busyStage={busyStage}
                readOnly={isGuest}
                pexelsKey={pexelsKey}
                socialSummary={socialSummary}
                onSelectIdea={handleSelectIdea}
                onRegenerateIdeas={handleRegenerateIdeas}
                onApproveScript={handleApproveScript}
                onSaveMetadata={handleSaveMetadata}
                onApproveAndUnlock={handleApproveAndUnlock}
                onRequestRevision={handleRequestRevision}
                onRunPipeline={runPipelineForProject}
              />
            )}

            {/* Divisi Analisa — Laporan Analisa Harian Video Medsos */}
            <AnalyticsReportPanel
              reports={dailyReports}
              readOnly={isGuest}
              onRefreshReport={handleRefreshDailyReport}
            />
          </div>
        </div>
      </main>

      {/* Mobile Sticky Bottom Navigation (HP Thumb-Friendly) */}
      <nav
        aria-label="Navigasi Mobile"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-slate-800 bg-slate-950/95 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => setMobileTab("3d")}
          className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
            mobileTab === "3d" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <Box className="h-4 w-4" />
          <span>Kantor 3D</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab("reports")}
          className={`relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
            mobileTab === "reports" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <ClipboardCheck className="h-4 w-4" />
          <span>Laporan &amp; QC</span>
          {waitingOwnerCount > 0 && (
            <span className="absolute right-6 top-1.5 rounded-full bg-amber-500 px-1.5 text-[9px] font-bold text-slate-950">
              {waitingOwnerCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setMobileTab("team")}
          className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${
            mobileTab === "team" ? "text-sky-400" : "text-slate-400"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>Progres &amp; Tim</span>
        </button>
      </nav>

      {!isGuest && apiModalOpen && (
        <ApiSettingsModal
          open={apiModalOpen}
          apiKey={geminiKey}
          model={geminiModel}
          pexelsKey={pexelsKey}
          socialSummary={socialSummary}
          onClose={() => setApiModalOpen(false)}
          onSave={handleSaveApiSettings}
          onSocialUpdated={(nextSummary) => {
            setSocialSummary(nextSummary);
            setToast({
              type: "success",
              text: "Pengaturan koneksi TikTok, IG, Facebook & Webhook diperbarui.",
            });
          }}
        />
      )}

      {!isGuest && newProjectModalOpen && (
        <NewProjectModal
          open={newProjectModalOpen}
          onClose={() => setNewProjectModalOpen(false)}
          onSubmitBrief={handleCreateAndRunBrief}
        />
      )}

      {!isGuest && editingAgent && (
        <CharacterEditorModal
          key={editingAgent.id}
          agent={editingAgent}
          onClose={() => setEditingAgent(null)}
          onSave={handleSaveCharacter}
        />
      )}

      {!isGuest && accountModalOpen && (
        <AccountSettingsModal
          key={authState.username ?? "bosdyan"}
          open={accountModalOpen}
          currentUsername={authState.username ?? "bosdyan"}
          onClose={() => setAccountModalOpen(false)}
          onUpdated={(nextUsername) => {
            setAuthState((prev) => ({
              ...prev,
              username: nextUsername,
            }));
            setToast({
              type: "success",
              text: `Username & password Owner diperbarui (${nextUsername}).`,
            });
          }}
        />
      )}
    </div>
  );
}
