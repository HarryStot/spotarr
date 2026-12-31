import type { Settings } from "../../settings/schema";
import type { Candidate } from "../../shares/types";

type TagList = Settings["refractLists"]["lists"][number];

// The Refract lists a title belongs in: those chosen for one of its keywords.
export function listsOf({ keywords }: Pick<Candidate, "keywords">, chosen: TagList[]): string[] {
  const own = new Set(keywords?.map((keyword) => keyword.toLowerCase()));
  const lists = chosen.filter(({ keyword }) => own.has(keyword.toLowerCase()));
  // Two keywords can share a list.
  return [...new Set(lists.map(({ list }) => list))];
}
