import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../db";
import { fakeFetch } from "../../testing/fake-fetch";
import { SettingsRepository } from "../settings/repository";
import { RefractLibrary } from "./library";

afterEach(() => mock.restore());

async function libraryWith(apiKey: string) {
  const settings = new SettingsRepository(await openDatabase(":memory:"));
  await settings.update({ refract: { apiKey } });
  return new RefractLibrary(settings);
}

test("the whole library is read, page after page, movies and TV shows only", async () => {
  fakeFetch({
    "/v1/library": (url) => {
      if (url.searchParams.get("cursor") === "next") {
        const data = [
          {
            type: "show",
            ids: { refract: "b", tmdb: 95396 },
            title: "Severance",
            status: "up_to_date",
          },
        ];
        return { data, next_cursor: null, has_more: false };
      }
      const data = [
        {
          type: "movie",
          ids: { refract: "a", tmdb: 603 },
          title: "The Matrix",
          year: 1999,
          status: "completed",
        },
        { type: "game", ids: { refract: "g", tmdb: null }, title: "Hades", status: "planned" },
      ];
      return { data, next_cursor: "next", has_more: true };
    },
  });

  expect(await (await libraryWith("rfk_test")).titles()).toEqual([
    {
      refractId: "a",
      tmdbId: 603,
      type: "MOVIE",
      title: "The Matrix",
      year: 1999,
      status: "completed",
    },
    { refractId: "b", tmdbId: 95396, type: "TV", title: "Severance", status: "up_to_date" },
  ]);
});

test("Refract not set asks nothing", async () => {
  const fetch = fakeFetch({});
  expect(await (await libraryWith("")).titles()).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

test("a refused key says what to do", async () => {
  fakeFetch({ "/v1/library": 401 });
  await expect((await libraryWith("rfk_old")).titles()).rejects.toThrow("refused the key");
});

test("Refract is asked once for a minute, unless Spotarr changed something there", async () => {
  const fetch = fakeFetch({ "/v1/library": { data: [], next_cursor: null, has_more: false } });
  const library = await libraryWith("rfk_test");
  await Promise.all([library.titles(), library.titles()]);
  await library.titles();
  expect(fetch).toHaveBeenCalledTimes(1);
  library.forget();
  await library.titles();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("the history gets no title while Refract fails", async () => {
  fakeFetch({ "/v1/library": 503 });
  expect(await (await libraryWith("rfk_test")).titlesOrNone()).toEqual([]);
});

test("the history does not wait for a Refract that hangs", async () => {
  const fetch = fakeFetch({});
  fetch.mockImplementation((() => new Promise(() => {})) as unknown as typeof globalThis.fetch);
  expect(await (await libraryWith("rfk_test")).titlesOrNone()).toEqual([]);
});
