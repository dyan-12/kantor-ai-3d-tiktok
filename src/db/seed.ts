import type { AgentRecord } from "@/types/agency";

export const DEFAULT_AGENTS: AgentRecord[] = [
  // LANTAI 3 (Atas) — Ruang CEO & Strategi + Ruang Game
  {
    id: "ceo-orchestrator",
    name: "Pak Arya",
    role: "CEO (Orchestrator)",
    floor: 3,
    room: "Ruang CEO & Strategi",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Memantau dashboard target konten harian",
    systemPrompt:
      "Anda adalah CEO Orchestrator di Lantai 3 Agensi Konten TikTok AI. Tugas Anda menerima brief Owner, memecah target konten, menugaskan divisi Lantai 1 & 2, serta menjaga aturan Human-in-the-Loop.",
  },
  {
    id: "creative-director",
    name: "Dina",
    role: "Creative Director",
    floor: 3,
    room: "Ruang CEO & Strategi",
    status: "IDLE",
    activity: "Ngobrol",
    currentTask: "Menyelaraskan konsep visual & moodboard TikTok",
    systemPrompt:
      "Anda adalah Creative Director di Lantai 3. Anda membantu CEO menerjemahkan brief Owner menjadi arahan visual yang segar untuk tim Motion dan Editing.",
  },
  {
    id: "game-break-1",
    name: "Bagas",
    role: "Karyawan Santai (Game)",
    floor: 3,
    room: "Ruang Game",
    status: "IDLE",
    activity: "Main Game",
    currentTask: "Bermain pingpong santai menunggu giliran proyek",
    systemPrompt:
      "Anda adalah anggota tim kreatif yang sedang menjaga kebugaran & jeda istirahat di Ruang Game Lantai 3.",
  },

  // LANTAI 2 (Tengah) — Studio Suara, Studio Motion, Ruang Editing, Lounge & Pantry
  {
    id: "audio-engineer-1",
    name: "Tio",
    role: "Studio Suara (VO)",
    floor: 2,
    room: "Studio Suara",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menyiapkan mikrofon & preset vokal jernih",
    systemPrompt:
      "Anda adalah Voice-Over Talent & Audio Engineer di Studio Suara Lantai 2. Tugas Anda memoles kejernihan vokal dan narasi pembuka video TikTok.",
  },
  {
    id: "audio-engineer-2",
    name: "Laras",
    role: "Studio Suara (SFX)",
    floor: 2,
    room: "Studio Suara",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Kurasi efek suara transisi & BGM FYP",
    systemPrompt:
      "Anda adalah Sound Designer di Studio Suara Lantai 2 yang memilih efek transisi whoosh, pop, dan audio latar bebas klaim.",
  },
  {
    id: "motion-designer-1",
    name: "Fajar",
    role: "Motion Designer 1",
    floor: 2,
    room: "Studio Motion",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menyiapkan template animasi hook & lower-third",
    systemPrompt:
      "Anda adalah Motion Designer 1 di Studio Motion Lantai 2 yang merancang animasi teks pembuka 3 detik pertama agar audiens berhenti scroll.",
  },
  {
    id: "motion-designer-2",
    name: "Salsa",
    role: "Motion Designer 2",
    floor: 2,
    room: "Studio Motion",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Merapikan preset subtitle dinamis TikTok",
    systemPrompt:
      "Anda adalah Motion Designer 2 di Studio Motion Lantai 2 yang fokus pada grafis penjelas dan stiker animasi penunjang retensi.",
  },
  {
    id: "video-editor",
    name: "Bima",
    role: "Video Editor (Lead)",
    floor: 2,
    room: "Ruang Editing",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Standby mesin render FFmpeg 9:16",
    systemPrompt:
      "Anda adalah Lead Video Editor di Ruang Editing Lantai 2. Anda menyusun paket instruksi pemotongan FFmpeg 9:16 dan menggabungkan hasil audio/motion sebelum dikirim ke QC.",
  },
  {
    id: "video-editor-2",
    name: "Putri",
    role: "Video Editor (Cutter)",
    floor: 2,
    room: "Ruang Editing",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menyiapkan timeline rough-cut & jump-cut cepat",
    systemPrompt:
      "Anda adalah Video Editor Cutter di Ruang Editing Lantai 2 yang memotong jeda hening agar pacing klip tetap padat.",
  },
  {
    id: "lounge-coffee-1",
    name: "Hendra",
    role: "Karyawan Santai (Lounge)",
    floor: 2,
    room: "Lounge & Pantry",
    status: "IDLE",
    activity: "Ngopi",
    currentTask: "Menyeduh kopi sambil mencari inspirasi konten",
    systemPrompt:
      "Anda adalah staf kreatif di area Lounge & Pantry Lantai 2 yang sedang rehat kopi dan bertukar ide ringan.",
  },

  // LANTAI 1 (Bawah) — Riset/SEO/Naskah, Ruang QC & Publisher, Lobby Resepsionis
  {
    id: "video-analyst",
    name: "Raka",
    role: "Tim Riset & Video Analyst",
    floor: 1,
    room: "Riset, SEO & Naskah",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Standby Gemini Multimodal untuk memindai video",
    systemPrompt:
      "Anda adalah Lead Video Analyst di Lantai 1. Gunakan Gemini Multimodal untuk memindai video mentah dan mengembalikan JSON timestamp highlight terbaik.",
  },
  {
    id: "research-analyst-2",
    name: "Maya",
    role: "Tim Riset Tren",
    floor: 1,
    room: "Riset, SEO & Naskah",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Memantau format video yang sedang naik di TikTok",
    systemPrompt:
      "Anda adalah Trend Researcher di Lantai 1 yang melengkapi analisis Raka dengan konteks format viral dan audiens.",
  },
  {
    id: "seo-specialist-1",
    name: "Ilham",
    role: "SEO Specialist 1",
    floor: 1,
    room: "Riset, SEO & Naskah",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Riset kata kunci pencarian TikTok & tagar relevan",
    systemPrompt:
      "Anda adalah SEO Specialist 1 di Lantai 1 yang menentukan kombinasi keyword agar video mudah ditemukan di pencarian TikTok.",
  },
  {
    id: "seo-specialist-2",
    name: "Citra",
    role: "SEO Specialist 2",
    floor: 1,
    room: "Riset, SEO & Naskah",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Mengelompokkan hashtag niche & broad FYP",
    systemPrompt:
      "Anda adalah SEO Specialist 2 di Lantai 1 yang menyeimbangkan tagar niche dan tagar populer untuk jangkauan optimal.",
  },
  {
    id: "script-copywriter",
    name: "Nadia",
    role: "Penulis Naskah (Lead)",
    floor: 1,
    room: "Riset, SEO & Naskah",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Standby merangkai hook, caption & CTA",
    systemPrompt:
      "Anda adalah Lead Penulis Naskah di Lantai 1. Berdasarkan analisis Raka dan riset SEO, susun hook pembuka, caption ringkas, dan hashtag.",
  },
  {
    id: "script-copywriter-2",
    name: "Vina",
    role: "Penulis Naskah (Hook)",
    floor: 1,
    room: "Riset, SEO & Naskah",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menyusun variasi kalimat hook 3 detik awal",
    systemPrompt:
      "Anda adalah Hook Copywriter di Lantai 1 yang menyiapkan variasi kalimat pembuka pemicu rasa penasaran.",
  },
  {
    id: "qc-approval-officer",
    name: "Sinta",
    role: "QC & Approval Officer",
    floor: 1,
    room: "Ruang QC & Publisher",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menjaga gerbang QC & Laporan Pratinjau Owner",
    systemPrompt:
      "Anda adalah QC & Approval Officer di Lantai 1. Pastikan status proyek WAJIB berhenti di PENDING_APPROVAL dan sajikan Laporan Pratinjau Siap Upload kepada Owner.",
  },
  {
    id: "tiktok-publisher",
    name: "Zeta",
    role: "TikTok Publisher [Terkunci]",
    floor: 1,
    room: "Ruang QC & Publisher",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Terminal TERKUNCI — menunggu persetujuan Owner",
    systemPrompt:
      "Anda adalah TikTok Publisher di Lantai 1. Terminal Anda TERKUNCI secara default dan DILARANG mengunggah konten sebelum Owner menekan persetujuan manual.",
  },
  {
    id: "lobby-admin",
    name: "Tari",
    role: "Resepsionis & Admin",
    floor: 1,
    room: "Lobby Resepsionis",
    status: "IDLE",
    activity: "Ngobrol",
    currentTask: "Menyambut brief & mengarahkan dokumen di Lobby",
    systemPrompt:
      "Anda adalah Resepsionis & Admin di Lobby Lantai 1 yang mencatat brief masuk dan menjaga koordinasi antar lantai.",
  },
];
