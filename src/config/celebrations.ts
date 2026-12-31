export const NEW_YEAR_2027_CONFIG = {
  // "auto" -> active only from Dec 30, 2026 through Jan 1, 2027 (23:59:59 IST)
  // Set NEXT_PUBLIC_NY2027_ENABLED="false" to force off or "true" to force on anytime.
  mode: (process.env.NEXT_PUBLIC_NY2027_ENABLED || "auto").toLowerCase(),
  startIso: "2026-12-30T00:00:00+05:30",
  endIso: "2027-01-01T23:59:59+05:30",
} as const;

export function isNewYear2027Active(now: Date = new Date()): boolean {
  if (
    NEW_YEAR_2027_CONFIG.mode === "false" ||
    NEW_YEAR_2027_CONFIG.mode === "0"
  ) {
    return false;
  }
  if (
    NEW_YEAR_2027_CONFIG.mode === "true" ||
    NEW_YEAR_2027_CONFIG.mode === "1"
  ) {
    return true;
  }
  const ts = now.getTime();
  return (
    ts >= new Date(NEW_YEAR_2027_CONFIG.startIso).getTime() &&
    ts <= new Date(NEW_YEAR_2027_CONFIG.endIso).getTime()
  );
}
