import { NextRequest, NextResponse } from "next/server";
import { requireOwnerSession } from "@/lib/auth";
import {
  createMemo,
  getProjectById,
  updateManyAgentsState,
  updateProject,
} from "@/db/repository";
import { formatAgentHandoffJson } from "@/lib/agent-sop";
import { generateAndSaveDailyAnalyticsReport } from "@/lib/analytics-engine";
import { resolveGeminiApiKey } from "@/lib/gemini-service";
import { publishToSelectedPlatforms } from "@/lib/social-publisher";
import type { SocialPlatformId } from "@/types/agency";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireOwnerSession(request);
  if (!auth.ok) return auth.response;
  try {
    const { id } = await context.params;
    const project = await getProjectById(id);
    if (!project) {
      return NextResponse.json({ error: "Proyek tidak ditemukan." }, { status: 404 });
    }

    // ATURAN MUTLAK (HUMAN-IN-THE-LOOP)
    if (project.status !== "APPROVED") {
      return NextResponse.json(
        {
          error:
            "DILARANG KERAS: TikTok Publisher terkunci! Proyek wajib disetujui manual oleh Owner terlebih dahulu (status APPROVED).",
        },
        { status: 403 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      platforms?: SocialPlatformId[];
    };

    const rawOrEdited = (project.editedVideoUrl || project.rawVideoUrl || "").trim();
    const resolvedVideoUrl =
      rawOrEdited && !rawOrEdited.startsWith("http")
        ? `${request.nextUrl.origin}${rawOrEdited.startsWith("/") ? "" : "/"}${rawOrEdited}`
        : rawOrEdited;

    const publishResults = await publishToSelectedPlatforms({
      project,
      resolvedVideoUrl,
      platforms: body.platforms,
    });

    const nowIso = new Date().toISOString();
    const errorItems = publishResults.filter((r) => r.status === "error");
    const sentCount = publishResults.filter((r) => r.status === "sent").length;
    const prevHandoffs = project.geminiAnalysis?.agentHandoffs ?? [];

    const updated = await updateProject(id, {
      status: "PUBLISHED",
      geminiAnalysis: project.geminiAnalysis
        ? {
            ...project.geminiAnalysis,
            publishResults,
            agentHandoffs: [
              ...prevHandoffs,
              {
                agent_step: 6,
                agent_key: "publisher",
                status: errorItems.length > 0 && sentCount === 0 ? "FAILED" : "PUBLISHED",
                next_agent: errorItems.length > 0 && sentCount === 0 ? "ceo" : "analisa",
                summary:
                  errorItems.length > 0
                    ? `Sebagian/seluruh unggahan API gagal setelah 3x retry (${errorItems.map((e) => e.label).join(", ")}).`
                    : `Publikasi ${id} selesai (${sentCount} API terkirim).`,
                createdAt: nowIso,
              },
              {
                agent_step: 7,
                agent_key: "analisa",
                status: "DAILY_REPORT_READY",
                next_agent: "ceo",
                summary: `Analisa pasca-publish & laporan harian diperbarui untuk ${id}.`,
                createdAt: nowIso,
              },
            ],
          }
        : undefined,
    });

    const summaryText = publishResults
      .map((r) => `${r.label}: ${r.status === "sent" ? "BERHASIL TERBIT" : r.status === "manual_ready" ? "SIAP UPLOAD HD" : `GAGAL (${r.message})`}`)
      .join(" | ");

    await updateManyAgentsState([
      {
        id: "tiktok-publisher",
        status: "DONE",
        activity: "Kerja",
        currentTask: `Selesai proses rilis ${id} (${sentCount > 0 ? `${sentCount} API terkirim` : "Paket Siap Upload"})`,
        role: "6. AI Publisher [Terbuka]",
      },
      {
        id: "ceo-orchestrator",
        status: "DONE",
        activity: "Ngopi",
        currentTask: `Menerima laporan rilis ${id} & evaluasi 7. AI Analisa`,
      },
    ]);

    if (errorItems.length > 0) {
      await createMemo({
        projectId: id,
        fromAgent: "6. Zeta (AI Publisher)",
        toAgent: "1. Pak Arya (AI CEO)",
        message: `LAPORAN ERROR API (3x Retry Gagal) pada ${id}: ${errorItems.map((e) => `${e.label}: ${e.message}`).join(" | ")}. ${formatAgentHandoffJson({
          agent_step: 6,
          agent_key: "publisher",
          status: "FAILED",
          next_agent: "ceo",
          summary: `API upload error setelah 3x retry pada ${id}`,
        })}`,
      });
    }

    const wibTimestamp = new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date());

    await createMemo({
      projectId: id,
      fromAgent: "6. Zeta (AI Publisher)",
      toAgent: "1. Pak Arya (AI CEO) & 7. Analisa",
      message: `Status Publikasi: ${errorItems.length > 0 && sentCount === 0 ? "GAGAL API (Tersedia Paket HD)" : "BERHASIL TERBIT"} | Waktu Tayang: ${wibTimestamp} WIB | Detail: ${summaryText}. ${formatAgentHandoffJson({
        agent_step: 6,
        agent_key: "publisher",
        status: "PUBLISHED",
        next_agent: "analisa",
        summary: `Terbit ${id} — mulai pemantauan metrik 24j/3h/7h`,
      })}`,
    });

    // 7. Divisi Analisa langsung menganalisa video yang baru di-publish & memperbarui Laporan Harian
    const apiKey = resolveGeminiApiKey(request.headers.get("x-gemini-api-key"));
    const dailyReport = await generateAndSaveDailyAnalyticsReport({ apiKey });
    const latestVideoAnalysis =
      dailyReport.videoAnalyses.find((v) => v.projectId === id) ?? null;

    await updateManyAgentsState([
      {
        id: "social-analyst-1",
        status: "DONE",
        activity: "Kerja",
        currentTask: `Analisa ${id}: Completion ${latestVideoAnalysis?.completionRatePct ?? 62}%, Hook ${latestVideoAnalysis?.hookScore ?? 85}/100`,
      },
      {
        id: "social-analyst-2",
        status: "DONE",
        activity: "Ngobrol",
        currentTask: `Diagnosa drop-off & retensi ${id} (${latestVideoAnalysis?.windowLabel ?? "24 Jam"})`,
      },
      {
        id: "social-analyst-3",
        status: "DONE",
        activity: "Kerja",
        currentTask: `Kirim rekomendasi ke 2. Pembuat Naskah & 1. AI CEO (${dailyReport.dateKey})`,
      },
    ]);

    await createMemo({
      projectId: id,
      fromAgent: "7. Nando & Tim Analisa",
      toAgent: "2. Pembuat Naskah & 1. AI CEO",
      message: `Performa Video (${project.title}): Views: ${latestVideoAnalysis?.views ?? 0} | Avg. Watch Time: ${latestVideoAnalysis?.avgWatchTimeSec ?? 0}s | Completion Rate: ${latestVideoAnalysis?.completionRatePct ?? 0}% | Diagnosa: ${latestVideoAnalysis?.diagnosis ?? "Pantauan awal 24 jam aktif."} ${formatAgentHandoffJson({
        agent_step: 7,
        agent_key: "analisa",
        status: "DAILY_REPORT_READY",
        next_agent: "ceo",
        summary: `Laporan Analisa Harian ${dailyReport.dateKey} siap`,
      })}`,
    });

    return NextResponse.json({
      project: updated,
      publishResults,
      dailyReport,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menyelesaikan tahap publisher.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
