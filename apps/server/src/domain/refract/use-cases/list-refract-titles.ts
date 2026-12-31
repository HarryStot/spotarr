import { type RefractTitle, refractLibrary } from "../../../integrations/refract/client";
import { refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";

// What the user already has on Refract, so that a Candidate shows as watched or
// on the list. Asked live: it changes there, and Refract does not tell Spotarr.
export async function listRefractTitles(settings: SettingsRepository): Promise<RefractTitle[]> {
  const config = refractConfigFrom(await settings.get());
  return config ? refractLibrary(config) : [];
}
