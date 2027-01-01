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
        {
          ...show,
          title: "Severance",
          confidence: 0.9,
          libraryState: "ABSENT",
          keywords: ["office", "dystopia"],
        },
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

// The user's list "Work 💼", then what is asked of Refract about lists.
function listsAnswering(changes: string[], itemStatus = 201) {
  fakeFetch({}).mockImplementation((async (input: string, init?: RequestInit) => {
    const { pathname } = new URL(input);
    if (pathname.startsWith("/v1/search")) return Response.json(severance);
    if (pathname.startsWith("/v1/watchlist")) return new Response("{}", { status: 201 });
    if (init?.method === "GET") {
      const work = { id: "l1", name: "Work 💼", is_smart: false };
      const smart = { id: "l2", name: "Dystopia", is_smart: true };
      return Response.json({ data: [smart, work], next_cursor: null, has_more: false });
    }
    changes.push([init?.method, pathname, init?.body].join(" ").trim());
    if (init?.method === "PUT") return new Response("{}", { status: itemStatus });
    expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
    return Response.json({ id: "l3", name: "Dark", is_smart: false }, { status: 201 });
  }) as unknown as typeof globalThis.fetch);
}

test("a title also goes in the lists of its keywords, created when missing", async () => {
  const { id, deps } = await share();
  await deps.settings.update({
    refractLists: {
      lists: [
        { keyword: "office", list: "work" },
        { keyword: "Dystopia", list: "Dark" },
        { keyword: "heist", list: "Heists" },
      ],
    },
  });
  const changes: string[] = [];
  listsAnswering(changes);
  expect(await addToRefract(id, show, deps)).toEqual({ added: true, lists: ["Work 💼", "Dark"] });
  expect(changes).toEqual([
    "PUT /v1/lists/l1/items/8b0e5c1a-4f2d",
    'POST /v1/lists {"name":"Dark"}',
    "PUT /v1/lists/l3/items/8b0e5c1a-4f2d",
  ]);
  // Saving the key leaves the lists as they are.
  const saved = await deps.settings.update({ refract: { apiKey: "rfk_other" } });
  expect(saved.refractLists.lists).toHaveLength(3);
});

test("a list that fails never fails the title, and one that has it is fine", async () => {
  const { id, deps } = await share();
  await deps.settings.update({ refractLists: { lists: [{ keyword: "office", list: "Work" }] } });
  listsAnswering([], 500);
  expect(await addToRefract(id, show, deps)).toEqual({ added: true, lists: [] });
  mock.restore();
  listsAnswering([], 409);
  expect(await addToRefract(id, show, deps)).toEqual({ added: true, lists: ["Work 💼"] });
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
  await expect(addToRefract(id, show, deps)).rejects.toThrow("read and write");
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
