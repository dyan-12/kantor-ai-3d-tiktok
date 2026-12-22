"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from "lucide-react";
import { getDeviceClockInfo, type DeviceClockInfo } from "@/lib/device-clock";

interface LoginScreenProps {
  onSuccess: (session: { role: "owner" | "guest"; username: string }) => void;
}

export function LoginScreen({ onSuccess }: LoginScreenProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingMode, setLoadingMode] = useState<"owner" | "guest" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState<DeviceClockInfo | null>(null);

  useEffect(() => {
    const sync = () => setClock(getDeviceClockInfo(new Date()));
    const raf = window.requestAnimationFrame(sync);
    const id = window.setInterval(sync, 1000);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(id);
    };
  }, []);

  async function handleOwnerLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoadingMode("owner");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "owner",
          username: username.trim(),
          password,
        }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        role?: "owner" | "guest";
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.authenticated || !data.role || !data.username) {
        throw new Error(data.error || "Username atau password salah.");
      }
      onSuccess({ role: data.role, username: data.username });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk ke aplikasi.");
    } finally {
      setLoadingMode(null);
    }
  }

  async function handleGuestLogin() {
    setError(null);
    setLoadingMode("guest");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "guest" }),
      });
      const data = (await res.json()) as {
        authenticated?: boolean;
        role?: "owner" | "guest";
        username?: string;
        error?: string;
      };
      if (!res.ok || !data.authenticated) {
        throw new Error(data.error || "Gagal masuk sebagai tamu.");
      }
      onSuccess({ role: "guest", username: data.username || "Tamu" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk sebagai tamu.");
    } finally {
      setLoadingMode(null);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#060a14] px-4 py-8 text-slate-100">
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-sky-500/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-violet-500/10 blur-3xl" />

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-800 bg-slate-950/90 p-6 shadow-2xl backdrop-blur-xl sm:p-8">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="relative h-16 w-16 overflow-hidden rounded-2xl border border-slate-700 bg-slate-200 shadow-lg">
            <Image
              src="/logo-agen.jpg"
              alt="Logo Agen AI Bg Dyan"
              fill
              sizes="64px"
              className="object-cover"
            />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-100">
            Agen AI Bg Dyan
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Kantor AI 3D &mdash; Agensi Konten TikTok (3 Lantai &bull; 31 Karyawan)
          </p>

          {clock && (
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-[11px] text-slate-300">
              <Clock className="h-3.5 w-3.5 text-sky-400" />
              <span className="font-mono font-semibold text-sky-300">
                {clock.timeText} {clock.zoneCode}
              </span>
              <span className="text-slate-500">&bull;</span>
              <span>{clock.dateText}</span>
            </div>
          )}
        </div>

        {/* Error Box */}
        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Owner Login Form */}
        <form onSubmit={handleOwnerLogin} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-username"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Username Owner
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="login-username"
                name="username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Masukkan username..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password..."
                className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loadingMode !== null}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-sky-900/30 transition-colors hover:bg-sky-500 disabled:opacity-50"
          >
            {loadingMode === "owner" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            <span>Masuk sebagai Owner</span>
          </button>
        </form>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-800" />
          <span className="text-[11px] text-slate-500">atau lihat kantor 3D</span>
          <div className="h-px flex-1 bg-slate-800" />
        </div>

        {/* Guest Mode Button */}
        <button
          type="button"
          onClick={() => void handleGuestLogin()}
          disabled={loadingMode !== null}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-amber-500/50 hover:bg-slate-800 disabled:opacity-50"
        >
          {loadingMode === "guest" ? (
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
          ) : (
            <Eye className="h-4 w-4 text-amber-400" />
          )}
          <span>Masuk sebagai Tamu (Hanya Lihat)</span>
        </button>

        <div className="mt-4 flex items-start gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 p-3 text-[11px] text-slate-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>
            Mode <strong className="text-slate-200">Tamu</strong> hanya dapat
            melihat kantor 3D &amp; aktivitas karyawan tanpa hak edit maupun
            memberi perintah.
          </span>
        </div>
      </div>
    </div>
  );
}
