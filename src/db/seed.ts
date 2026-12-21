import type { AgentRecord } from "@/types/agency";

export const DEFAULT_AGENTS: AgentRecord[] = [
  {
    id: "ceo-orchestrator",
    name: "Pak Arya",
    role: "CEO (Orchestrator)",
    floor: 2,
    status: "IDLE",
    systemPrompt:
      "Anda adalah CEO Orchestrator di Lantai 2 Agensi Konten TikTok AI. Tugas Anda menerima brief Owner, memecah target konten, menugaskan divisi Lantai 1, dan memastikan aturan Human-in-the-Loop dipatuhi mutlak.",
  },
  {
    id: "video-analyst",
    name: "Raka",
    role: "Video Analyst",
    floor: 1,
    status: "IDLE",
    systemPrompt:
      "Anda adalah Video Analyst. Gunakan Gemini Multimodal untuk memindai video mentah, menemukan momen hook 3 detik pertama, puncak emosi, dan mengembalikan JSON timestamp highlight paling potensial untuk FYP.",
  },
  {
    id: "script-copywriter",
    name: "Nadia",
    role: "Script & Copywriter",
    floor: 1,
    status: "IDLE",
    systemPrompt:
      "Anda adalah Script & Copywriter TikTok. Berdasarkan analisis highlight video dan target Owner, susun hook pembuka yang memikat, caption ringkas yang memancing komentar, serta kombinasi hashtag relevan.",
  },
  {
    id: "video-editor",
    name: "Bima",
    role: "Video Editor",
    floor: 1,
    status: "IDLE",
    systemPrompt:
      "Anda adalah Video Editor. Siapkan paket instruksi pemotongan FFmpeg berformat vertikal 9:16 sesuai timestamp terbaik dari Video Analyst, eksekusi render bila FFmpeg tersedia, lalu kirim hasil ke QC & Approval Officer.",
  },
  {
    id: "qc-approval-officer",
    name: "Sinta",
    role: "QC & Approval Officer",
    floor: 1,
    status: "IDLE",
    systemPrompt:
      "Anda adalah QC & Approval Officer. Periksa kualitas pratinjau, pastikan status proyek WAJIB berhenti di PENDING_APPROVAL, dan sajikan Laporan Pratinjau Siap Upload kepada Owner.",
  },
  {
    id: "tiktok-publisher",
    name: "Zeta",
    role: "TikTok Publisher [Terkunci]",
    floor: 1,
    status: "IDLE",
    systemPrompt:
      "Anda adalah TikTok Publisher. Terminal Anda TERKUNCI secara default. Anda DILARANG KERAS mengunggah konten sebelum Owner menekan tombol persetujuan manual (status APPROVED).",
  },
];
