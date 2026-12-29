import type { SettingsRepository } from "../../domain/settings/repository";
import { regenerateMcpToken } from "../../domain/settings/use-cases/regenerate-mcp-token";
import { regenerateSeerrToken } from "../../domain/settings/use-cases/regenerate-seerr-token";
import type { ShareRepository } from "../../domain/shares/repository";
import type { Rpcs } from "./types";

export function settingsRpcs(
  settings: SettingsRepository,
  shares: ShareRepository,
): Rpcs<"getSettings" | "updateSettings" | "regenerateMcpToken" | "regenerateSeerrToken"> {
  return {
    getSettings: async () => ({ settings: await settings.get() }),

    // An invalid value throws a ZodError: rpc/errors.ts answers invalid_argument.
    updateSettings: async (req) => {
      const saved = await settings.update(req.settings ?? {});
      // Another key or model has its own limit: the waiting Shares go on.
      if (req.settings?.identification) {
        await shares.resume();
        await shares.retryNow();
      }
      return { settings: saved };
    },

    regenerateMcpToken: async () => ({ mcpToken: await regenerateMcpToken(settings) }),

    regenerateSeerrToken: async () => ({ seerrToken: await regenerateSeerrToken(settings) }),
  };
}
