import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { SettingsRepository } from "../../settings/repository";
import { listRefractTitles } from "./list-refract-titles";

afterEach(() => mock.restore());

async function settingsWith(apiKey: string) {
  const settings = new SettingsRepository(await openDatabase(":memory:"));
  await settings.update({ refract: { apiKey } });
  return settings;
}

test("the whole library is read, page after page, movies and TV shows only", async () => {
  fakeFetch({
    "/v1/library": (url) => {
      if (url.searchParams.get("cursor") === "next") {
        const data = [{ type: "show", ids: { tmdb: 95396 }, status: "up_to_date" }];
        return { data, next_cursor: null, has_more: false };
      }
      const data = [
        { type: "movie", ids: { tmdb: 603 }, status: "completed" },
        { type: "game", ids: { tmdb: null }, status: "planned" },
      ];
      return { data, next_cursor: "next", has_more: true };
    },
  });

  expect(await listRefractTitles(await settingsWith("rfk_test"))).toEqual([
    { tmdbId: 603, type: "MOVIE", status: "completed" },
    { tmdbId: 95396, type: "TV", status: "up_to_date" },
  ]);
});

test("Refract not set asks nothing", async () => {
  const fetch = fakeFetch({});
  expect(await listRefractTitles(await settingsWith(""))).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
});

test("a refused key says what to do", async () => {
  fakeFetch({ "/v1/library": 401 });
  await expect(listRefractTitles(await settingsWith("rfk_old"))).rejects.toThrow("refused the key");
});
