import type { InstagramConfig } from "../../integrations/instagram/client";
import { Jellyfin } from "../../integrations/jellyfin/client";
import type { LlmConfig } from "../../integrations/llm/client";
import type { RefractConfig } from "../../integrations/refract/client";
import { Seerr } from "../../integrations/seerr/client";
import type { SnugConfig } from "../../integrations/snug/client";
import { Tmdb } from "../../integrations/tmdb/client";
import type { Settings } from "./schema";

// The one place that turns the Settings into what each integration takes:
// integrations get plain config, never the Settings.

export function tmdbFrom({ identification }: Settings): Tmdb {
  return new Tmdb({
    token: identification.tmdbToken,
    language: identification.language,
    titleLanguage: identification.titleLanguage,
  });
}

export function seerrFrom({ seerr }: Settings): Seerr {
  return new Seerr({ url: seerr.url, apiKey: seerr.apiKey, requestUserId: seerr.requestUserId });
}

export function jellyfinFrom({ jellyfin }: Settings): Jellyfin {
  return new Jellyfin({ url: jellyfin.url, apiKey: jellyfin.apiKey });
}

// Undefined while Snug's Watchlist URL is empty: Snug is off.
export function snugConfigFrom({ snug }: Settings): SnugConfig | undefined {
  return snug.watchlistUrl ? { watchlistUrl: snug.watchlistUrl } : undefined;
}

// Undefined while Refract's key is empty: Refract is off.
export function refractConfigFrom({ refract }: Settings): RefractConfig | undefined {
  return refract.apiKey ? { apiKey: refract.apiKey } : undefined;
}

// Undefined until both the token and the sender are set: Instagram is off.
export function instagramConfigFrom({ instagram }: Settings): InstagramConfig | undefined {
  return instagram.token && instagram.sender ? { token: instagram.token } : undefined;
}

export function llmConfigFrom({ identification }: Settings): LlmConfig {
  return {
    apiUrl: identification.llmApiUrl,
    apiKey: identification.llmApiKey,
    model: identification.model,
    effort: identification.effort,
  };
}

// The country whose streaming catalogues count: the one chosen, else the TMDB
// language's ("fr-FR" → "FR").
export function countryFrom({ streaming, identification }: Settings): string {
  return streaming.country || identification.language.slice(3);
}
