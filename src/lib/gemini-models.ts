export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export const GEMINI_MODEL_OPTIONS = [
  {
    id: "gemini-3.5-flash-lite",
    label: "Gemini Hydrogen (gemini-3.5-flash-lite)",
    description: "Default cepat & multimodal aktif untuk analisis video TikTok",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini Pro (gemini-2.5-pro)",
    description: "Penalaran mendalam untuk skrip & strategi konten kompleks",
  },
  {
    id: "gemini-2.5-flash",
    label: "Gemini 2.5 Flash (Legacy)",
    description: "Model generasi sebelumnya (khusus akun lama)",
  },
];

export function resolveGeminiModel(requestedModel?: string | null): string {
  const cleaned = requestedModel?.trim();
  if (!cleaned) return DEFAULT_GEMINI_MODEL;
  if (
    cleaned.toLowerCase() === "gemini hydrogen" ||
    cleaned.toLowerCase() === "hydrogen"
  ) {
    return DEFAULT_GEMINI_MODEL;
  }
  return cleaned;
}
