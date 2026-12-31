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
  expect(replyText(share("READY"), titles, false).text).toBe(
    "The Holiday (2006) · Netflix · in your list",
  );
});

test("several titles are numbered, and a doubtful one says so", () => {
  const unsure = { ...holiday, title: "Heat", year: undefined, confidence: 0.6 };
  const requested: Candidate = { ...holiday, title: "Ronin", libraryState: "REQUESTED" };
  const titles = [holiday, unsure, requested].map((candidate) => ({ candidate, platforms: [] }));
  expect(replyText(share("READY"), titles, false).text).toBe(
    "3 titles:\n1. The Holiday (2006)\n2. Heat · 60% sure\n3. Ronin (2006) · requested",
  );
});

test("a long list keeps the best ones, within Meta's 1000 bytes", () => {
  const candidate = { ...holiday, title: "é".repeat(90) };
  const titles = Array.from({ length: 10 }, () => ({ candidate, platforms: [] }));
  const { text, shown } = replyText(share("READY"), titles, true);
  expect(shown).toHaveLength(text.match(/^\d+\. /gm)?.length ?? 0);
  expect(Buffer.byteLength(text)).toBeLessThanOrEqual(1000);
  expect(text).toStartWith("10 titles:\n1. é");
  expect(text).toContain("\n4. é");
  expect(text).toContain("\n…and 6 more in Spotarr\n\nAnswer");
});

test("nothing found and a failure are answered too", () => {
  expect(replyText(share("NO_MATCH"), [], true).text).toContain("no movie or TV show");
  expect(replyText(share("FAILED"), [], true).text).toContain("went wrong");
});

test("the reply says how to update Refract, while something is left to change", () => {
  const hint = (...statuses: (string | undefined)[]) => {
    const titles = statuses.map((refractStatus) => ({
      candidate: holiday,
      platforms: [],
      refractStatus,
    }));
    return replyText(share("READY"), titles, true).text.split("\n\n")[1];
  };
  expect(hint(undefined)).toBe('Answer "add" or "watched".');
  expect(hint("planned")).toBe('Answer "watched" once seen.');
  expect(hint("completed")).toBeUndefined();
  expect(hint(undefined, "planned")).toBe('Answer "add 1 2", "add all" or "watched 1".');
  expect(hint("planned", "planned")).toBe('Answer "watched 1" once seen.');
});
