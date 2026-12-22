import { NextRequest, NextResponse } from "next/server";
import { analyzePublishedProjectAndFeedbackCeo } from "@/lib/agents/orchestrator";
import {
  isAuthorizedWorkflowCaller,
  listPublishedProjectsForAnalysis,
} from "@/lib/agents/store";
import { generateAndSaveDailyAnalyticsReport } from "@/lib/analytics-engine";
import { resolveGeminiApiKey } from "@/lib/gemini-service";

/**
 * GET /api/cron/analyze
 *
 * Endpoint Cron-Job (Vercel Cron / external scheduler / Dashboard Owner trigger):
 * - Memeriksa proyek berstatus `PUBLISHED` yang sudah melewati 24 jam pasca-tayang
 *   (atau gunakan `?force=1` untuk menganalisis proyek terbit terbaru saat testing).
 * - Memanggil agen `ANALYST` untuk mengevaluasi Views, Watch Time, Completion Rate & Drop-off,
 *   lalu mengirim rekomendasi strategi kembali ke `CEO` dan memperbarui laporan harian Divisi Analisa.
 */
export async function GET(request: NextRequest) {
  const auth = isAuthorizedWorkflowCaller(request, "CRON_SECRET");
  if (!auth.ok) return auth.response;

  try {
    const forceRecent = request.nextUrl.searchParams.get("force") === "1";
    const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));
    const model = "gemini-3.1-flash-lite-preview";

    const dueProjects = await listPublishedProjectsForAnalysis(forceRecent);
    const analyzed: Array<{
      project_id: string;
      title: string;
      analytics_summary?: string;
      ceo_feedback?: string;
    }> = [];

    for (const project of dueProjects.slice(0, 5)) {
      const outcome = await analyzePublishedProjectAndFeedbackCeo(project.id, {
        apiKey,
        model,
      });
      if (outcome) {
        analyzed.push({
          project_id: project.id,
          title: project.title,
          analytics_summary: outcome.analystState.payload.analytics_summary,
          ceo_feedback: outcome.ceoFeedbackState.payload.creative_brief,
        });
      }
    }

    const dailyReport = await generateAndSaveDailyAnalyticsReport({
      apiKey,
      model,
    });

    return NextResponse.json({
      ok: true,
      checked_count: dueProjects.length,
      analyzed_count: analyzed.length,
      analyzed,
      daily_report_date: dailyReport.dateKey,
      daily_report_label: dailyReport.dateLabel,
      daily_generated_at: dailyReport.generatedAt,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menjalankan cron analisa konten.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
