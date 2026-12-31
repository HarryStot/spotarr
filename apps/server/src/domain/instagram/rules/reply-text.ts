import type { RefractTitle } from "../../../integrations/refract/client";
import { candidateStatusOf } from "../../shares/rules/summary";
import type { Candidate, Share } from "../../shares/types";

// Meta refuses a longer message.
const MAX_BYTES = 1000;

// Under this, the reply says how sure Spotarr is.
const SURE = 0.8;

// Refract's words, as the web UI says them.
const ON_REFRACT: Record<string, string> = {
  planned: "in your list",
  in_progress: "watching",
  up_to_date: "up to date",
  completed: "watched",
  on_hold: "on hold",
  dropped: "dropped",
};

// A Candidate with what the reply says of it.
export type ReplyTitle = {
  candidate: Candidate;
  // Where it can be watched: "Netflix".
  platforms: string[];
  refractStatus?: RefractTitle["status"];
};

// What Spotarr answers on Instagram once the Share's Identification ended, and
// the titles it shows: "add 2" is about them.
export function replyText(
  share: Share,
  titles: ReplyTitle[],
): { text: string; shown: Candidate[] } {
  if (share.identification.status === "FAILED") {
    return { text: "Something went wrong with this one. Spotarr's history says why.", shown: [] };
  }
  const candidates = titles.map((title) => title.candidate);
  const [only, ...others] = titles.map((title) => describe(title, share));
  if (only === undefined) return { text: "I found no movie or TV show in this one.", shown: [] };
  if (others.length === 0) return { text: only, shown: candidates };

  const lines = [only, ...others].map((line, i) => `${i + 1}. ${line}`);
  const full = [`${lines.length} titles:`, ...lines].join("\n");
  if (fits(full)) return { text: full, shown: candidates };

  // Too long: the best ones, and how many are missing.
  const missing = (count: number) => `…and ${count} more in Spotarr`;
  const kept = [`${lines.length} titles:`];
  for (const [i, line] of lines.entries()) {
    if (!fits([...kept, line, missing(lines.length - i - 1)].join("\n"))) break;
    kept.push(line);
  }
  const shown = candidates.slice(0, kept.length - 1);
  return { text: [...kept, missing(lines.length - shown.length)].join("\n"), shown };
}

// "The Holiday (2006) · Netflix · in your list"
function describe({ candidate, platforms, refractStatus }: ReplyTitle, share: Share): string {
  const { title, year, confidence } = candidate;
  const parts = [year ? `${title} (${year})` : title];
  if (confidence !== undefined && confidence < SURE) {
    parts.push(`${Math.round(confidence * 100)}% sure`);
  }
  if (platforms.length > 0) parts.push(platforms.join(", "));
  const { status } = candidateStatusOf(candidate, share.additions);
  if (status === "ALREADY_PRESENT") parts.push("in your library");
  if (status === "REQUESTED") parts.push("requested");
  if (refractStatus) parts.push(ON_REFRACT[refractStatus] ?? "on Refract");
  return parts.join(" · ");
}

// Meta counts bytes: "é" is two.
function fits(text: string): boolean {
  return Buffer.byteLength(text) <= MAX_BYTES;
}
