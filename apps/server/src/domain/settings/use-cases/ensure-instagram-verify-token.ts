import { newToken } from "../new-token";
import type { SettingsRepository } from "../repository";

// Creates the verify token on first start, so the Settings page has one to show.
// Never printed: it is copied from the Settings page into the Meta app.
export async function ensureInstagramVerifyToken(settings: SettingsRepository): Promise<void> {
  const { instagramVerifyToken } = (await settings.get()).access;
  if (!instagramVerifyToken) await settings.setInstagramVerifyToken(newToken());
}
