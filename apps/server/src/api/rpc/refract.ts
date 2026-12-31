import { MediaType, RefractStatus } from "@spotarr/contract";
import type { RefractLibrary } from "../../domain/refract/library";
import { listRefractListOptions } from "../../domain/refract/use-cases/list-refract-list-options";
import { markWatched } from "../../domain/refract/use-cases/mark-watched";
import type { SettingsRepository } from "../../domain/settings/repository";
import type { ShareRepository } from "../../domain/shares/repository";
import { SpotarrError } from "../../errors";
import type { Rpcs } from "./types";

export function refractRpcs(
  settings: SettingsRepository,
  refract: RefractLibrary,
  shares: ShareRepository,
): Rpcs<"listRefractTitles" | "markWatched" | "listRefractListOptions"> {
  return {
    listRefractTitles: async () => {
      const titles = await refract.titles();
      return {
        titles: titles.map(({ tmdbId, type, status }) => ({
          tmdbId,
          type: MediaType[type],
          status: STATUSES[status] ?? RefractStatus.UNSPECIFIED,
        })),
      };
    },

    markWatched: async (req) => {
      await markWatched({ tmdbId: req.tmdbId, type: mediaTypeOf(req.type) }, settings);
      refract.forget();
      return {};
    },

    listRefractListOptions: () => listRefractListOptions(shares, settings),
  };
}

function mediaTypeOf(type: MediaType): "MOVIE" | "TV" {
  if (type === MediaType.MOVIE) return "MOVIE";
  if (type === MediaType.TV) return "TV";
  throw new SpotarrError("invalid_input", "type must be MOVIE or TV");
}

const STATUSES: Record<string, RefractStatus> = {
  planned: RefractStatus.PLANNED,
  in_progress: RefractStatus.IN_PROGRESS,
  up_to_date: RefractStatus.UP_TO_DATE,
  completed: RefractStatus.COMPLETED,
  on_hold: RefractStatus.ON_HOLD,
  dropped: RefractStatus.DROPPED,
};
