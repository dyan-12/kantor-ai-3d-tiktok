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

- **Status Arsitektur:** Terimplementasi penuh dan live di produksi (`https://kantor-ai-bgdyan.vercel.app/`). Stack: Next.js 16.5 App Router + TypeScript + Tailwind CSS + R3F/Drei Gedung 3D Koridor Tengah 3 Lantai + Google Gemini SDK (`@google/genai`, default `gemini-3.5-flash-lite`) + Drizzle ORM / Neon PostgreSQL + Vercel Blob.
- **Skema Aktif:**
  - `agents` (`id`, `name`, `role`, `division`, `floor` 1–3, `room`, `status`, `activity`, `currentTask`, `systemPrompt`) — ter-seed **31 karyawan** (3–4 orang per divisi + 6 staf game/pantry/istirahat/lobby):
    - Divisi Eksekutif & Strategi (3), Divisi Studio Suara (3), Divisi Video Editing (4), Divisi Studio Motion (4), Divisi Riset & Analisis (4), Divisi SEO & Naskah (4), Divisi QC & Publisher (3), Operasional & Lounge (6).
    - Karyawan yang sedang `IDLE` otomatis bergerak ke area `Main Game` (L3), `Ngopi`/`Makan` (Pantry L2), atau `Istirahat`/`Ngobrol`/`Jalan` (Koridor/Sofa).
  - `video_projects` (`id` `VID-YYYYMM-XXX`, `title`, `rawVideoUrl` opsional, `editedVideoUrl`, `geminiAnalysis`, `caption`, `hashtags`, `status`, `revisionNotes`, `createdAt`, `updatedAt`).
  - `office_memos` (`id` `MEMO-YYYYMM-XXX`, `projectId`, `fromAgent`, `toAgent`, `message`, `createdAt`).
- **Alur 3 Gerbang Keputusan Owner (Human-in-the-Loop):**
  1. Perintah cepat dari HP/Laptop (teks langsung seperti *"bikinin vidio tiktok soal tools ai, durasi 45 detik"* atau upload video) &rarr; Tim Riset & QC menyusun 3 pilihan ide &rarr; berhenti di `IDEA_REVIEW` (Owner memilih 1 ide lolos QC).
  2. Tim SEO & Penulis Naskah menulis naskah lengkap + caption + hashtag &rarr; berhenti di `SCRIPT_REVIEW` (Owner menyetujui/revisi naskah).
  3. Tim Studio Suara, Motion & Editing memproduksi klip/storyboard &rarr; berhenti di `PENDING_APPROVAL` (Owner mengonfirmasi sebelum upload via *"Setujui & Buka Kunci Publisher"*).
  - `/api/projects/[id]/publish` menolak (HTTP 403) bila status belum `APPROVED`.
- **Log Pembaruan:**
  - Upgrade tampilan HP + Laptop (kotak perintah cepat + bottom nav mobile), tata letak Kantor 3D koridor tengah dengan kursi hadap kiri/kanan & depan-belakang, 31 karyawan dengan ruang istirahat/game/pantry, serta 3 gerbang laporan Owner.
