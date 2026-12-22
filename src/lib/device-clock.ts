export interface DeviceClockInfo {
  timeText: string; // e.g. "11:57:21"
  shortTimeText: string; // e.g. "11:57"
  dateText: string; // e.g. "Selasa, 22 Des 2026"
  zoneCode: string; // e.g. "WIB", "WITA", "WIT", or "GMT+7"
  zoneFull: string; // e.g. "Waktu Indonesia Barat (WIB)"
  timeZoneId: string; // e.g. "Asia/Jakarta"
  hours24: number;
  minutes: number;
  seconds: number;
}

export function resolveDeviceZoneLabels(timeZoneId: string, now = new Date()): {
  code: string;
  full: string;
} {
  const tzLower = timeZoneId.toLowerCase();
  // Sumatra (Medan), Jawa, Kalbar/Kalteng share WIB (UTC+7)
  if (
    tzLower === "asia/jakarta" ||
    tzLower === "asia/pontianak" ||
    tzLower.includes("sumatra") ||
    tzLower.includes("medan")
  ) {
    return { code: "WIB", full: "Waktu Indonesia Barat (WIB)" };
  }
  if (tzLower === "asia/makassar" || tzLower === "asia/ujung_pandang") {
    return { code: "WITA", full: "Waktu Indonesia Tengah (WITA)" };
  }
  if (tzLower === "asia/jayapura") {
    return { code: "WIT", full: "Waktu Indonesia Timur (WIT)" };
  }

  // Generic device offset check for any other timezone
  const offsetMin = -now.getTimezoneOffset();
  if (offsetMin === 420 && tzLower.startsWith("asia/")) {
    return { code: "WIB", full: `Waktu Indonesia Barat (${timeZoneId})` };
  }
  if (offsetMin === 480 && tzLower.startsWith("asia/")) {
    return { code: "WITA", full: `Waktu Indonesia Tengah (${timeZoneId})` };
  }
  if (offsetMin === 540 && tzLower.startsWith("asia/")) {
    return { code: "WIT", full: `Waktu Indonesia Timur (${timeZoneId})` };
  }

  const sign = offsetMin >= 0 ? "+" : "-";
  const absMin = Math.abs(offsetMin);
  const h = Math.floor(absMin / 60);
  const m = absMin % 60;
  const gmt = m > 0 ? `UTC${sign}${h}:${String(m).padStart(2, "0")}` : `UTC${sign}${h}`;
  return { code: gmt, full: `${timeZoneId} (${gmt})` };
}

export function getDeviceClockInfo(now = new Date()): DeviceClockInfo {
  const timeZoneId =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
  const hours24 = now.getHours();
  const minutes = now.getMinutes();
  const seconds = now.getSeconds();

  const hh = String(hours24).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");

  const dateText = new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: timeZoneId,
  }).format(now);

  const zone = resolveDeviceZoneLabels(timeZoneId, now);

  return {
    timeText: `${hh}:${mm}:${ss}`,
    shortTimeText: `${hh}:${mm}`,
    dateText,
    zoneCode: zone.code,
    zoneFull: zone.full,
    timeZoneId,
    hours24,
    minutes,
    seconds,
  };
}
