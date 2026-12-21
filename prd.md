# PRD: Kantor AI 3D - Agensi Konten TikTok (AI Content Agency 3D Office)

================================================================================
ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)
================================================================================

## 1. Nama Projek & Problem Statement
- **Nama Aplikasi:** Kantor AI 3D - Agensi Konten TikTok
- **Masalah yang Diselesaikan:** Kreator dan agensi konten membutuhkan alur produksi video pendek (analisis klip, penulisan hook/caption, pemotongan video FFmpeg, dan QC) yang terotomatisasi oleh agen AI, divisualisasikan secara real-time dalam kantor 3D interaktif, namun tetap menjaga kendali penuh di tangan pemilik bisnis (*Human-in-the-Loop*) sebelum video dipublikasikan ke TikTok.

## 2. Peran Pengguna & Agen AI
- **Owner (Pengguna Utama):** Mengunggah video mentah / URL video, memberikan instruksi target ke CEO, mengatur API Key Gemini, meninjau laporan pratinjau, menyunting caption/hashtag, meminta revisi, dan memberikan persetujuan manual untuk membuka kunci Publisher.
- **Lantai 2 — CEO (Orchestrator):** Menerima brief dari Owner dan mengoordinasikan alur kerja lintas divisi.
- **Lantai 1 — 5 Divisi TikTok:**
  1. `Video Analyst`: Menganalisis video menggunakan Gemini Multimodal SDK dan mengekstrak timestamp highlight JSON.
  2. `Script & Copywriter`: Menghasilkan hook, caption, dan hashtag TikTok.
  3. `Video Editor`: Menyiapkan paket instruksi pemotongan FFmpeg / merender hasil edit (mendukung FFmpeg lokal saat dev atau URL pratinjau).
  4. `QC & Approval Officer`: Melakukan pemeriksaan akhir dan menghentikan proyek pada gerbang `PENDING_APPROVAL`.
  5. `TikTok Publisher [Terkunci]`: Terkunci secara default; hanya terbuka setelah Owner menekan tombol *"Setujui & Buka Kunci Publisher"*.

## 3. Arsitektur & Lingkungan Kerja
- **Framework:** Next.js (App Router) + TypeScript + Tailwind CSS
- **3D Engine:** Three.js (`three`, `@types/three`, `@react-three/fiber`, `@react-three/drei`)
- **AI Engine:** Google Gemini SDK (`@google/genai`) dengan konfigurasi API Key dari modal Pengaturan API (default model: Gemini Hydrogen / `gemini-3.5-flash-lite`).
- **Database:** PostgreSQL Neon (`@neondatabase/serverless` + `drizzle-orm` + `drizzle-kit`) melalui `DATABASE_URL`, dengan fallback penyimpanan lokal otomatis untuk mode dev jika `DATABASE_URL` belum diisi.
- **Storage Upload:** Vercel Blob (`@vercel/blob` via `BLOB_READ_WRITE_TOKEN`) dengan fallback penyimpanan lokal `public/uploads` untuk mode dev.
- **Deployment Target:** GitHub & Vercel (`npm run build` bebas error TypeScript & ESLint).

## 4. Alur Kerja Aplikasi (Human-in-the-Loop Pipeline)
1. Owner input video (upload atau URL), judul, dan instruksi target ke CEO.
2. Pipeline berjalan bertahap: `ANALYZING` (Video Analyst -> Script & Copywriter) -> `EDITING` (Video Editor) -> `PENDING_APPROVAL` (QC & Approval Officer).
3. **Gerbang Mutlak:** Pipeline WAJIB berhenti di `PENDING_APPROVAL`. Publisher tetap terkunci.
4. Owner membuka panel **"Laporan Pratinjau Siap Upload"**:
   - Menonton video di `<video controls>` (dengan lompat cepat ke timestamp highlight Gemini).
   - Mengedit Caption & Hashtag (tersimpan langsung ke database Neon).
   - Memilih **"Setujui & Buka Kunci Publisher"** (`APPROVED` -> Publisher terbuka dan menjalankan tahap akhir publikasi) ATAU **"Minta Revisi"** (menyimpan `revisionNotes`, mengubah status ke `REVISION`, dan mengembalikan tugas ke Video Editor).

