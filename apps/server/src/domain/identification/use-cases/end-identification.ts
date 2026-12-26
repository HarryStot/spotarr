import { log } from "../../../log";
import type { RuleRepository } from "../../auto-add/repository";
import { addToRefract } from "../../refract/use-cases/add-to-refract";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import { candidatesToAutoAdd } from "../../shares/rules/candidates-to-auto-add";
import { addToLibrary } from "../../shares/use-cases/add-to-library";
import { addToSnug } from "../../snug/use-cases/add-to-snug";
import { watchTitle } from "../../watchlist/use-cases/watch-title";

type EndIdentificationDeps = {
  shares: ShareRepository;
  settings: SettingsRepository;
  rules: RuleRepository;
};

// When an Identification ends, auto add requests the Candidates its Rules
// allow, or puts them in Seerr's, Snug's or Refract's watchlist when the Rule says so.
export async function endIdentification(
  shareId: string,
  { shares, settings, rules }: EndIdentificationDeps,
): Promise<void> {
  const share = await shares.get(shareId);
  if (!share) return;

  // Auto add: only a READY Share has Candidates to request.
  if (share.identification.status !== "READY") return;
  const today = new Date().toISOString().slice(0, 10);
  const additions = candidatesToAutoAdd(share.candidates, await rules.list(), today);
  const hasSeerr = (await settings.get()).seerr.url !== "";
  for (const { candidate, rule } of additions) {
    // Without Seerr, a Rule for Seerr has nowhere to add: it does nothing,
    // rather than a failed Addition on every Share.
    const needsSeerr = rule.action === "SEERR_REQUEST" || rule.action === "SEERR_WATCHLIST";
    if (needsSeerr && !hasSeerr) continue;
    if (rule.action === "SEERR_WATCHLIST") {
      await watchTitle(share.id, candidate, rule.name, settings);
      continue;
    }
    if (rule.action === "SNUG_WATCHLIST" || rule.action === "REFRACT_WATCHLIST") {
      // Like Seerr's watchlist: a failure is logged and never fails the Share.
      const [step, add] =
        rule.action === "SNUG_WATCHLIST"
          ? (["snug", addToSnug] as const)
          : (["refract", addToRefract] as const);
      await add(share.id, candidate, { shares, settings }).catch((error) =>
        log({
          shareId: share.id,
          step,
          tmdbId: candidate.tmdbId,
          rule: rule.name,
          error: String(error),
        }),
      );
      continue;
    }
    const request = {
      tmdbId: candidate.tmdbId,
      type: candidate.type,
      automatic: true,
      rule: rule.name,
    };
    await addToLibrary(share.id, request, { shares, settings });
  }
}
