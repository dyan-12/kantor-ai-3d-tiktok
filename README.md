# Kantor AI 3D — Agensi Konten TikTok (Human-in-the-Loop)

Aplikasi web interaktif berbasis **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Three.js (`@react-three/fiber` & `@react-three/drei`)**, **Google Gemini SDK (`@google/genai`)**, dan **PostgreSQL Neon (`drizzle-orm`)** dengan aturan mutlak **Human-in-the-Loop**: video **tidak pernah** dipublikasikan ke TikTok tanpa persetujuan manual dari Owner.

## Fitur Utama

- **Kantor 3D Interaktif 2 Lantai**:
  - **Lantai 2**: Ruang *CEO (Orchestrator)* yang mengawasi lantai produksi.
  - **Lantai 1**: 5 Meja Divisi TikTok (*Video Analyst*, *Script & Copywriter*, *Video Editor*, *QC & Approval Officer*, dan *TikTok Publisher [Terkunci]*).
  - Status karakter 3D (`IDLE`, `WORKING`, `WAITING_APPROVAL`, `DONE`) disinkronkan secara real-time dengan tabel `agents` di PostgreSQL Neon.
- **Alur Kerja Multi-Agen & Panel Persetujuan Owner**:
  1. Owner mengunggah video atau memasukkan URL video beserta target instruksi ke CEO.
  2. *Video Analyst* memindai video dengan Gemini Multimodal API dan menyimpan JSON timestamp highlight.
  3. *Script & Copywriter* menyusun hook, caption, dan hashtag TikTok.
  4. *Video Editor* menyiapkan paket instruksi pemotongan FFmpeg 9:16 (dan mengeksekusi FFmpeg lokal jika tersedia di mode dev).
  5. *QC & Approval Officer* menghentikan pipeline di status `PENDING_APPROVAL` dan menampilkan panel **"Laporan Pratinjau Siap Upload"** (`<video controls>`, editor Caption/Hashtag real-time ke Neon, tombol **"Setujui & Buka Kunci Publisher"**, serta tombol **"Minta Revisi"**).
- **Modal Pengaturan API**: Mengatur `GEMINI_API_KEY` dan model (default: *Gemini Hydrogen / `gemini-3.5-flash-lite`*) langsung dari antarmuka.

---

## 1. Persiapan Lokal & Migrasi Database Neon

1. **Salin file environment:**
   ```bash
   cp .env.example .env.local
   ```
   Isi `DATABASE_URL` dengan connection string PostgreSQL dari dashboard [Neon](https://neon.tech).

2. **Install dependensi:**
   ```bash
   npm install
   ```

3. **Migrasi Skema Database ke Neon (Drizzle ORM):**
   ```bash
   npx drizzle-kit push
   ```
   Perintah ini akan membuat tabel `agents`, `video_projects`, dan `office_memos` di database Neon Anda. Saat aplikasi dijalankan pertama kali, 6 agen kantor otomatis ter-seed secara idempoten.

4. **Jalankan mode pengembangan:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

---

## 2. Langkah Deploy ke GitHub & Vercel

1. **Push repositori ke GitHub:**
   ```bash
   git add .
   git commit -m "feat: kantor ai 3d agensi konten tiktok"
   git branch -M main
   git remote add origin https://github.com/USERNAME/kantor-ai-3d-tiktok.git
   git push -u origin main
   ```

2. **Deploy ke Vercel:**
   - Buka [Vercel Dashboard](https://vercel.com/new) dan pilih **Import Git Repository** dari GitHub.
   - Tambahkan **Environment Variables** berikut di pengaturan proyek Vercel:
     - `DATABASE_URL` — Connection string PostgreSQL Neon Anda.
     - `GEMINI_API_KEY` — (Opsional) API Key default Google Gemini. Owner juga tetap bisa mengisi API Key lewat modal **Pengaturan API** di UI.
     - `BLOB_READ_WRITE_TOKEN` — (Opsional, aktifkan Vercel Blob Storage di tab *Storage* agar upload file video langsung berjalan di produksi).
   - Klik **Deploy**. Vercel akan menjalankan `npm run build` dan menerbitkan aplikasi Anda.
