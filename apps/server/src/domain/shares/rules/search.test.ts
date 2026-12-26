import { expect, test } from "bun:test";
import { searchExpression } from "./search";

test("every word is looked for, as the start of a word", () => {
  expect(searchExpression("Dune  part")).toBe('"Dune"* "part"*');
});

test("punctuation and FTS5's operators are not part of the search", () => {
  expect(searchExpression(`l'invitation "a" -b* (c)`)).toBe('"l"* "invitation"* "a"* "b"* "c"*');
  expect(searchExpression("NOT dune")).toBe('"NOT"* "dune"*');
});

test("œ and æ are written as two letters, like in the index", () => {
  expect(searchExpression("cœur Œuvre")).toBe('"coeur"* "oeuvre"*');
});

test("nothing to look for gives no expression", () => {
  expect(searchExpression(" ?! ")).toBeUndefined();
  expect(searchExpression("")).toBeUndefined();
});
