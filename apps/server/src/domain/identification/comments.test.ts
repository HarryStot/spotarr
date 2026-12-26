import { expect, test } from "bun:test";
import { authorsWords, commentsText } from "./comments";

const comment = (text: string, likes = 0, byAuthor = false) => ({ text, likes, byAuthor });

test("the author's comments come first, then the most liked", () => {
  const text = commentsText([
    comment("movie?", 3),
    comment("Interstellar", 40),
    comment("it's Interstellar (2014)", 1, true),
  ]);
  expect(text).toBe(
    "- (the post's author) it's Interstellar (2014)\n- (40 likes) Interstellar\n- (3 likes) movie?",
  );
});

test("comments without a word are left out; none left gives nothing", () => {
  expect(commentsText([comment("😍😍", 99), comment("Heat")])).toBe("- (0 likes) Heat");
  expect(commentsText([comment("🔥")])).toBeUndefined();
  expect(commentsText(undefined)).toBeUndefined();
});

test("many or long comments are cut, each on its own line", () => {
  const text = commentsText(Array.from({ length: 80 }, () => comment(`a\n${"b".repeat(999)}`)));
  const lines = text?.split("\n") ?? [];
  expect(lines).toHaveLength(30);
  expect(lines[0]?.length).toBeLessThan(230);
});

test("the author's words are told apart", () => {
  expect(authorsWords([comment("no"), comment("Movie: Heat", 0, true)])).toBe("Movie: Heat");
});
