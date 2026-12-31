import type { RefractLibrary } from "../../refract/library";
import type { ShareRepository } from "../repository";
import { type HistoryRequest, historyPage } from "../rules/history";
import { withRefract } from "../rules/on-refract";

// What to search for, in the source, the URL, the text, the caption, the author
// and the Candidates' titles (original ones too), years, genres and keywords.
type Request = Omit<HistoryRequest, "found"> & { query?: string };

// One page of the history, newest first.
export async function listHistory(
  { query, ...request }: Request,
  { shares, refract }: { shares: ShareRepository; refract: RefractLibrary },
) {
  const found = query ? await shares.search(query) : undefined;
  const all = withRefract(await shares.all(), await refract.titlesOrNone());
  return historyPage(all, { ...request, found });
}
