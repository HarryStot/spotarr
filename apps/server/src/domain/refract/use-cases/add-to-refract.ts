import { SpotarrError } from "../../../errors";
import { addToRefractWatchlist } from "../../../integrations/refract/client";
import { log } from "../../../log";
import { refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import type { Candidate } from "../../shares/types";

// A title of a Share goes on Refract's watchlist: nothing is requested. Refract
// keeps the status of a title it already has. Spotarr keeps no trace of it, as
// with Seerr's watchlist. False when Refract already had it. Throws when Refract is not set or fails: a click
// shows why, auto add logs it.
export async function addToRefract(
  shareId: string,
  { tmdbId, type }: Pick<Candidate, "tmdbId" | "type">,
  { shares, settings }: { shares: ShareRepository; settings: SettingsRepository },
): Promise<boolean> {
  const share = await shares.get(shareId);
  if (!share) throw new SpotarrError("not_found", `no share ${shareId}`);
  if (!share.candidates.some((c) => c.tmdbId === tmdbId && c.type === type)) {
    throw new SpotarrError("not_found", `no candidate ${tmdbId} in share ${shareId}`);
  }
  const config = refractConfigFrom(await settings.get());
  if (!config) {
    throw new SpotarrError("not_configured", "Refract's key is not set (Settings → Connections)");
  }

  const { added } = await addToRefractWatchlist(config, { tmdbId, type });
  log({ shareId, step: "refract", tmdbId, added });
  return added;
}
