import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agen AI Bg Dyan",
  description:
    "Agen AI Bg Dyan — Kantor 3D interaktif 3 lantai (31 karyawan AI) untuk produksi konten TikTok dengan Gemini Multimodal, Ruang CEO Privasi, dan persetujuan mutlak Owner.",
  icons: {
    icon: [{ url: "/logo-agen.jpg", type: "image/jpeg" }],
    shortcut: [{ url: "/logo-agen.jpg", type: "image/jpeg" }],
    apple: [{ url: "/logo-agen.jpg", type: "image/jpeg" }],
  },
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
