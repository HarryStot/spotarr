import type { RefractTitle } from "../../../integrations/refract/client";
import { candidateStatusOf } from "../../shares/rules/summary";
import type { Candidate, Share } from "../../shares/types";

// Meta refuses a longer message.
const MAX_BYTES = 1000;

// Under this, the reply says how sure Spotarr is.
const SURE = 0.8;

// Refract's words, as the web UI says them. Instagram shows no bold nor color:
// an emoji is what the eye finds.
const ON_REFRACT: Record<string, string> = {
  planned: "🔖 In your list",
  in_progress: "👀 Watching",
  up_to_date: "✅ Up to date",
  completed: "✅ Watched",
  on_hold: "⏸️ On hold",
  dropped: "🚫 Dropped",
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
    return { text: "⚠️ Something went wrong with this one. Spotarr's history says why.", shown: [] };
  }
  const candidates = titles.map((title) => title.candidate);
  const [only, ...others] = titles.map((title) => describe(title, share));
  if (only === undefined) return { text: "🤷 I found no movie or TV show in this one.", shown: [] };
  if (others.length === 0) return { text: only, shown: candidates };

  // An empty line between titles.
  const heading = `🍿 ${titles.length} titles found`;
  const blocks = [only, ...others].map((block, i) => `${i + 1}. ${block}`);
  const full = [heading, ...blocks].join("\n\n");
  if (fits(full)) return { text: full, shown: candidates };

  // Too long: the best ones, and how many are missing.
  const missing = (count: number) => `…and ${count} more in Spotarr`;
  const kept = [heading];
  for (const [i, block] of blocks.entries()) {
    if (!fits([...kept, block, missing(blocks.length - i - 1)].join("\n\n"))) break;
    kept.push(block);
  }
  const shown = candidates.slice(0, kept.length - 1);
  return { text: [...kept, missing(blocks.length - shown.length)].join("\n\n"), shown };
}

// "🎬 The Holiday (2006)", then "▶️ Netflix · 🔖 In your list" on its own line.
function describe({ candidate, platforms, refractStatus }: ReplyTitle, share: Share): string {
  const { type, title, year, confidence } = candidate;
  const name = `${type === "TV" ? "📺" : "🎬"} ${year ? `${title} (${year})` : title}`;

  const details: string[] = [];
  if (confidence !== undefined && confidence < SURE) {
    details.push(`🤔 ${Math.round(confidence * 100)}% sure`);
  }
  if (platforms.length > 0) details.push(`▶️ ${platforms.join(", ")}`);
  const { status } = candidateStatusOf(candidate, share.additions);
  if (status === "ALREADY_PRESENT") details.push("🏠 In your library");
  if (status === "REQUESTED") details.push("⏳ Requested");
  if (refractStatus) details.push(ON_REFRACT[refractStatus] ?? "🔖 On Refract");
  return details.length > 0 ? `${name}\n${details.join(" · ")}` : name;
}

// Meta counts bytes: "é" is two.
function fits(text: string): boolean {
  return Buffer.byteLength(text) <= MAX_BYTES;
}
