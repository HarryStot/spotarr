import { type RefractTitle, refractLibrary } from "../../integrations/refract/client";
import { log } from "../../log";
import { refractConfigFrom } from "../settings/adapters";
import type { SettingsRepository } from "../settings/repository";

// The history asks every 2 s while a Share is identified: Refract is asked once a minute.
const KEPT_MS = 60_000;

// How long the history waits for Refract before showing without it.
const HISTORY_WAIT_MS = 2_000;

type Asked = { apiKey: string; at: number; titles: Promise<RefractTitle[]> };

// What the user already has on Refract, so that a Candidate shows as watched or
// on the list. Kept in memory for a minute: it changes there, and Refract does
// not tell Spotarr.
export class RefractLibrary {
  #settings: SettingsRepository;
  #asked?: Asked;

  constructor(settings: SettingsRepository) {
    this.#settings = settings;
  }

  // Empty when Refract is not set; throws when it fails.
  async titles(): Promise<RefractTitle[]> {
    const config = refractConfigFrom(await this.#settings.get());
    if (!config) return [];
    const kept = this.#asked;
    if (kept?.apiKey === config.apiKey && Date.now() - kept.at < KEPT_MS) return kept.titles;
    // The promise is kept, not its answer: pages opened together ask once.
    const titles = refractLibrary(config);
    this.#asked = { apiKey: config.apiKey, at: Date.now(), titles };
    return titles;
  }

  // For the history, which must show even while Refract fails or is slow.
  async titlesOrNone(): Promise<RefractTitle[]> {
    try {
      const tooSlow = Bun.sleep(HISTORY_WAIT_MS).then((): RefractTitle[] => []);
      return await Promise.race([this.titles(), tooSlow]);
    } catch (error) {
      log({ step: "refract", error: String(error) });
      return [];
    }
  }

  // After Spotarr changed something there: the next page asks again.
  forget(): void {
    this.#asked = undefined;
  }
}
