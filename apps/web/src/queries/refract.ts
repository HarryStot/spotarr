import { createQueryOptions } from "@connectrpc/connect-query";
import { type Candidate, type RefractStatus, SpotarrService } from "@spotarr/contract";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { transport } from "../lib/api";
import { refractStatusOf } from "../lib/refract";

// The user's titles on Refract. The server keeps them for a minute: asking it again is cheap.
function refractTitlesQuery() {
  return queryOptions({
    ...createQueryOptions(SpotarrService.method.listRefractTitles, {}, { transport }),
    staleTime: 5_000,
    retry: false,
  });
}

// The status on Refract of each Candidate, undefined for one that is not there.
// All undefined while Refract is off, answering or failing: the page works without it.
export function useRefractStatuses(candidates: Candidate[]): (RefractStatus | undefined)[] {
  const { data } = useQuery(refractTitlesQuery());
  const titles = data?.titles ?? [];
  return candidates.map((candidate) => refractStatusOf(candidate, titles));
}

// What to suggest when choosing a Refract list for a tag.
export function refractListOptionsQuery() {
  return queryOptions({
    ...createQueryOptions(SpotarrService.method.listRefractListOptions, {}, { transport }),
    retry: false,
  });
}
