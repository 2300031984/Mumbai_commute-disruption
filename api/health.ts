import type { IncomingMessage, ServerResponse } from "http";
import { getCacheState } from "./ingest";
import { formatIST } from "../src/utils/advisories";

export default function handler(_req: IncomingMessage, res: ServerResponse) {
  const state = getCacheState();
  const cacheAgeSeconds = Math.max(0, Math.floor((Date.now() - state.lastIngestMs) / 1000));

  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  res.end(
    JSON.stringify({
      status: "ok",
      cacheAgeSeconds,
      lastIngestStatus: state.lastIngestStatus,
      activeIncidentCount: state.advisories.length,
      lastIngestIST: formatIST(state.lastIngestMs),
    })
  );
}
