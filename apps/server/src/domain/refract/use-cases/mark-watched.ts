import { SpotarrError } from "../../../errors";
import { markWatchedOnRefract } from "../../../integrations/refract/client";
import { log } from "../../../log";
import { refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { Candidate } from "../../shares/types";

// The user has seen this title: Refract records it, whether it was on the list or not.
export async function markWatched(
  title: Pick<Candidate, "tmdbId" | "type">,
  settings: SettingsRepository,
): Promise<void> {
  const config = refractConfigFrom(await settings.get());
  if (!config) {
    throw new SpotarrError("not_configured", "Refract's key is not set (Settings → Connections)");
  }
  await markWatchedOnRefract(config, title);
  log({ step: "refract", tmdbId: title.tmdbId, watched: true });
}
