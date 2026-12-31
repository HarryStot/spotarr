import { type Candidate, RefractStatus, type RefractTitle } from "@spotarr/contract";

export const REFRACT_LABELS: Record<RefractStatus, string> = {
  [RefractStatus.UNSPECIFIED]: "On Refract",
  [RefractStatus.PLANNED]: "In your list",
  [RefractStatus.IN_PROGRESS]: "Watching",
  [RefractStatus.UP_TO_DATE]: "Up to date",
  [RefractStatus.COMPLETED]: "Watched",
  [RefractStatus.ON_HOLD]: "On hold",
  [RefractStatus.DROPPED]: "Dropped",
};

export function isWatched(status: RefractStatus | undefined): boolean {
  return status === RefractStatus.COMPLETED || status === RefractStatus.UP_TO_DATE;
}

// A movie and a TV show can share a TMDB id: the type counts too.
export function refractStatusOf(
  candidate: Pick<Candidate, "tmdbId" | "type">,
  titles: Pick<RefractTitle, "tmdbId" | "type" | "status">[],
): RefractStatus | undefined {
  return titles.find((t) => t.tmdbId === candidate.tmdbId && t.type === candidate.type)?.status;
}
