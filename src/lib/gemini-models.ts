export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const GEMINI_MODEL_OPTIONS = [
  {
    id: "gemini-2.5-flash",
    label: "Gemini Hydrogen (gemini-2.5-flash)",
    description: "Default cepat & multimodal untuk analisis video TikTok",
  },
  {
    id: "gemini-2.5-pro",
    label: "Gemini Pro (gemini-2.5-pro)",
    description: "Penalaran mendalam untuk skrip & strategi konten kompleks",
  },
  {
    id: "gemini-2.0-flash",
    label: "Gemini 2.0 Flash (gemini-2.0-flash)",
    description: "Alternatif stabil latensi rendah",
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
