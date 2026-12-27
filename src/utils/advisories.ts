export type SeverityLevel = "normal" | "minor" | "major" | "critical";
export type Corridor = "central" | "western" | "harbour" | "trans-harbour" | "best";

export interface NormalizedAdvisory {
  id: string;
  corridor: Corridor;
  station: string;
  severity: SeverityLevel;
  summary: string;
  source: "rail" | "best" | "snapshot";
  updatedAtIST: string;
  updatedAtMs: number;
}

const SEVERITY_RANK: Record<SeverityLevel, number> = {
  normal: 0,
  minor: 1,
  major: 2,
  critical: 3,
};

export function formatIST(ms: number = Date.now()): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(ms));
}

export function getHighestSeverity(levels: SeverityLevel[]): SeverityLevel {
  if (!levels.length) return "normal";
  return levels.reduce((highest, current) =>
    SEVERITY_RANK[current] > SEVERITY_RANK[highest] ? current : highest
  );
}

export function normalizeText(value: string): string {
  return (value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function buildAdvisoryId(advisory: Pick<NormalizedAdvisory, "corridor" | "station" | "summary">): string {
  return `${normalizeText(advisory.corridor)}|${normalizeText(advisory.station)}|${normalizeText(advisory.summary)}`;
}

export function deduplicateAdvisories(items: NormalizedAdvisory[]): NormalizedAdvisory[] {
  const seen = new Map<string, NormalizedAdvisory>();
  for (const item of items) {
    const key = item.id || buildAdvisoryId(item);
    const existing = seen.get(key);
    if (!existing || item.updatedAtMs > existing.updatedAtMs) {
      seen.set(key, { ...item, id: key });
    }
  }
  return Array.from(seen.values());
}
