import { retryIdentification } from "../../identification/use-cases/retry-identification";
import type { SettingsRepository } from "../../settings/repository";
import { parseInput } from "../input";
import type { ShareRepository } from "../repository";
import { isMessageFile, linkKey } from "../rules/link-key";
import type { ShareInput } from "../types";

// Records a Share, QUEUED: the queue's workers pick it up within a second.
// Returns at once with its id. Invalid input throws a ZodError. The effort of
// the settings is kept with it, so the pages can say how long it may take.
//
// A link already shared gives the Share it has: one film once in the history,
// and one Identification paid. One that failed is tried again.
export async function createShare(
  raw: ShareInput,
  shares: ShareRepository,
  settings: SettingsRepository,
): Promise<string> {
  const { input, source } = parseInput(raw);
  const known = input.url ? await findByLink(input.url, shares) : undefined;
  // A failed one whose address no longer works is no use: this one is new.
  const expired = known?.status === "FAILED" && isMessageFile(known.url);
  if (known && !expired) {
    if (known.status === "FAILED") await retryIdentification(known.id, {}, shares, settings);
    return known.id;
  }
  const { effort } = (await settings.get()).identification;
  return shares.create(input, source, effort);
}

// The newest Share of the same post, whatever the form of its link.
async function findByLink(url: string, shares: ShareRepository) {
  const key = linkKey(url);
  return (await shares.links()).find((share) => linkKey(share.url) === key);
}
