import { refractLists } from "../../../integrations/refract/client";
import { log } from "../../../log";
import { refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import { listKeywords } from "../../shares/use-cases/list-keywords";

// What the settings suggest when choosing a list for a keyword: the history's
// keywords, and the lists the user has on Refract. No list while Refract fails:
// its name can still be typed.
export async function listRefractListOptions(
  shares: ShareRepository,
  settings: SettingsRepository,
): Promise<{ keywords: { keyword: string; count: number }[]; lists: string[] }> {
  const keywords = await listKeywords({ shares });
  const config = refractConfigFrom(await settings.get());
  if (!config) return { keywords, lists: [] };
  const lists = await refractLists(config).catch((error) => {
    log({ step: "refract", error: String(error) });
    return [];
  });
  return { keywords, lists: lists.map((list) => list.name) };
}
