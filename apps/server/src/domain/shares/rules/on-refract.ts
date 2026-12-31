import type { Candidate, Share } from "../types";

// A Share left to choose whose every title is already on Refract has nothing
// left to choose: its Summary says so in the history.
export function withRefract(
  shares: Share[],
  titles: Pick<Candidate, "tmdbId" | "type">[],
): Share[] {
  const onRefract = new Set(titles.map(keyOf));
  return shares.map((share) => {
    if (share.summary !== "TO_CHOOSE" || share.candidates.length === 0) return share;
    if (!share.candidates.every((candidate) => onRefract.has(keyOf(candidate)))) return share;
    return { ...share, summary: "ON_REFRACT" };
  });
}

// A TMDB id names a movie and a TV show alike: the type tells them apart.
function keyOf({ type, tmdbId }: Pick<Candidate, "tmdbId" | "type">): string {
  return `${type}-${tmdbId}`;
}
