import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { SettingsRepository } from "../../settings/repository";
import { markWatched } from "./mark-watched";

afterEach(() => mock.restore());

async function settingsWith(apiKey: string) {
  const settings = new SettingsRepository(await openDatabase(":memory:"));
  await settings.update({ refract: { apiKey } });
  return settings;
}

// Refract finds the title, then gives these answers to each change of status.
function refractAnswering(...answers: Response[]) {
  const sent: unknown[] = [];
  const fetch = fakeFetch({});
  fetch.mockImplementation((async (url: string, init?: RequestInit) => {
    if (init?.method === "GET") return Response.json({ data: [{ ids: { refract: "abc" } }] });
    sent.push([init?.method, new URL(url).pathname, JSON.parse(String(init?.body))]);
    return answers.shift();
  }) as unknown as typeof globalThis.fetch);
  return sent;
}

test("a movie is completed on Refract", async () => {
  const sent = refractAnswering(new Response("{}", { status: 201 }));
  await markWatched({ tmdbId: 603, type: "MOVIE" }, await settingsWith("rfk_test"));
  expect(sent).toEqual([["PUT", "/v1/library/abc", { status: "completed" }]]);
});

test("a TV show with episodes to come is up to date instead", async () => {
  const sent = refractAnswering(
    Response.json({ code: "WRITE_REFUSED" }, { status: 422 }),
    new Response("{}"),
  );
  await markWatched({ tmdbId: 95396, type: "TV" }, await settingsWith("rfk_test"));
  expect(sent).toEqual([
    ["PUT", "/v1/library/abc", { status: "completed" }],
    ["PUT", "/v1/library/abc", { status: "up_to_date" }],
  ]);
});

test("a refusal is an error, and so is Refract not set", async () => {
  refractAnswering(Response.json({ code: "WRITE_REFUSED" }, { status: 422 }));
  const movie = { tmdbId: 603, type: "MOVIE" as const };
  await expect(markWatched(movie, await settingsWith("rfk_test"))).rejects.toThrow("422");
  await expect(markWatched(movie, await settingsWith(""))).rejects.toThrow("not set");
});
