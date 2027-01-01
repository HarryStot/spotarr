import type { RefractSortTitle } from "@spotarr/contract";

export type SortGroup = { list: string; titles: RefractSortTitle[] };

// The titles found, list by list, the biggest first. A title can be in several.
export function groupsByList(titles: RefractSortTitle[]): SortGroup[] {
  const groups = new Map<string, RefractSortTitle[]>();
  for (const title of titles) {
    for (const list of title.lists) {
      groups.set(list, [...(groups.get(list) ?? []), title]);
    }
  }
  return [...groups]
    .map(([list, titles]) => ({ list, titles }))
    .sort((a, b) => b.titles.length - a.titles.length);
}

// How many titles would go in a list, without those left out.
export function countKept(
  titles: RefractSortTitle[],
  skippedLists: string[],
  skippedIds: string[],
): number {
  return titles.filter(
    (title) =>
      !skippedIds.includes(title.refractId) &&
      title.lists.some((list) => !skippedLists.includes(list)),
  ).length;
}
