import { expect, test } from "bun:test";
import { listsOf } from "./lists-of";

const chosen = [
  { keyword: "christmas", list: "XMas" },
  { keyword: "Christmas party", list: "XMas" },
  { keyword: "romcom", list: "Romcom" },
];

test("a title goes in the list of each of its chosen keywords, once", () => {
  expect(listsOf({ keywords: ["christmas", "christmas party", "snow"] }, chosen)).toEqual(["XMas"]);
  expect(listsOf({ keywords: ["romcom", "christmas"] }, chosen)).toEqual(["XMas", "Romcom"]);
});

test("a keyword must be the same, not only alike; none gives no list", () => {
  expect(listsOf({ keywords: ["christmastime"] }, chosen)).toEqual([]);
  expect(listsOf({}, chosen)).toEqual([]);
});
