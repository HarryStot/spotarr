import { expect, test } from "bun:test";
import { create } from "@bufbuild/protobuf";
import { RefractSortTitleSchema } from "@spotarr/contract";
import { countKept, groupsByList } from "./refract-sort";

const titles = [
  { refractId: "a", title: "Elf", lists: ["XMas", "Comedy"] },
  { refractId: "b", title: "Barbie", lists: ["Comedy"] },
  { refractId: "c", title: "Unknown", lists: [] },
].map((title) => create(RefractSortTitleSchema, title));

test("a title shows in each of its lists, the biggest list first", () => {
  const groups = groupsByList(titles).map(({ list, titles }) => [list, titles.map((t) => t.title)]);
  expect(groups).toEqual([
    ["Comedy", ["Elf", "Barbie"]],
    ["XMas", ["Elf"]],
  ]);
});

test("a title counts while one of its lists is kept", () => {
  expect(countKept(titles, [], [])).toBe(2);
  expect(countKept(titles, ["Comedy"], [])).toBe(1);
  expect(countKept(titles, [], ["a"])).toBe(1);
});
