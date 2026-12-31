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

// What Spotarr answers on Instagram once the Share's Identification ended.
export function replyText(share: Share, titles: ReplyTitle[]): string {
  if (share.identification.status === "FAILED") {
    return "Something went wrong with this one. Spotarr's history says why.";
  }
  const [only, ...others] = titles.map((title) => describe(title, share));
  if (only === undefined) return "I found no movie or TV show in this one.";
  if (others.length === 0) return only;

  const lines = [only, ...others].map((line, i) => `${i + 1}. ${line}`);
  const full = [`${lines.length} titles:`, ...lines].join("\n");
  if (fits(full)) return full;

  // Too long: the best ones, and how many are missing.
  const kept = [`${lines.length} titles:`];
  for (const [i, line] of lines.entries()) {
    const end = `…and ${lines.length - i - 1} more in Spotarr`;
    if (!fits([...kept, line, end].join("\n"))) break;
    kept.push(line);
  }
  return [...kept, `…and ${lines.length - kept.length + 1} more in Spotarr`].join("\n");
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
