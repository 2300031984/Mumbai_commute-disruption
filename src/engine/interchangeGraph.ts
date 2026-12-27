export type RailCorridor = "Central" | "Western" | "Harbour" | "Trans-Harbour";

export interface InterchangeHub {
  station: string;
  corridors: RailCorridor[];
  transferBufferMins: number;
  notes: string;
}

export const INTERCHANGE_GRAPH: InterchangeHub[] = [
  {
    station: "Dadar",
    corridors: ["Central", "Western"],
    transferBufferMins: 10,
    notes: "Foot overbridge transfer between Central & Western platforms",
  },
  {
    station: "Kurla",
    corridors: ["Central", "Harbour"],
    transferBufferMins: 9,
    notes: "Harbour elevated platform to Central main line concourse",
  },
  {
    station: "Thane",
    corridors: ["Central", "Trans-Harbour"],
    transferBufferMins: 8,
    notes: "Central fast/slow platforms to Trans-Harbour platforms 9/10",
  },
  {
    station: "Wadala Road",
    corridors: ["Harbour"],
    transferBufferMins: 8,
    notes: "Junction split for Panvel/Vashi and Andheri/Goregaon branches",
  },
  {
    station: "Sandhurst Road",
    corridors: ["Central", "Harbour"],
    transferBufferMins: 12,
    notes: "Split-level transfer between elevated Harbour & ground Central tracks",
  },
];

export function findInterchangeHub(
  fromCorridor: RailCorridor,
  toCorridor: RailCorridor
): InterchangeHub | null {
  if (fromCorridor === toCorridor) return null;

  return (
    INTERCHANGE_GRAPH.find(
      (hub) =>
        hub.corridors.includes(fromCorridor) &&
        hub.corridors.includes(toCorridor)
    ) ?? null
  );
}

export function resolveCorridorPath(
  fromCorridor: RailCorridor,
  toCorridor: RailCorridor
): { corridors: RailCorridor[]; hubs: InterchangeHub[] } {
  if (fromCorridor === toCorridor) {
    return { corridors: [fromCorridor], hubs: [] };
  }

  const directHub = findInterchangeHub(fromCorridor, toCorridor);
  if (directHub) {
    return { corridors: [fromCorridor, toCorridor], hubs: [directHub] };
  }

  // Fallback 2-hop via Central (e.g., Western -> Dadar -> Central -> Thane -> Trans-Harbour)
  if (fromCorridor !== "Central" && toCorridor !== "Central") {
    const firstHub = findInterchangeHub(fromCorridor, "Central");
    const secondHub = findInterchangeHub("Central", toCorridor);
    if (firstHub && secondHub) {
      return {
        corridors: [fromCorridor, "Central", toCorridor],
        hubs: [firstHub, secondHub],
      };
    }
  }

  return { corridors: [fromCorridor, toCorridor], hubs: [] };
}
