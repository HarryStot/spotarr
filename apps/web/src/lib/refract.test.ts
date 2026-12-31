import { expect, test } from "bun:test";
import { MediaType, RefractStatus } from "@spotarr/contract";
import { refractStatusOf } from "./refract";

test("a title is found by its TMDB id and its type", () => {
  const titles = [
    { tmdbId: 1, type: MediaType.TV, status: RefractStatus.PLANNED },
    { tmdbId: 1, type: MediaType.MOVIE, status: RefractStatus.COMPLETED },
  ];
  expect(refractStatusOf({ tmdbId: 1, type: MediaType.MOVIE }, titles)).toBe(
    RefractStatus.COMPLETED,
  );
  expect(refractStatusOf({ tmdbId: 2, type: MediaType.MOVIE }, titles)).toBeUndefined();
});
