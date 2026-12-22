"use client";

import { useState } from "react";
import { Loader2, Sparkles, UserCog, X } from "lucide-react";
import type {
  AgentAccessory,
  AgentGender,
  AgentHairStyle,
  AgentRecord,
} from "@/types/agency";

interface CharacterEditorModalProps {
  agent: AgentRecord;
  onClose: () => void;
  onSave: (
    agentId: string,
    payload: {
      name: string;
      gender: AgentGender;
      hairStyle: AgentHairStyle;
      hasGlasses: boolean;
      hasIdCard: boolean;
      accessory: AgentAccessory;
      shirtColor: string;
    }
  ) => Promise<void>;
}

const SHIRT_SWATCHES = [
  "#0f172a",
  "#0284c7",
  "#059669",
  "#eab308",
  "#ea580c",
  "#e11d48",
  "#7c3aed",
  "#db2777",
];

const HAIR_OPTIONS: Array<{ id: AgentHairStyle; label: string }> = [
  { id: "short", label: "Pendek" },
  { id: "ponytail", label: "Diikat (Ponytail)" },
  { id: "long", label: "Tidak Diikat (Panjang)" },
  { id: "bun", label: "Cepol (Bun)" },
  { id: "hijab", label: "Hijab" },
];

const ACCESSORY_OPTIONS: Array<{ id: AgentAccessory; label: string }> = [
  { id: "none", label: "Polos" },
  { id: "headset", label: "Headset" },
  { id: "cap", label: "Topi" },
];

export function CharacterEditorModal({
  agent,
  onClose,
  onSave,
}: CharacterEditorModalProps) {
  const [name, setName] = useState(agent.name);
  const [gender, setGender] = useState<AgentGender>(agent.gender);
  const [hairStyle, setHairStyle] = useState<AgentHairStyle>(agent.hairStyle);
  const [hasGlasses, setHasGlasses] = useState(agent.hasGlasses);
  const [hasIdCard, setHasIdCard] = useState(agent.hasIdCard);
  const [accessory, setAccessory] = useState<AgentAccessory>(agent.accessory);
  const [shirtColor, setShirtColor] = useState(agent.shirtColor);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setErrorMsg("Nama karyawan minimal 2 karakter.");
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave(agent.id, {
        name: name.trim(),
        gender,
        hairStyle,
        hasGlasses,
        hasIdCard,
        accessory,
        shirtColor,
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan karakter."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="char-editor-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 text-slate-100 shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <UserCog className="h-5 w-5" />
            </div>
            <div>
              <h2 id="char-editor-title" className="text-base font-semibold">
                Kustomisasi Karakter Karyawan
              </h2>
              <p className="text-xs text-slate-400">
                {agent.role} &bull; {agent.division} (Lantai {agent.floor})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            aria-label="Tutup editor karakter"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Nama */}
          <div>
            <label
              htmlFor="char-name-input"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              Nama Karyawan
            </label>
            <input
              id="char-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {/* Jenis Kelamin */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              Jenis Kelamin
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: "male", label: "Laki-laki" },
                  { id: "female", label: "Perempuan" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGender(g.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    gender === g.id
                      ? "border-violet-500 bg-violet-500/20 text-violet-200"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:bg-slate-800"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>

          {/* Gaya Rambut */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              Gaya Rambut / Hijab
            </span>
            <div className="flex flex-wrap gap-2">
              {HAIR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setHairStyle(opt.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    hairStyle === opt.id
                      ? "border-sky-500 bg-sky-500/20 text-sky-200"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:bg-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Kacamata & ID Card */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setHasGlasses((p) => !p)}
              className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                hasGlasses
                  ? "border-emerald-500/60 bg-emerald-950/40 text-emerald-200"
                  : "border-slate-800 bg-slate-950 text-slate-400"
              }`}
            >
              <div className="font-semibold">Kacamata</div>
              <div className="mt-0.5 text-[11px] opacity-80">
                {hasGlasses ? "Dipakai" : "Tidak dipakai"}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setHasIdCard((p) => !p)}
              className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                hasIdCard
                  ? "border-emerald-500/60 bg-emerald-950/40 text-emerald-200"
                  : "border-slate-800 bg-slate-950 text-slate-400"
              }`}
            >
              <div className="font-semibold">ID Card + Lanyard</div>
              <div className="mt-0.5 text-[11px] opacity-80">
                {hasIdCard ? "Dipakai di dada" : "Tidak dipakai"}
              </div>
            </button>
          </div>

          {/* Aksesoris */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              Aksesoris Kepala
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ACCESSORY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccessory(opt.id)}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                    accessory === opt.id
                      ? "border-amber-500 bg-amber-500/20 text-amber-200"
                      : "border-slate-800 bg-slate-950 text-slate-400 hover:bg-slate-800"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Warna Baju */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-300">
              Warna Seragam / Baju
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {SHIRT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setShirtColor(hex)}
                  aria-label={`Pilih warna ${hex}`}
                  className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 ${
                    shirtColor.toLowerCase() === hex.toLowerCase()
                      ? "border-white ring-2 ring-sky-400"
                      : "border-slate-700"
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={shirtColor}
                onChange={(e) => setShirtColor(e.target.value)}
                aria-label="Pilih warna kustom"
                className="h-7 w-10 cursor-pointer rounded border border-slate-700 bg-slate-950"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              <span>Simpan Karakter ke 3D</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
