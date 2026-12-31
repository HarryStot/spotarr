import { expect, test } from "bun:test";
import { buttonsFor } from "./buttons";
import { commandOf } from "./command";

test("one title needs no number", () => {
  expect(buttonsFor([undefined])).toEqual(["Add"]);
  expect(buttonsFor(["planned"])).toEqual([]);
});

test("several titles offer only those not on Refract", () => {
  expect(buttonsFor([undefined, "planned", "completed", undefined])).toEqual([
    "Add 1",
    "Add 4",
    "Add all",
  ]);
  expect(buttonsFor(["planned", undefined])).toEqual(["Add 2"]);
  expect(buttonsFor([])).toEqual([]);
});

test("at most 13 buttons, each one a command", () => {
  const buttons = buttonsFor(Array.from({ length: 20 }, () => undefined));
  expect(buttons).toHaveLength(13);
  expect(buttons.every((button) => commandOf(button) !== undefined)).toBe(true);
});
