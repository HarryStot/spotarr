import type { ShareRepository } from "../repository";
import { type HistoryRequest, historyPage } from "../rules/history";

// What to search for, in the source, the URL, the text, the caption, the author
// and the Candidates' titles (original ones too), years, genres and keywords.
type Request = Omit<HistoryRequest, "found"> & { query?: string };

// One page of the history, newest first.
export async function listHistory(
  { query, ...request }: Request,
  { shares }: { shares: ShareRepository },
) {
  const found = query ? await shares.search(query) : undefined;
  return historyPage(await shares.all(), { ...request, found });
}
