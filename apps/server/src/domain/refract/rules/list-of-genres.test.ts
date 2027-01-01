import { expect, test } from "bun:test";
import { listOfGenres } from "./list-of-genres";

test("the most telling genre wins, whatever TMDB's order", () => {
  expect(listOfGenres(["Drama", "Comedy", "Romance"])).toBe("Romance ❤️");
  expect(listOfGenres(["Drama", "Mystery", "Sci-Fi & Fantasy"])).toBe("Sci-Fi & Fantasy 🚀");
  expect(listOfGenres(["Comedy", "Drama"])).toBe("Comedy 😂");
});

test("no list without a known genre", () => {
  expect(listOfGenres(["Western"])).toBeUndefined();
  expect(listOfGenres([])).toBeUndefined();
});
