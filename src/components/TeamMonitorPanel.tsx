"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquare,
  Send,
  UserCog,
  Users,
} from "lucide-react";
import type {
  AgentActivity,
  AgentRecord,
  OfficeMemoRecord,
  VideoProjectRecord,
} from "@/types/agency";

interface TeamMonitorPanelProps {
  agents: AgentRecord[];
  memos: OfficeMemoRecord[];
  activeProject: VideoProjectRecord | null;
  busyStage: string | null;
  selectedAgentId: string | null;
  highlightedActivity: AgentActivity | "ALL";
  readOnly?: boolean;
  onSelectActivity: (act: AgentActivity | "ALL") => void;
  onSelectAgent: (agent: AgentRecord) => void;
  onEditCharacter: (agent: AgentRecord) => void;
  onSendOwnerChat: (payload: {
    projectId: string;
    toAgent: string;
    message: string;
  }) => Promise<void>;
}

const PROGRESS_STEPS = [
  { key: "CEO", label: "1. AI CEO" },
  { key: "NASKAH", label: "2. Pembuat Naskah" },
  { key: "PROD", label: "3. Suara/Motion/Edit" },
  { key: "QC", label: "4. QC" },
  { key: "KONFIRMASI", label: "5. Konfirmasi Upload" },
  { key: "PUBLISHER", label: "6. Publisher" },
  { key: "ANALISA", label: "7. Analisa" },
] as const;

function computeProgress(
  project: VideoProjectRecord | null,
  busyStage: string | null
): { percent: number; currentIndex: number; summary: string } {
  if (!project) {
    return {
      percent: 0,
      currentIndex: -1,
      summary: "Belum ada proyek aktif — kirim perintah baru ke 1. AI CEO dari HP atau laptop.",
    };
  }
  if (busyStage) {
    const lower = busyStage.toLowerCase();
    if (lower.includes("riset") || lower.includes("ide") || lower.includes("naskah") || lower.includes("seo")) {
      return { percent: 28, currentIndex: 1, summary: busyStage };
    }
    if (lower.includes("produksi") || lower.includes("editor") || lower.includes("revisi")) {
      return { percent: 52, currentIndex: 2, summary: busyStage };
    }
    if (lower.includes("qc")) {
      return { percent: 68, currentIndex: 3, summary: busyStage };
    }
    if (lower.includes("publisher")) {
      return { percent: 90, currentIndex: 5, summary: busyStage };
    }
    if (lower.includes("analisa")) {
      return { percent: 96, currentIndex: 6, summary: busyStage };
    }
  }

  switch (project.status) {
    case "ANALYZING":
      return {
        percent: 16,
        currentIndex: 0,
        summary: "1. AI CEO menerima perintah & mendelegasikan ke 2. Pembuat Naskah.",
      };
    case "IDEA_REVIEW":
      return {
        percent: 28,
        currentIndex: 1,
        summary: "2. Pembuat Naskah & Riset menyusun 3 ide — menunggu pilihan Anda.",
      };
    case "SCRIPTING":
      return {
        percent: 38,
        currentIndex: 1,
        summary: "2. Pembuat Naskah menulis Hook (0-3s), Body natural, CTA & SEO.",
      };
    case "SCRIPT_REVIEW":
      return {
        percent: 45,
        currentIndex: 1,
        summary: "Menunggu Anda menyetujui naskah di panel laporan.",
      };
    case "EDITING":
      return {
        percent: 58,
        currentIndex: 2,
        summary: "3. Suara/Motion/Edit menggabungkan klip 9:16, VO, BGM & Safe Zone.",
      };
    case "REVISION":
      return {
        percent: 52,
        currentIndex: 2,
        summary: `Revisi aktif via 1. AI CEO -> 3. Suara/Motion/Edit: "${project.revisionNotes ?? "Menyesuaikan edit"}"`,
      };
    case "PENDING_APPROVAL":
      return {
        percent: 76,
        currentIndex: 4,
        summary: "4. QC LOLOS — 5. Konfirmasi Upload menunggu ACC eksplisit Owner.",
      };
    case "APPROVED":
      return {
        percent: 88,
        currentIndex: 5,
        summary: "ACC Owner valid — 6. Publisher membuka kunci & mengeksekusi upload.",
      };
    case "PUBLISHED":
      return {
        percent: 100,
        currentIndex: 6,
        summary: "Selesai! 6. Publisher terbit & 7. Analisa menyusun laporan harian.",
      };
  }
}

