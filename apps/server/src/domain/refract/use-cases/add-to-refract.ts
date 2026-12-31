import { SpotarrError } from "../../../errors";
import { addToRefractLists, addToRefractWatchlist } from "../../../integrations/refract/client";
import { log } from "../../../log";
import { refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import type { Candidate } from "../../shares/types";
import { listsOf } from "../rules/lists-of";

// A title of a Share goes on Refract's watchlist, and in the lists chosen for its
// keywords: nothing is requested. Refract
// keeps the status of a title it already has. Spotarr keeps no trace of it, as
// with Seerr's watchlist. `added` is false when Refract already had it. Throws when Refract is not set or fails: a click
// shows why, auto add logs it.
export async function addToRefract(
  shareId: string,
  { tmdbId, type }: Pick<Candidate, "tmdbId" | "type">,
  { shares, settings }: { shares: ShareRepository; settings: SettingsRepository },
): Promise<{ added: boolean; lists: string[] }> {
  const share = await shares.get(shareId);
  if (!share) throw new SpotarrError("not_found", `no share ${shareId}`);
  const candidate = share.candidates.find((c) => c.tmdbId === tmdbId && c.type === type);
  if (!candidate) {
    throw new SpotarrError("not_found", `no candidate ${tmdbId} in share ${shareId}`);
  }
  const current = await settings.get();
  const config = refractConfigFrom(current);
  if (!config) {
    throw new SpotarrError("not_configured", "Refract's key is not set (Settings → Connections)");
  }

  const { id, added } = await addToRefractWatchlist(config, { tmdbId, type });
  log({ shareId, step: "refract", tmdbId, added });

  const names = listsOf(candidate, current.refractLists.lists);
  if (names.length === 0) return { added, lists: [] };
  // The title is added already: a list that fails is only logged.
  const lists = await addToRefractLists(config, id, names).catch((error) => {
    log({ shareId, step: "refract lists", tmdbId, error: String(error) });
    return [];
  });
  return { added, lists };
}
