import { expect, test } from "bun:test";
import type { Candidate, Share } from "../../shares/types";
import { replyText } from "./reply-text";

const holiday: Candidate = {
  tmdbId: 1581,
  type: "MOVIE",
  title: "The Holiday",
  year: 2006,
  confidence: 1,
  libraryState: "ABSENT",
};

function share(status: Share["identification"]["status"], candidates: Candidate[] = []): Share {
  return {
    id: "shr_1",
    createdAt: "2026-12-31T10:00:00.000Z",
    input: { hasImage: false },
    source: "instagram.com",
    identification: { status, extractors: [], clues: {} },
    candidates,
    additions: [],
    frames: [],
    summary: "TO_CHOOSE",
  };
}

test("one title says where to watch it and where it stands", () => {
  const titles = [{ candidate: holiday, platforms: ["Netflix"], refractStatus: "planned" }];
  expect(replyText(share("READY"), titles).text).toBe(
    "🎬 The Holiday (2006)\n▶️ Netflix · 🔖 In your list",
  );
});

test("several titles are numbered, and a doubtful one says so", () => {
  const unsure: Candidate = {
    ...holiday,
    type: "TV",
    title: "Heat",
    year: undefined,
    confidence: 0.6,
  };
  const requested: Candidate = { ...holiday, title: "Ronin", libraryState: "REQUESTED" };
  const titles = [holiday, unsure, requested].map((candidate) => ({ candidate, platforms: [] }));
  expect(replyText(share("READY"), titles).text).toBe(
    "🍿 3 titles found\n\n1. 🎬 The Holiday (2006)\n\n2. 📺 Heat\n🤔 60% sure\n\n3. 🎬 Ronin (2006)\n⏳ Requested",
  );
});

test("a long list keeps the best ones, within Meta's 1000 bytes", () => {
  const candidate = { ...holiday, title: "é".repeat(90) };
  const titles = Array.from({ length: 10 }, () => ({ candidate, platforms: [] }));
  const { text, shown } = replyText(share("READY"), titles);
  expect(shown).toHaveLength(text.match(/^\d+\. /gm)?.length ?? 0);
  expect(Buffer.byteLength(text)).toBeLessThanOrEqual(1000);
  expect(text).toStartWith("🍿 10 titles found\n\n1. 🎬 é");
  expect(text).toContain("\n4. 🎬 é");
  expect(text).toEndWith("\n…and 6 more in ClipCue");
});

test("nothing found and a failure are answered too", () => {
  expect(replyText(share("NO_MATCH"), []).text).toContain("no movie or TV show");
  expect(replyText(share("FAILED"), []).text).toContain("went wrong");
});
