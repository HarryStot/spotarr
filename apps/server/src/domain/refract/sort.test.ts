import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../db";
import { fakeFetch } from "../../testing/fake-fetch";
import { SettingsRepository } from "../settings/repository";
import { until } from "../shares/test-helpers";
import { RefractSort } from "./sort";

afterEach(() => mock.restore());

const KEYWORDS: Record<string, string[]> = { "1": ["christmas"], "2": [], "3": [] };
const GENRES: Record<string, string[]> = { "2": ["Comedy", "Romance"], "3": ["Western"] };

function page(data: unknown[]) {
  return Response.json({ data, next_cursor: null, has_more: false });
}

function movie(id: number, title: string) {
  return { type: "movie", ids: { refract: `r${id}`, tmdb: id }, title, status: "planned" };
}

// A Refract with four movies, the last one in the list "XMas 🎄" already, and
// the TMDB that knows them. Gives the changes Refract was asked for.
function refractAndTmdb({ refusals = 0 } = {}) {
  const sent: string[] = [];
  const answer = (url: URL, init?: RequestInit): Response => {
    const { pathname } = url;
    if (url.hostname === "api.themoviedb.org") {
      const id = pathname.split("/")[3] ?? "";
      if (pathname.endsWith("/keywords")) {
        return Response.json({ keywords: KEYWORDS[id]?.map((name) => ({ name })) });
      }
      const genres = GENRES[id]?.map((name) => ({ name }));
      return Response.json({ id: Number(id), title: "A movie", genres });
    }
    if (init?.method !== "GET") {
      if (refusals-- > 0) return new Response("{}", { status: 429 });
      sent.push(`${init?.method} ${pathname}`);
      if (pathname !== "/v1/lists") return new Response("{}", { status: 201 });
      const { name } = JSON.parse(String(init?.body));
      return Response.json({ id: "new", name, is_smart: false });
    }
    if (pathname === "/v1/library") {
      return page([movie(1, "Elf"), movie(2, "Penelope"), movie(3, "Shane"), movie(4, "Scrooged")]);
    }
    if (pathname === "/v1/lists") return page([{ id: "xmas", name: "XMas 🎄", is_smart: false }]);
    return page([{ ids: { refract: "r4" } }]);
  };
  fakeFetch({}).mockImplementation((async (input: string | URL | Request, init?: RequestInit) =>
    answer(new URL(input instanceof Request ? input.url : String(input)), init)) as typeof fetch);
  return sent;
}

async function sortWith(apiKey = "rfk_test") {
  const settings = new SettingsRepository(await openDatabase(":memory:"));
  await settings.update({
    refract: { apiKey },
    identification: { tmdbToken: "token" },
    refractLists: { lists: [{ keyword: "christmas", list: "xmas" }] },
  });
  return new RefractSort(settings, () => 0);
}

function untilStep(sort: RefractSort, step: "READY" | "DONE" | "FAILED") {
  return until(async () => sort.progress().step === step);
}

test("finds lists by keyword, then by genre, for the titles in none, and changes nothing", async () => {
  const sent = refractAndTmdb();
  const sort = await sortWith();
  await sort.prepare();
  await untilStep(sort, "READY");
  const { titles, alreadySorted } = sort.progress();
  expect(titles.map(({ title, lists }) => [title, lists])).toEqual([
    ["Elf", ["XMas 🎄"]],
    ["Penelope", ["Romance ❤️"]],
    ["Shane", []],
  ]);
  expect(alreadySorted).toBe(1);
  expect(sent).toEqual([]);
});

test("fills the lists, creating the missing one, and waits when Refract asks to", async () => {
  const sent = refractAndTmdb({ refusals: 2 });
  const sort = await sortWith();
  await sort.prepare();
  await untilStep(sort, "READY");
  await sort.start({ lists: [], refractIds: [] });
  await expect(sort.prepare()).rejects.toThrow("already");
  await untilStep(sort, "DONE");
  expect(sent).toEqual([
    "PUT /v1/lists/xmas/items/r1",
    "POST /v1/lists",
    "PUT /v1/lists/new/items/r2",
  ]);
  expect(sort.progress()).toMatchObject({ done: 2, total: 2 });
});

test("leaves out the lists and the titles the user unticked", async () => {
  const sent = refractAndTmdb();
  const sort = await sortWith();
  await sort.prepare();
  await untilStep(sort, "READY");
  await sort.start({ lists: ["Romance ❤️"], refractIds: ["r1"] });
  await untilStep(sort, "DONE");
  expect(sent).toEqual([]);
});

test("stops after the title being sorted", async () => {
  const sent = refractAndTmdb();
  const sort = await sortWith();
  await sort.prepare();
  await untilStep(sort, "READY");
  await sort.start({ lists: [], refractIds: [] });
  sort.stop();
  await untilStep(sort, "DONE");
  expect(sent).toEqual(["PUT /v1/lists/xmas/items/r1"]);
  expect(sort.progress()).toMatchObject({ done: 1, total: 2 });
});

test("says why it failed, and refuses to start without Refract or lists found", async () => {
  fakeFetch({ "/v1/library": 401 });
  const sort = await sortWith();
  await expect(sort.start({ lists: [], refractIds: [] })).rejects.toThrow("Find the lists first");
  await sort.prepare();
  await untilStep(sort, "FAILED");
  expect(sort.progress().error).toContain("refused the key");
  await expect((await sortWith("")).prepare()).rejects.toThrow("not set");
});
