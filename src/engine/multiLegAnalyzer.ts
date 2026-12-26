import {
  resolveCorridorPath,
  type InterchangeHub,
  type RailCorridor,
} from "./interchangeGraph";

export interface TripLeg {
  legNumber: number;
  corridor: RailCorridor;
  origin: string;
  destination: string;
}

export interface MultiLegPlan {
  isMultiCorridor: boolean;
  corridors: RailCorridor[];
  legs: TripLeg[];
  transfers: InterchangeHub[];
  totalTransferBufferMins: number;
}

export function splitCrossCorridorTrip(params: {
  origin: string;
  destination: string;
  fromCorridor: RailCorridor;
  toCorridor: RailCorridor;
}): MultiLegPlan {
  const { origin, destination, fromCorridor, toCorridor } = params;
  const { corridors, hubs } = resolveCorridorPath(fromCorridor, toCorridor);

  if (corridors.length === 1 || hubs.length === 0) {
    return {
      isMultiCorridor: false,
      corridors: [fromCorridor],
      legs: [{ legNumber: 1, corridor: fromCorridor, origin, destination }],
      transfers: [],
      totalTransferBufferMins: 0,
    };
  }

  const legs: TripLeg[] = [];
  let currentOrigin = origin;

  for (let i = 0; i < corridors.length; i++) {
    const isLast = i === corridors.length - 1;
    const legDestination = isLast ? destination : hubs[i].station;
    legs.push({
      legNumber: i + 1,
      corridor: corridors[i],
      origin: currentOrigin,
      destination: legDestination,
    });
    currentOrigin = legDestination;
  }

  const totalTransferBufferMins = hubs.reduce(
    (sum, hub) => sum + hub.transferBufferMins,
    0
  );

  return {
    isMultiCorridor: true,
    corridors,
    legs,
    transfers: hubs,
    totalTransferBufferMins,
  };
}
