import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { RefractLibrary } from "../../refract/library";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../../shares/repository";
import { InstagramInbox } from "../repository";
import { receiveMessages } from "./receive-messages";

afterEach(() => mock.restore());

const reel = (mid: string, code: string) => ({
  mid,
  attachments: [
    {
      type: "ig_reel",
      payload: { url: `https://www.instagram.com/reel/${code}/`, title: `${code} (1995)` },
    },
  ],
});
const from = (username: string) => ({ from: { id: "900", username } });

async function setUp() {
  const db = await openDatabase(":memory:");
  const settings = new SettingsRepository(db);
  const deps = {
    shares: new ShareRepository(db),
    settings,
    inbox: new InstagramInbox(db),
    refract: new RefractLibrary(settings),
  };
  await deps.settings.update({ instagram: { token: "EAAtest", sender: "@nathan" } });
  return deps;
}

test("each reel sent becomes a Share, with its caption", async () => {
  const deps = await setUp();
  const fetch = fakeFetch({ "/v26.0/m1": from("Nathan"), "/v26.0/m2": from("Nathan") });

  await receiveMessages([reel("m1", "Heat"), reel("m2", "Ronin")], deps);

  const all = await deps.shares.all();
  expect(all.map((share) => share.input)).toMatchObject([
    { url: "https://www.instagram.com/reel/Ronin/", text: "Ronin (1995)" },
    { url: "https://www.instagram.com/reel/Heat/", text: "Heat (1995)" },
  ]);
  // The token goes in a header, never in an address that could be logged.
  for (const [url, init] of fetch.mock.calls) {
    expect(String(url)).not.toContain("EAAtest");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer EAAtest");
  }
});

test("a message is read once, even after its Share was deleted", async () => {
  const deps = await setUp();
  fakeFetch({ "/v26.0/m1": from("Nathan") });
  await receiveMessages([reel("m1", "Heat")], deps);
  const [share] = await deps.shares.all();
  await deps.shares.delete(share?.id ?? "");
  await receiveMessages([reel("m1", "Heat")], deps);
  expect(await deps.shares.all()).toEqual([]);
});

test("a stranger's message is not read, nor one Meta names no sender for", async () => {
  const deps = await setUp();
  fakeFetch({ "/v26.0/m1": from("someone"), "/v26.0/m2": {} });
  await receiveMessages([reel("m1", "Heat"), reel("m2", "Ronin")], deps);
  expect(await deps.shares.all()).toEqual([]);
});

test("a refused token throws, and the message is read once it works again", async () => {
  const deps = await setUp();
  const fetch = fakeFetch({});
  fetch.mockImplementation((async () =>
    Response.json(
      { error: { code: 190, message: "expired" } },
      { status: 400 },
    )) as unknown as typeof globalThis.fetch);
  await expect(receiveMessages([reel("m1", "Heat")], deps)).rejects.toThrow("make a new one");

  mock.restore();
  fakeFetch({ "/v26.0/m1": from("Nathan") });
  await receiveMessages([reel("m1", "Heat")], deps);
  expect(await deps.shares.all()).toHaveLength(1);
});

test("nothing is read until both the token and the sender are set", async () => {
  const deps = await setUp();
  const fetch = fakeFetch({});
  await deps.settings.update({ instagram: { sender: "" } });
  await receiveMessages([reel("m1", "Heat")], deps);
  expect(fetch).not.toHaveBeenCalled();
});