## 5. Desain Basis Data PostgreSQL (Neon)
- **`agents`**: `id`, `name`, `role`, `floor` (1/2), `status` (`IDLE`, `WORKING`, `WAITING_APPROVAL`, `DONE`), `systemPrompt`.
- **`video_projects`**: `id` (`VID-YYYYMM-XXX`), `title`, `rawVideoUrl`, `editedVideoUrl`, `geminiAnalysis` (JSONB), `caption`, `hashtags`, `status` (`ANALYZING`, `EDITING`, `PENDING_APPROVAL`, `REVISION`, `APPROVED`, `PUBLISHED`), `revisionNotes`, `createdAt`, `updatedAt`.
- **`office_memos`**: `id`, `projectId` (FK ke `video_projects.id`), `fromAgent`, `toAgent`, `message`, `createdAt`.

## 6. Aturan Validasi & Keamanan
- Dilarang keras mempublikasikan video tanpa status `APPROVED` yang dipicu oleh aksi manual Owner.
- `GEMINI_API_KEY`, `DATABASE_URL`, dan `BLOB_READ_WRITE_TOKEN` tidak boleh di-hardcode di kode sumber.
- Validasi dan sanitasi seluruh payload API serta pastikan tombol UI tidak mengalami deadlock saat request gagal.

## 7. Rencana Antarmuka (Clean Anti-AI Aesthetic)
- **Top Control Bar:** Branding agensi, status koneksi database Neon, tombol *Pengaturan API*, dan tombol *Proyek Baru*.
- **Split Workspace (Responsif):**
  - Kiri/Utama: **Kantor 3D Interaktif 2 Lantai** (kontrol kamera Lantai 1 / Lantai 2 / Overview, status karakter real-time, inspeksi meja agen).
  - Kanan/Bawah: **Command Center & Panel Persetujuan Owner** (Daftar proyek, *Office Memos* real-time, detail pipeline, dan panel *"Laporan Pratinjau Siap Upload"*).

## 8. Kriteria Pengujian
- `npm run build` sukses tanpa error TypeScript atau ESLint.
- Proyek baru dapat dibuat, diproses hingga berhenti di `PENDING_APPROVAL`, diedit caption/hashtag-nya, diuji revisinya (`REVISION`), dan disetujui (`APPROVED` -> Publisher terbuka).
- Karakter 3D di Lantai 1 & Lantai 2 berubah status dan animasinya mengikuti data dari backend.

================================================================================
ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)
================================================================================

- **Status Arsitektur:** Terimplementasi penuh dan live di produksi (`https://kantor-ai-bgdyan.vercel.app/`). Stack: Next.js 16.5 App Router + TypeScript + Tailwind CSS + R3F/Drei Gedung 3D Isometrik 3 Lantai + Google Gemini SDK (`@google/genai`, default `gemini-3.5-flash-lite`) + Drizzle ORM / Neon PostgreSQL + Vercel Blob.
- **Skema Aktif:**
  - `agents` (`id`, `name`, `role`, `floor` 1–3, `room`, `status`, `activity`, `currentTask`, `systemPrompt`) — ter-seed 19 karyawan:
    - **Lantai 3**: `CEO (Orchestrator)`, `Creative Director`, `Karyawan Santai (Game)`.
    - **Lantai 2**: `Studio Suara (2)`, `Studio Motion (2)`, `Ruang Editing (2)`, `Karyawan Santai (Lounge)`.
    - **Lantai 1**: `Tim Riset & Video Analyst (2)`, `SEO Specialist (2)`, `Penulis Naskah (2)`, `QC & Approval Officer (1)`, `TikTok Publisher [Terkunci] (1)`, `Resepsionis & Admin (1)`.
  - `video_projects` (`id` `VID-YYYYMM-XXX`, `title`, `rawVideoUrl`, `editedVideoUrl`, `geminiAnalysis`, `caption`, `hashtags`, `status`, `revisionNotes`, `createdAt`, `updatedAt`).
  - `office_memos` (`id` `MEMO-YYYYMM-XXX`, `projectId`, `fromAgent`, `toAgent`, `message`, `createdAt`).
- **Gerbang Human-in-the-Loop Aktif:**
  - Pipeline wajib berhenti di `PENDING_APPROVAL` (`QC & Approval Officer` status `WAITING_APPROVAL`, `TikTok Publisher` terkunci).
  - `/api/projects/[id]/publish` menolak (HTTP 403) bila status proyek belum `APPROVED` via persetujuan manual Owner.
- **Log Pembaruan:**
  - Upgrade arsitektur Kantor 3D menjadi gedung **cutaway isometrik 3 lantai (19 karyawan)** lengkap dengan lift kaca, karpet zona warna, ruang game pingpong, lounge sofa, lobby resepsionis, avatar manusia low-poly, bar aktivitas bawah kanvas, **Progres Produksi Real-Time**, **Obrolan Tim Kantor interaktif**, dan **Pantauan Aktivitas Karyawan**.
