import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kantor AI 3D — Agensi Konten TikTok",
  description:
    "Kantor virtual 3D isometrik 3 lantai (19 karyawan AI) untuk produksi konten TikTok dengan Gemini Multimodal, FFmpeg, PostgreSQL Neon, dan persetujuan mutlak Human-in-the-Loop.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full bg-slate-950 font-sans text-slate-100">
        {children}
      </body>
    </html>
  );
}
