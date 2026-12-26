import { expect, test } from "bun:test";
import { safeNext, shareInputOf } from "./shared";

const reel = "https://www.instagram.com/reel/DdmFkS8I7ta/?igsh=abc";

test("the link is found wherever the app put it", () => {
  expect(shareInputOf({ url: reel })).toEqual({ url: reel });
  expect(shareInputOf({ text: reel })).toEqual({ url: reel });
  expect(shareInputOf({ title: "Reel", text: `Regarde ça ! ${reel}` })).toEqual({ url: reel });
  expect(shareInputOf({ title: reel, text: "" })).toEqual({ url: reel });
});

test("punctuation after the link is left out", () => {
  expect(shareInputOf({ text: "Vu ici (https://vm.tiktok.com/ZM1/)." })).toEqual({
    url: "https://vm.tiktok.com/ZM1/",
  });
});

test("without a link, the text itself is shared", () => {
  expect(shareInputOf({ text: " Interstellar (2014) " })).toEqual({ text: "Interstellar (2014)" });
});

test("nothing shared gives nothing", () => {
  expect(shareInputOf({})).toBeUndefined();
  expect(shareInputOf({ text: "  " })).toBeUndefined();
});

test("after the sign-in, only a page of Spotarr is opened", () => {
  expect(safeNext("/share?text=x")).toBe("/share?text=x");
  for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "share", 1]) {
    expect(safeNext(next)).toBeUndefined();
  }
});
