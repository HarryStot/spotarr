import { expect, test } from "bun:test";
import { buttonsFor } from "./buttons";
import { commandOf } from "./command";

test("one title needs no number", () => {
  expect(buttonsFor([undefined])).toEqual(["Add", "Watched"]);
  expect(buttonsFor(["planned"])).toEqual(["Watched"]);
  expect(buttonsFor(["completed"])).toEqual([]);
});

test("several titles offer only what is left to change", () => {
  expect(buttonsFor([undefined, "planned", "up_to_date", undefined])).toEqual([
    "Add 1",
    "Add 4",
    "Add all",
    "Watched 1",
    "Watched 2",
    "Watched 4",
  ]);
  expect(buttonsFor([])).toEqual([]);
});

test("at most 13 buttons, each one a command", () => {
  const buttons = buttonsFor(Array.from({ length: 10 }, () => undefined));
  expect(buttons).toHaveLength(13);
  expect(buttons.every((button) => commandOf(button) !== undefined)).toBe(true);
});
