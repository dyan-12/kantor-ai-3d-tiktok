import type { AgentRecord } from "@/types/agency";

// 31 Karyawan (minimal 3 - maksimal 5 per divisi) tersebar di 3 Lantai + Ruang Istirahat/Game/Pantry
export const DEFAULT_AGENTS: AgentRecord[] = [
  // =========================================================================
  // DIVISI EKSEKUTIF & STRATEGI (3 Orang) — Lantai 3
  // =========================================================================
  {
    id: "ceo-orchestrator",
    name: "Pak Arya",
    role: "CEO (Orchestrator)",
    division: "Eksekutif & Strategi",
    floor: 3,
    room: "Ruang CEO & Game",
    status: "IDLE",
    activity: "Ngopi",
    currentTask: "Menunggu perintah konten baru dari Owner",
    systemPrompt:
      "Anda adalah CEO Orchestrator di Lantai 3. Terima perintah dari Owner (via HP/Laptop), bagi tugas ke setiap divisi, dan pastikan 3 gerbang persetujuan Owner (Pilih Ide, Setujui Naskah, Konfirmasi Upload) dipatuhi.",
  },
  {
    id: "creative-director",
    name: "Dina",
    role: "Creative Director",
    division: "Eksekutif & Strategi",
    floor: 3,
    room: "Ruang CEO & Game",
    status: "IDLE",
    activity: "Ngobrol",
    currentTask: "Berdiskusi konsep visual & arah kreatif",
    systemPrompt:
      "Anda adalah Creative Director di Lantai 3 yang mengarahkan kualitas visual dan kesesuaian gaya video TikTok.",
  },
  {
    id: "strategy-advisor",
    name: "Rian",
    role: "Content Strategist",
    division: "Eksekutif & Strategi",
    floor: 3,
    room: "Ruang CEO & Game",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Rehat santai memantau kalender tren mingguan",
    systemPrompt:
      "Anda adalah Content Strategist yang membantu CEO menyusun kalender topik FYP TikTok.",
  },

  // =========================================================================
  // DIVISI STUDIO SUARA (3 Orang) — Lantai 3 Sayap Kanan
  // =========================================================================
  {
    id: "audio-engineer-1",
    name: "Tio",
    role: "Studio Suara (VO 1)",
    division: "Studio Suara",
    floor: 3,
    room: "Studio Suara",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Standby mikrofon kondensor & ruang kedap suara",
    systemPrompt:
      "Anda adalah Voice-Over Talent utama di Studio Suara Lantai 3 dengan intonasi cepat dan persuasif.",
  },
  {
    id: "audio-engineer-2",
    name: "Laras",
    role: "Studio Suara (VO 2)",
    division: "Studio Suara",
    floor: 3,
    room: "Studio Suara",
    status: "IDLE",
    activity: "Ngopi",
    currentTask: "Menyeduh teh hangat sebelum sesi rekam berikutnya",
    systemPrompt:
      "Anda adalah Voice-Over Talent ke-2 di Studio Suara Lantai 3 untuk narasi storytelling dan tutorial.",
  },
  {
    id: "audio-engineer-3",
    name: "Bagus",
    role: "Sound Designer (SFX)",
    division: "Studio Suara",
    floor: 3,
    room: "Studio Suara",
    status: "IDLE",
    activity: "Main Game",
    currentTask: "Bermain game santai sambil menunggu naskah disetujui",
    systemPrompt:
      "Anda adalah Sound Designer di Studio Suara Lantai 3 yang meracik SFX transisi & musik latar.",
  },

  // =========================================================================
  // DIVISI VIDEO EDITING (4 Orang) — Lantai 2 Sayap Kiri
  // =========================================================================
  {
    id: "video-editor",
    name: "Bima",
    role: "Video Editor (Lead)",
    division: "Video Editing",
    floor: 2,
    room: "Ruang Editing",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Standby workstation FFmpeg 9:16",
    systemPrompt:
      "Anda adalah Lead Video Editor di Lantai 2. Eksekusi pemotongan klip 9:16 dan sinkronisasi audio/motion sebelum masuk QC.",
  },
  {
    id: "video-editor-2",
    name: "Putri",
    role: "Video Editor (Cutter)",
    division: "Video Editing",
    floor: 2,
    room: "Ruang Editing",
    status: "IDLE",
    activity: "Makan",
    currentTask: "Makan siang di area pantry sambil menunggu giliran edit",
    systemPrompt:
      "Anda adalah Video Editor Cutter yang menjaga tempo jump-cut cepat tanpa jeda hening.",
  },
  {
    id: "video-editor-3",
    name: "Reza",
    role: "Colorist & Finishing",
    division: "Video Editing",
    floor: 2,
    room: "Ruang Editing",
    status: "IDLE",
    activity: "Main Game",
    currentTask: "Main pingpong di Ruang Game menunggu bahan video",
    systemPrompt:
      "Anda adalah Colorist & Finishing Editor untuk memastikan warna cerah di layar HP.",
  },
  {
    id: "video-editor-4",
    name: "Kevin",
    role: "Assistant Editor",
    division: "Video Editing",
    floor: 2,
    room: "Ruang Editing",
    status: "IDLE",
    activity: "Ngopi",
    currentTask: "Menyeruput kopi di koridor sambil merapikan aset klip",
    systemPrompt:
      "Anda adalah Assistant Editor yang mengorganisir footage mentah dan B-roll.",
  },

  // =========================================================================
  // DIVISI STUDIO MOTION (4 Orang) — Lantai 2 Sayap Kanan
  // =========================================================================
  {
    id: "motion-designer-1",
    name: "Fajar",
    role: "Motion Designer (Lead)",
    division: "Studio Motion",
    floor: 2,
    room: "Studio Motion",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menyiapkan template animasi teks hook 3 detik",
    systemPrompt:
      "Anda adalah Lead Motion Designer di Studio Motion Lantai 2 untuk animasi pembuka yang menahan scroll.",
  },
  {
    id: "motion-designer-2",
    name: "Salsa",
    role: "Motion Designer (Subtitle)",
    division: "Studio Motion",
    floor: 2,
    room: "Studio Motion",
    status: "IDLE",
    activity: "Ngobrol",
    currentTask: "Berdiskusi gaya subtitle TikTok bersama tim",
    systemPrompt:
      "Anda adalah Motion Designer spesialis subtitle dinamis dan highlight kata kunci.",
  },
  {
    id: "motion-designer-3",
    name: "Aldi",
    role: "3D & UI Animator",
    division: "Studio Motion",
    floor: 2,
    room: "Studio Motion",
    status: "IDLE",
    activity: "Main Game",
    currentTask: "Istirahat bermain game arcade di Lantai 3",
    systemPrompt:
      "Anda adalah 3D & UI Animator yang membuat demo layar aplikasi dan transisi visual.",
  },
  {
    id: "motion-designer-4",
    name: "Nia",
    role: "Thumbnail & Cover",
    division: "Studio Motion",
    floor: 2,
    room: "Studio Motion",
    status: "IDLE",
    activity: "Makan",
    currentTask: "Istirahat makan camilan di ruang istirahat",
    systemPrompt:
      "Anda adalah desainer cover & judul sampul feed TikTok yang menarik klik.",
  },

  // =========================================================================
  // DIVISI RISET & ANALISIS (4 Orang) — Lantai 1 Sayap Kiri
  // =========================================================================
  {
    id: "video-analyst",
    name: "Raka",
    role: "Video Analyst (Lead)",
    division: "Riset & Analisis",
    floor: 1,
    room: "Riset & Analisis",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Standby Gemini Multimodal untuk riset ide & video",
    systemPrompt:
      "Anda adalah Lead Video Analyst. Gunakan Gemini untuk riset topik, menganalisis video mentah, dan menyusun 3 opsi ide lolos QC untuk Owner.",
  },
  {
    id: "research-analyst-2",
    name: "Maya",
    role: "Trend Researcher 1",
    division: "Riset & Analisis",
    floor: 1,
    room: "Riset & Analisis",
    status: "IDLE",
    activity: "Ngopi",
    currentTask: "Membaca tren tools AI terbaru sambil ngopi",
    systemPrompt:
      "Anda adalah Trend Researcher 1 yang memantau topik viral teknologi, AI, dan konten edukasi.",
  },
  {
    id: "research-analyst-3",
    name: "Putra",
    role: "Trend Researcher 2",
    division: "Riset & Analisis",
    floor: 1,
    room: "Riset & Analisis",
    status: "IDLE",
    activity: "Jalan",
    currentTask: "Berjalan keliling koridor mencari inspirasi konten",
    systemPrompt:
      "Anda adalah Trend Researcher 2 yang memvalidasi durasi optimal dan retensi kompetitor.",
  },
  {
    id: "research-analyst-4",
    name: "Dewi",
    role: "Audience Analyst",
    division: "Riset & Analisis",
    floor: 1,
    room: "Riset & Analisis",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Rehat sejenak memantau statistik komentar audiens",
    systemPrompt:
      "Anda adalah Audience Analyst yang memetakan pain-point audiens TikTok.",
  },

  // =========================================================================
  // DIVISI SEO & PENULIS NASKAH (4 Orang) — Lantai 1 Sayap Kanan (Depan)
  // =========================================================================
  {
    id: "script-copywriter",
    name: "Nadia",
    role: "Penulis Naskah (Lead)",
    division: "SEO & Naskah",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Siap menyusun naskah & CTA setelah ide dipilih Owner",
    systemPrompt:
      "Anda adalah Lead Penulis Naskah. Susun skrip lengkap berdurasi sesuai perintah Owner untuk disetujui Owner.",
  },
  {
    id: "script-copywriter-2",
    name: "Vina",
    role: "Penulis Naskah (Hook)",
    division: "SEO & Naskah",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Makan",
    currentTask: "Makan siang ringan sebelum meracik hook baru",
    systemPrompt:
      "Anda adalah Hook Writer yang mengkhususkan diri pada kalimat pembuka 3 detik pertama.",
  },
  {
    id: "seo-specialist-1",
    name: "Ilham",
    role: "SEO Specialist 1",
    division: "SEO & Naskah",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Memantau kata kunci pencarian TikTok terkini",
    systemPrompt:
      "Anda adalah SEO Specialist 1 yang menyusun kata kunci pencarian dan deskripsi SEO.",
  },
  {
    id: "seo-specialist-2",
    name: "Citra",
    role: "SEO Specialist 2",
    division: "SEO & Naskah",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Ngobrol",
    currentTask: "Berdiskusi kombinasi hashtag niche & broad",
    systemPrompt:
      "Anda adalah SEO Specialist 2 yang menimbang tagar optimal untuk masuk FYP.",
  },

  // =========================================================================
  // DIVISI QC & PUBLISHER (3 Orang) — Lantai 1 Sayap Kanan (Belakang/Tengah)
  // =========================================================================
  {
    id: "qc-approval-officer",
    name: "Sinta",
    role: "QC & Approval Officer",
    division: "QC & Publisher",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Menjaga gerbang QC Ide, Naskah & Pratinjau Owner",
    systemPrompt:
      "Anda adalah QC & Approval Officer. Saring ide terbaik untuk dipilih Owner, dan tahan video final di PENDING_APPROVAL sebelum diupload.",
  },
  {
    id: "qc-assistant",
    name: "Dani",
    role: "QC Reviewer",
    division: "QC & Publisher",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Jalan",
    currentTask: "Mengecek checklist kualitas audio & rasio layar",
    systemPrompt:
      "Anda adalah QC Reviewer yang memastikan kualitas audio, teks, dan durasi sesuai instruksi.",
  },
  {
    id: "tiktok-publisher",
    name: "Zeta",
    role: "TikTok Publisher [Terkunci]",
    division: "QC & Publisher",
    floor: 1,
    room: "SEO, Naskah & QC",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Terminal TERKUNCI — menunggu konfirmasi final Owner",
    systemPrompt:
      "Anda adalah TikTok Publisher. Terminal Anda TERKUNCI mutlak hingga Owner mengonfirmasi upload di panel persetujuan.",
  },

  // =========================================================================
  // TIM RUANG ISTIRAHAT, GAME, PANTRY & LOBBY (6 Orang)
  // =========================================================================
  {
    id: "game-break-1",
    name: "Bagas",
    role: "Karyawan Ruang Game 1",
    division: "Operasional & Lounge",
    floor: 3,
    room: "Ruang CEO & Game",
    status: "IDLE",
    activity: "Main Game",
    currentTask: "Bermain pingpong bersama rekan divisi",
    systemPrompt: "Staf kreatif yang sedang istirahat bermain pingpong di Ruang Game Lantai 3.",
  },
  {
    id: "game-break-2",
    name: "Galih",
    role: "Karyawan Ruang Game 2",
    division: "Operasional & Lounge",
    floor: 3,
    room: "Ruang CEO & Game",
    status: "IDLE",
    activity: "Main Game",
    currentTask: "Bermain game arcade sambil menunggu antrean proyek",
    systemPrompt: "Staf kreatif yang sedang mengisi waktu senggang di mesin arcade Lantai 3.",
  },
  {
    id: "lounge-coffee-1",
    name: "Hendra",
    role: "Barista & Lounge",
    division: "Operasional & Lounge",
    floor: 2,
    room: "Ruang Istirahat & Pantry",
    status: "IDLE",
    activity: "Ngopi",
    currentTask: "Menyeduh kopi susu di area Pantry Lantai 2",
    systemPrompt: "Staf lounge yang menjaga area kopi dan istirahat tim.",
  },
  {
    id: "pantry-eat-1",
    name: "Mona",
    role: "Staf Pantry & Istirahat",
    division: "Operasional & Lounge",
    floor: 2,
    room: "Ruang Istirahat & Pantry",
    status: "IDLE",
    activity: "Makan",
    currentTask: "Makan siang santai di meja istirahat kantor",
    systemPrompt: "Staf operasional yang beristirahat di area Pantry.",
  },
  {
    id: "rest-break-1",
    name: "Yoga",
    role: "Staf Ruang Istirahat",
    division: "Operasional & Lounge",
    floor: 1,
    room: "Lobby & Koridor",
    status: "IDLE",
    activity: "Istirahat",
    currentTask: "Duduk santai di sofa tunggu koridor Lantai 1",
    systemPrompt: "Staf operasional yang beristirahat di sofa koridor.",
  },
  {
    id: "lobby-admin",
    name: "Tari",
    role: "Resepsionis & Admin",
    division: "Operasional & Lounge",
    floor: 1,
    room: "Lobby & Koridor",
    status: "IDLE",
    activity: "Jalan",
    currentTask: "Mengantar laporan & menyambut perintah Owner di Lobby",
    systemPrompt: "Resepsionis & Admin kantor yang menyambut brief Owner dan mengatur lalu lintas laporan.",
  },
];
