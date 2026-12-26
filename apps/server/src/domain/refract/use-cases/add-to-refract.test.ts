import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { RuleRepository } from "../../auto-add/repository";
import { endIdentification } from "../../identification/use-cases/end-identification";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../../shares/repository";
import { addToRefract } from "./add-to-refract";

afterEach(() => mock.restore());

// Refract's answers, as its documentation gives them.
const severance = {
  data: [
    {
      type: "show",
      ids: { refract: "8b0e5c1a-4f2d", tmdb: 95396, imdb: "tt11280740", tvdb: 371980 },
      title: "Severance",
      year: 2022,
    },
  ],
};
const show = { tmdbId: 95396, type: "TV" as const };

// A finished Share with one TV show and one movie; Refract set unless told otherwise.
async function share(apiKey = "rfk_test") {
  const db = await openDatabase(":memory:");
  const deps = { shares: new ShareRepository(db), settings: new SettingsRepository(db) };
  await deps.settings.update({ refract: { apiKey } });
  const id = await deps.shares.create(
    { url: "https://www.instagram.com/reel/y/" },
    "instagram.com",
  );
  await deps.shares.finish(
    id,
    {
      status: "READY",
      extractors: ["video"],
      clues: {},
      candidates: [
        { ...show, title: "Severance", confidence: 0.9, libraryState: "ABSENT" },
        { tmdbId: 1, type: "MOVIE", title: "Heat", confidence: 0.4, libraryState: "ABSENT" },
      ],
    },
    10,
  );
  return { id, deps, rules: new RuleRepository(db) };
}

test("a title goes on Refract's watchlist by Refract's own id, with the key", async () => {
  const { id, deps } = await share();
  const types: (string | null)[] = [];
  const fetch = fakeFetch({
    "/v1/search/tmdb/95396": (url) => {
      types.push(url.searchParams.get("type"));
      return severance;
    },
    "/v1/watchlist/8b0e5c1a-4f2d": {},
  });

  await addToRefract(id, show, deps);

  expect(types).toEqual(["show"]);
  const [, put] = fetch.mock.calls[1] ?? [];
  expect(put?.method).toBe("PUT");
  expect(new Headers(put?.headers).get("Authorization")).toBe("Bearer rfk_test");
});

test("a title Refract already tracks is no error: it keeps its status there", async () => {
  const { id, deps } = await share();
  const fetch = fakeFetch({ "/v1/search/tmdb/95396": severance });
  const answers = [
    Response.json(severance),
    Response.json({ status: 409, code: "IN_LIBRARY" }, { status: 409 }),
  ];
  fetch.mockImplementation((async () => answers.shift()) as unknown as typeof globalThis.fetch);
  await addToRefract(id, show, deps);
  expect(answers).toHaveLength(0);
});

test("a refusal says what to do", async () => {
  const { id, deps } = await share();
  fakeFetch({ "/v1/search/tmdb/95396": 401 });
  await expect(addToRefract(id, show, deps)).rejects.toThrow("refused the key");
  mock.restore();
  fakeFetch({ "/v1/search/tmdb/95396": 403 });
  await expect(addToRefract(id, show, deps)).rejects.toThrow("library:write");
  mock.restore();
  fakeFetch({ "/v1/search/tmdb/95396": { data: [] } });
  await expect(addToRefract(id, show, deps)).rejects.toThrow("does not know");
});

test("a title not in the Share, or Refract not set, is refused before calling Refract", async () => {
  const fetch = fakeFetch({});
  const { id, deps } = await share();
  await expect(addToRefract(id, { tmdbId: 7, type: "TV" }, deps)).rejects.toThrow("no candidate");
  const off = await share("");
  await expect(addToRefract(off.id, show, off.deps)).rejects.toThrow("not set");
  expect(fetch).not.toHaveBeenCalled();
});

test("a Rule sends what it is sure of on its own, without Seerr", async () => {
  const { id, deps, rules } = await share();
  await rules.save("", {
    name: "All to Refract",
    enabled: true,
    action: "REFRACT_WATCHLIST",
    minConfidence: 80,
  });
  const fetch = fakeFetch({
    "/v1/search/tmdb/95396": severance,
    "/v1/watchlist/8b0e5c1a-4f2d": {},
  });

  await endIdentification(id, { ...deps, rules });

  expect(fetch).toHaveBeenCalledTimes(2);
  expect((await deps.shares.get(id))?.additions).toEqual([]);
});

test("Refract failing never fails the Share", async () => {
  const { id, deps, rules } = await share();
  await rules.save("", { name: "All", enabled: true, action: "REFRACT_WATCHLIST" });
  fakeFetch({ "/v1/search/tmdb/95396": 503, "/v1/search/tmdb/1": 503 });
  await endIdentification(id, { ...deps, rules });
  expect((await deps.shares.get(id))?.summary).toBe("TO_CHOOSE");
});
