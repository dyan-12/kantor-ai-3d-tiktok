import { NextRequest, NextResponse } from "next/server";
import { createMemo, listProjects, updateManyAgentsState } from "@/db/repository";
import {
  generateAndSaveDailyAnalyticsReport,
  listDailyAnalyticsReports,
} from "@/lib/analytics-engine";
import { requireOwnerSession } from "@/lib/auth";
import { resolveGeminiApiKey } from "@/lib/gemini-service";

export async function GET() {
  try {
    let reports = await listDailyAnalyticsReports(14);
    if (reports.length === 0) {
      const initial = await generateAndSaveDailyAnalyticsReport();
      reports = [initial];
    }
    return NextResponse.json({
      latestReport: reports[0] ?? null,
      reports,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal memuat laporan analisa harian.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      model?: string;
    };
    const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));

    await updateManyAgentsState([
      {
        id: "social-analyst-1",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Menyusun Laporan Analisa Harian video medsos terpublish",
      },
      {
        id: "social-analyst-2",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Mengevaluasi retensi, hook & SEO rilisan hari ini",
      },
      {
        id: "social-analyst-3",
        status: "WORKING",
        activity: "Kerja",
        currentTask: "Merangkum rekomendasi strategi konten besok untuk Bos Dyan",
      },
    ]);

    const report = await generateAndSaveDailyAnalyticsReport({
      apiKey,
      model: body.model,
    });
    const reports = await listDailyAnalyticsReports(14);

    await updateManyAgentsState([
      {
        id: "social-analyst-1",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Laporan Harian (${report.dateKey}) siap di panel Owner`,
      },
      {
        id: "social-analyst-2",
        status: "DONE",
        activity: "Istirahat",
        currentTask: `Selesai analisa ${report.videoAnalyses.length} video terpublish`,
      },
      {
        id: "social-analyst-3",
        status: "DONE",
        activity: "Ngopi",
        currentTask: "Menunggu rilis video berikutnya di Lantai 1",
      },
    ]);

    const { items } = await listProjects({ limit: 1, offset: 0 });
    if (items[0]) {
      await createMemo({
        projectId: items[0].id,
        fromAgent: "Nando (Divisi Analisa)",
        toAgent: "Pak Arya (CEO) & Owner",
        message: `LAPORAN HARIAN (${report.dateLabel}): ${report.totalPublishedToday} video rilis hari ini • Rata Hook ${report.avgHookScore}/100, SEO ${report.avgSeoScore}/100.`,
      });
    }

    return NextResponse.json({ latestReport: report, reports });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menyusun laporan analisa harian.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
