"use client";

import { useState } from "react";
import {
  BarChart3,
  CalendarDays,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import type { DailyAnalyticsReport } from "@/types/agency";

interface AnalyticsReportPanelProps {
  reports: DailyAnalyticsReport[];
  readOnly?: boolean;
  onRefreshReport: () => Promise<void>;
}

export function AnalyticsReportPanel({
  reports,
  readOnly = false,
  onRefreshReport,
}: AnalyticsReportPanelProps) {
  const [selectedDateKey, setSelectedDateKey] = useState<string>(
    reports[0]?.dateKey ?? ""
  );
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeReport =
    reports.find((r) => r.dateKey === selectedDateKey) ?? reports[0] ?? null;

  async function handleGenerateClick() {
    setGenerating(true);
    try {
      await onRefreshReport();
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyReport() {
    if (!activeReport) return;
    const lines = [
      `LAPORAN HARIAN DIVISI ANALISA — ${activeReport.dateLabel}`,
      `Terpublish Hari Ini: ${activeReport.totalPublishedToday} | Total Kumulatif: ${activeReport.totalPublishedAllTime}`,
      `Rata-rata Hook: ${activeReport.avgHookScore}/100 | SEO: ${activeReport.avgSeoScore}/100`,
      `Platform -> TikTok: ${activeReport.platformBreakdown.tiktok}, Facebook: ${activeReport.platformBreakdown.facebook}, Instagram: ${activeReport.platformBreakdown.instagram}, Download HD: ${activeReport.platformBreakdown.downloadHd}`,
      "",
      `Ringkasan: ${activeReport.executiveSummary}`,
      "",
      "Rekomendasi:",
      ...activeReport.recommendations.map((rec, i) => `${i + 1}. ${rec}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  }

  return (
    <section className="rounded-2xl border border-cyan-500/35 bg-slate-900/90 p-4 shadow-lg shadow-cyan-950/10">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
            <BarChart3 className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Divisi Analisa &amp; Laporan Harian Medsos
            </h2>
            <p className="text-[11px] text-slate-400">
              Analisa pasca-publish (TikTok, FB, IG) oleh Nando, Caca &amp; Fikri
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reports.length > 1 && (
            <select
              value={activeReport?.dateKey ?? ""}
              onChange={(e) => setSelectedDateKey(e.target.value)}
              aria-label="Pilih tanggal laporan analisa harian"
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] text-slate-200 focus:border-cyan-500 focus:outline-none"
            >
              {reports.map((rep) => (
                <option key={rep.dateKey} value={rep.dateKey}>
                  {rep.dateKey} ({rep.totalPublishedToday} rilis)
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => void handleCopyReport()}
            disabled={!activeReport}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-cyan-400" />
            )}
            <span>{copied ? "Tersalin!" : "Salin Laporan"}</span>
          </button>

          {!readOnly && (
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateClick()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-cyan-500 disabled:opacity-50"
            >
              {generating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Update Laporan Hari Ini</span>
            </button>
          )}
        </div>
      </div>

      {activeReport ? (
        <div className="mt-3.5 space-y-3.5">
          {/* Date & Analyzer Pill */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5 text-cyan-300">
              <CalendarDays className="h-3.5 w-3.5" />
              <span>{activeReport.dateLabel}</span>
            </span>
            <span>
              Disusun oleh <strong className="text-slate-200">{activeReport.analyzedBy}</strong>
            </span>
          </div>

          {/* 4 Metric Cards */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <span className="text-[10px] text-slate-400">Rilis Hari Ini</span>
              <p className="mt-0.5 text-lg font-bold text-cyan-300">
                {activeReport.totalPublishedToday}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <span className="text-[10px] text-slate-400">Total Rilis</span>
              <p className="mt-0.5 text-lg font-bold text-slate-100">
                {activeReport.totalPublishedAllTime}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <span className="text-[10px] text-slate-400">Rata Skor Hook</span>
              <p className="mt-0.5 text-lg font-bold text-emerald-300">
                {activeReport.avgHookScore}/100
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5">
              <span className="text-[10px] text-slate-400">Rata Skor SEO</span>
              <p className="mt-0.5 text-lg font-bold text-amber-300">
                {activeReport.avgSeoScore}/100
              </p>
            </div>
          </div>

          {/* Platform Breakdown */}
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <span className="rounded-full border border-pink-500/30 bg-pink-950/30 px-2.5 py-1 text-pink-200">
              TikTok: <strong>{activeReport.platformBreakdown.tiktok}</strong>
            </span>
            <span className="rounded-full border border-blue-500/30 bg-blue-950/30 px-2.5 py-1 text-blue-200">
              Facebook: <strong>{activeReport.platformBreakdown.facebook}</strong>
            </span>
            <span className="rounded-full border border-purple-500/30 bg-purple-950/30 px-2.5 py-1 text-purple-200">
              Instagram: <strong>{activeReport.platformBreakdown.instagram}</strong>
            </span>
            <span className="rounded-full border border-sky-500/30 bg-sky-950/30 px-2.5 py-1 text-sky-200">
              Download HD: <strong>{activeReport.platformBreakdown.downloadHd}</strong>
            </span>
          </div>

          {/* Executive Summary & Recommendations */}
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/90 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>Ringkasan Analisa Harian</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-200">
              {activeReport.executiveSummary}
            </p>
            <div className="border-t border-slate-800 pt-2">
              <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                <TrendingUp className="h-3.5 w-3.5" />
                <span>Rekomendasi Divisi Analisa untuk Video Berikutnya:</span>
              </p>
              <ul className="space-y-1 text-[11px] text-slate-300">
                {activeReport.recommendations.map((rec, idx) => (
                  <li key={idx}>&bull; {rec}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Per-Video Post-Publish Analysis */}
          {activeReport.videoAnalyses.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-200">
                Hasil Evaluasi Video yang Sudah Di-Publish ({activeReport.videoAnalyses.length})
              </p>
              <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                {activeReport.videoAnalyses.map((va) => (
                  <div
                    key={va.projectId}
                    className="rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">
                        <span className="mr-1.5 font-mono text-[11px] text-cyan-400">
                          {va.projectId}
                        </span>
                        {va.title}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          va.engagementPotential === "Tinggi"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        }`}
                      >
                        {va.windowLabel || "24 Jam"} &bull; {va.engagementPotential}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10px] sm:grid-cols-4">
                      <div className="rounded bg-slate-900 px-2 py-1 text-slate-300">
                        Views:{" "}
                        <strong className="text-sky-300">
                          {(va.views ?? 0).toLocaleString("id-ID")}
                        </strong>
                      </div>
                      <div className="rounded bg-slate-900 px-2 py-1 text-slate-300">
                        Watch:{" "}
                        <strong className="text-slate-100">
                          {va.avgWatchTimeSec ?? 0}s
                        </strong>
                      </div>
                      <div className="rounded bg-slate-900 px-2 py-1 text-slate-300">
                        Completion:{" "}
                        <strong className="text-emerald-300">
                          {va.completionRatePct ?? 0}%
                        </strong>
                      </div>
                      <div className="rounded bg-slate-900 px-2 py-1 text-slate-300">
                        Engagement:{" "}
                        <strong className="text-amber-300">
                          {(va.engagementCount ?? 0).toLocaleString("id-ID")}
                        </strong>
                      </div>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-200">
                      <strong className="text-cyan-300">Diagnosa:</strong>{" "}
                      {va.diagnosis || va.summary}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-200">
                      <strong>Rekomendasi Berikutnya:</strong>{" "}
                      {va.nextContentRecommendation || va.improvements[0]}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p className="py-6 text-center text-xs text-slate-400">
          Memuat laporan analisa harian...
        </p>
      )}
    </section>
  );
}