function getActivityBadgeStyle(activity: AgentActivity): string {
  switch (activity) {
    case "Kerja":
      return "bg-indigo-500/20 text-indigo-200 border-indigo-500/40";
    case "Ngobrol":
      return "bg-cyan-500/20 text-cyan-200 border-cyan-500/40";
    case "Makan":
      return "bg-amber-500/20 text-amber-200 border-amber-500/40";
    case "Ngopi":
      return "bg-orange-500/20 text-orange-200 border-orange-500/40";
    case "Istirahat":
      return "bg-emerald-500/20 text-emerald-200 border-emerald-500/40";
    case "Main Game":
      return "bg-pink-500/20 text-pink-200 border-pink-500/40";
    case "Karaoke":
      return "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/40";
    case "Jalan":
      return "bg-slate-700/60 text-slate-200 border-slate-600";
  }
}

export function TeamMonitorPanel({
  agents,
  memos,
  activeProject,
  busyStage,
  selectedAgentId,
  highlightedActivity,
  readOnly = false,
  onSelectActivity,
  onSelectAgent,
  onEditCharacter,
  onSendOwnerChat,
}: TeamMonitorPanelProps) {
  const [floorFilter, setFloorFilter] = useState<"ALL" | 1 | 2 | 3>("ALL");
  const [chatTarget, setChatTarget] = useState("Semua Tim");
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const progress = useMemo(
    () => computeProgress(activeProject, busyStage),
    [activeProject, busyStage]
  );

  const filteredAgents = useMemo(() => {
    return agents.filter((a) => {
      if (floorFilter !== "ALL" && a.floor !== floorFilter) return false;
      if (highlightedActivity !== "ALL" && a.activity !== highlightedActivity) {
        return false;
      }
      return true;
    });
  }, [agents, floorFilter, highlightedActivity]);

  async function handleChatSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject || !chatText.trim()) return;
    setSendingChat(true);
    try {
      await onSendOwnerChat({
        projectId: activeProject.id,
        toAgent: chatTarget,
        message: chatText.trim(),
      });
      setChatText("");
    } finally {
      setSendingChat(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Live Pipeline Progress Tracker */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sky-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Progres Produksi Real-Time
            </h3>
          </div>
          <span className="font-mono text-xs font-semibold text-sky-300">
            {progress.percent}%
          </span>
        </div>

        <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-950">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-emerald-500 transition-all duration-500"
            style={{ width: `${progress.percent}%` }}
          />
        </div>

        <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-300">
          {busyStage ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-400" />
          ) : progress.percent === 100 ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          ) : (
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          )}
          <span>{progress.summary}</span>
        </p>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
          {PROGRESS_STEPS.map((st, idx) => {
            const done = progress.currentIndex > idx || progress.percent === 100;
            const current = progress.currentIndex === idx && progress.percent < 100;
            return (
              <div
                key={st.key}
                className={`rounded-lg border px-2 py-1.5 text-[10px] font-medium ${
                  done
                    ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                    : current
                      ? "border-sky-500/60 bg-sky-950/50 text-sky-200"
                      : "border-slate-800 bg-slate-950/60 text-slate-500"
                }`}
              >
                {idx + 1}. {st.label}
              </div>
            );
          })}
        </div>
      </div>

      {/* Split: Obrolan Tim + Aktivitas 31 Karyawan */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Obrolan Tim Kantor */}
        <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-cyan-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Obrolan Tim Kantor
              </h3>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              {memos.length} pesan
            </span>
          </div>

          <div className="mt-3 max-h-64 flex-1 space-y-2 overflow-y-auto pr-1">
            {memos.length > 0 ? (
              memos.map((memo) => {
                const isOwner = memo.fromAgent.toLowerCase().includes("owner");
                return (
                  <div
                    key={memo.id}
                    className={`rounded-xl border p-2.5 text-xs ${
                      isOwner
                        ? "border-sky-500/40 bg-sky-950/35"
                        : "border-slate-800 bg-slate-950/80"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                      <span className="font-semibold text-cyan-300">
                        {memo.fromAgent} &rarr; {memo.toAgent}
                      </span>
                      <span className="font-mono text-slate-500">
                        {memo.projectId}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-200">
                      {memo.message}
                    </p>
                  </div>
                );
              })
            ) : (
              <p className="py-8 text-center text-xs text-slate-500">
                Belum ada obrolan tim. Kirim perintah tugas untuk memantau diskusi
                antar divisi.
              </p>
            )}
          </div>

          {readOnly ? (
            <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-950/25 px-3 py-2 text-[11px] text-amber-200">
              Mode Tamu aktif: Anda hanya dapat membaca obrolan tim.
            </div>
          ) : (
            <form
              onSubmit={handleChatSubmit}
              className="mt-3 space-y-2 border-t border-slate-800 pt-3"
            >
              <div className="flex items-center gap-2">
                <select
                  id="owner-chat-target"
                  name="ownerChatTarget"
                  value={chatTarget}
                  onChange={(e) => setChatTarget(e.target.value)}
                  aria-label="Tujuan pesan tim"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-sky-500 focus:outline-none"
                >
                  <option value="Semua Tim">Ke: Semua Tim (1-7)</option>
                  <option value="1. Pak Arya (AI CEO)">Ke: 1. AI CEO</option>
                  <option value="2. Pembuat Naskah">Ke: 2. Pembuat Naskah</option>
                  <option value="3. Suara/Motion/Edit">Ke: 3. Suara/Motion/Edit</option>
                  <option value="4. AI QC">Ke: 4. AI QC</option>
                  <option value="5. Konfirmasi Upload">Ke: 5. Konfirmasi Upload</option>
                  <option value="6. AI Publisher">Ke: 6. AI Publisher</option>
                  <option value="7. AI Analisa">Ke: 7. AI Analisa</option>
                </select>
                <span className="text-[10px] text-slate-500">
                  {activeProject ? `Proyek: ${activeProject.id}` : "Kirim perintah dulu"}
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  id="owner-chat-input"
                  name="ownerChatInput"
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  disabled={!activeProject || sendingChat}
                  placeholder={
                    activeProject
                      ? "Kirim arahan/pesan ke obrolan tim..."
                      : "Buat perintah tugas dulu untuk chat tim"
                  }
                  className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!activeProject || !chatText.trim() || sendingChat}
                  className="inline-flex items-center gap-1 rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
                  aria-label="Kirim pesan tim"
                >
                  {sendingChat ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Pantauan Aktivitas 31 Karyawan */}
        <div className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                Aktivitas Karyawan ({filteredAgents.length}/{agents.length})
              </h3>
            </div>

            <div className="flex flex-wrap gap-1">
              {(["ALL", 3, 2, 1] as const).map((fl) => (
                <button
                  key={String(fl)}
                  type="button"
                  onClick={() => setFloorFilter(fl)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    floorFilter === fl
                      ? "bg-sky-600 text-white"
                      : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                  }`}
                >
                  {fl === "ALL" ? "Semua" : `L${fl}`}
                </button>
              ))}
              {highlightedActivity !== "ALL" && (
                <button
                  type="button"
                  onClick={() => onSelectActivity("ALL")}
                  className="rounded-md bg-rose-950/70 px-2 py-0.5 text-[10px] text-rose-200 hover:bg-rose-900/70"
                >
                  Reset ({highlightedActivity})
                </button>
              )}
            </div>
          </div>

          <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
            {filteredAgents.map((agent) => {
              const isSelected = selectedAgentId === agent.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => onSelectAgent(agent)}
                  className={`flex w-full flex-col items-start rounded-xl border p-2.5 text-left transition-colors ${
                    isSelected
                      ? "border-sky-500/70 bg-slate-800/90"
                      : "border-slate-800 bg-slate-950/75 hover:bg-slate-800/60"
                  }`}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                        L{agent.floor}
                      </span>
                      <span className="text-xs font-semibold text-slate-100">
                        {agent.name}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        &mdash; {agent.role}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${getActivityBadgeStyle(
                          agent.activity
                        )}`}
                      >
                        {agent.activity}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                          agent.status === "WORKING"
                            ? "bg-sky-500/20 text-sky-300"
                            : agent.status === "WAITING_APPROVAL"
                              ? "bg-amber-500/20 text-amber-300"
                              : agent.status === "DONE"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {agent.status}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1 flex w-full items-start justify-between gap-2">
                    <p className="text-[11px] leading-snug text-slate-300">
                      <span className="text-slate-500">
                        {agent.division} ({agent.room}):
                      </span>{" "}
                      {agent.currentTask}
                    </p>
                    {!readOnly && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditCharacter(agent);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            e.stopPropagation();
                            onEditCharacter(agent);
                          }
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-violet-300 hover:border-violet-500 hover:bg-violet-950/50"
                      >
                        <UserCog className="h-3 w-3" />
                        <span>Edit</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
