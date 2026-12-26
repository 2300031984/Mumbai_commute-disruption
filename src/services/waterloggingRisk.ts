import { CORRIDOR_STATIONS } from '../data/mumbaiTransitData';
import { SEVERITY_LEVELS, usableHotspots, type WaterloggingHotspot } from '../data/waterloggingHotspots';
import type { CommuteModeFilter } from '../types/commute';

export const MONSOON_BASE_DELAY_MINS = 10;
export const MAX_MULTIPLIER = 1.8;
/** Share of each additional hotspot's surcharge that counts after the worst one. */
const EXTRA_HOTSPOT_WEIGHT = 0.25;

export interface WaterloggingAssessment {
  hotspots: WaterloggingHotspot[];
  multiplier: number;
  affectsRail: boolean;
}

export function combinedMultiplier(hotspots: WaterloggingHotspot[]): number {
  const [worst = 0, ...others] = hotspots
    .map(spot => SEVERITY_LEVELS[spot.severity].multiplier - 1)
    .sort((a, b) => b - a);
  const total = 1 + worst + EXTRA_HOTSPOT_WEIGHT * others.reduce((sum, value) => sum + value, 0);
  return Math.round(Math.min(total, MAX_MULTIPLIER) * 100) / 100;
}

/** (advisory delay + monsoon base allowance) scaled by the multiplier. */
export const monsoonDelayMins = (advisoryDelayMins: number, multiplier: number): number =>
  Math.round((advisoryDelayMins + MONSOON_BASE_DELAY_MINS) * multiplier);

const indexOn = (stations: string[], name: string) =>
  stations.findIndex(station => station.toLowerCase() === name.trim().toLowerCase());

function passesThrough(line: string[], from: number, to: number, spot: WaterloggingHotspot): boolean {
  const positions = spot.stations.map(name => indexOn(line, name)).filter(i => i >= 0);
  if (!positions.length) return false;
  const low = Math.min(from, to), high = Math.max(from, to);
  const start = Math.min(...positions), end = Math.max(...positions);
  // A section must be travelled, not merely touched at one end.
  return start === end ? start >= low && start <= high : Math.max(low, start) < Math.min(high, end);
}

/**
 * Finds the hotspots that apply to a rail trip. When several lines serve both stations the rider
 * uses only one, so the riskiest line is assessed rather than adding them together.
 * BEST-only trips and trips with no single shared line have no track hotspots assessed.
 */
export function assessWaterloggingRisk(
  origin: string,
  destination: string,
  mode: CommuteModeFilter,
  hotspots?: WaterloggingHotspot[],
): WaterloggingAssessment {
  if (mode === 'BEST') return { hotspots: [], multiplier: 1, affectsRail: false };
  const usable = usableHotspots(hotspots);
  const ends = [origin, destination].map(name => name.trim().toLowerCase());
  const access = usable.filter(spot => spot.kind === 'road-access' && spot.stations.some(s => ends.includes(s.toLowerCase())));

  let track: WaterloggingHotspot[] = [];
  for (const corridor of ['Central', 'Western', 'Harbour'] as const) {
    const line = CORRIDOR_STATIONS[`${corridor} Line`] ?? [];
    const from = indexOn(line, origin), to = indexOn(line, destination);
    if (from < 0 || to < 0) continue;
    const found = usable.filter(spot => spot.kind === 'track' && spot.corridor === corridor && passesThrough(line, from, to, spot));
    if (combinedMultiplier(found) > combinedMultiplier(track)) track = found;
  }

  const all = [...track, ...access];
  return { hotspots: all, multiplier: combinedMultiplier(all), affectsRail: track.length > 0 };
}
