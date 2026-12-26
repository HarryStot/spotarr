import { timestampDate } from "@bufbuild/protobuf/wkt";
import type { Share } from "@spotarr/contract";

// "Sun 09:05", when a Share waits for the end of the LLM's limit; else undefined.
export function waitingUntil(share: Share): string | undefined {
  const until = share.identification?.waitingUntil;
  if (!until) return undefined;
  return timestampDate(until).toLocaleString([], {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// How often to ask again for a Share being identified: rarely while it waits.
export function refreshEvery(share: Share): number {
  return share.identification?.waitingUntil ? 60_000 : 2000;
}
