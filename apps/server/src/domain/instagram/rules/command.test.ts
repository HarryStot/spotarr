import { expect, test } from "bun:test";
import { commandOf } from "./command";

test("a command alone, with numbers, or for all", () => {
  expect(commandOf("Add")).toEqual({ verb: "add" });
  expect(commandOf(" watched! ")).toEqual({ verb: "watched" });
  expect(commandOf("add 2")).toEqual({ verb: "add", which: [2] });
  expect(commandOf("Watched 1, 3 and 10")).toEqual({ verb: "watched", which: [1, 3, 10] });
  expect(commandOf("add 1 1 & 2")).toEqual({ verb: "add", which: [1, 2] });
  expect(commandOf("ADD ALL")).toEqual({ verb: "add", which: "all" });
});

test("anything else is a title or a link to identify", () => {
  for (const text of ["", "Heat", "Added Value", "add Heat", "add2", "https://a.b/add"]) {
    expect(commandOf(text)).toBeUndefined();
  }
});
