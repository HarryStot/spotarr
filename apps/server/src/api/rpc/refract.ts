import { MediaType, RefractStatus } from "@spotarr/contract";
import { listRefractTitles } from "../../domain/refract/use-cases/list-refract-titles";
import type { SettingsRepository } from "../../domain/settings/repository";
import type { Rpcs } from "./types";

export function refractRpcs(settings: SettingsRepository): Rpcs<"listRefractTitles"> {
  return {
    listRefractTitles: async () => {
      const titles = await listRefractTitles(settings);
      return {
        titles: titles.map(({ tmdbId, type, status }) => ({
          tmdbId,
          type: MediaType[type],
          status: STATUSES[status] ?? RefractStatus.UNSPECIFIED,
        })),
      };
    },
  };
}

const STATUSES: Record<string, RefractStatus> = {
  planned: RefractStatus.PLANNED,
  in_progress: RefractStatus.IN_PROGRESS,
  up_to_date: RefractStatus.UP_TO_DATE,
  completed: RefractStatus.COMPLETED,
  on_hold: RefractStatus.ON_HOLD,
  dropped: RefractStatus.DROPPED,
};
