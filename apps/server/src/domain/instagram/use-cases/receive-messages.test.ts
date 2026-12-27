import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../../shares/repository";
import { InstagramInbox } from "../repository";
import { receiveMessages } from "./receive-messages";

afterEach(() => mock.restore());

const me = { id: "900", username: "Nathan" };
const bot = { id: "178", username: "reelbobine" };
const reel = (id: string, code: string, from = me) => ({
  id,
  from,
  message: "",
  shares: {
    data: [{ url: `https://www.instagram.com/reel/${code}/`, description: `${code} (1995)` }],
  },
});

async function setUp() {
  const db = await openDatabase(":memory:");
  const deps = {
    shares: new ShareRepository(db),
    settings: new SettingsRepository(db),
    inbox: new InstagramInbox(db),
  };
  await deps.settings.update({ instagram: { token: "EAAtest", sender: "@nathan" } });
  return deps;
}

// Meta's answers, the messages newest first.
const meta = (messages: object[]) => ({
  "/v26.0/me/assigned_instagram_accounts": { data: [bot] },
  "/v26.0/178/conversations": {
    data: [
      { id: "stranger", participants: { data: [bot, { id: "5", username: "someone" }] } },
      { id: "mine", participants: { data: [bot, me] } },
    ],
  },
  "/v26.0/mine": { messages: { data: messages } },
});

test("each reel sent becomes a Share, with its caption, in the order sent", async () => {
  const deps = await setUp();
  const fetch = fakeFetch(meta([reel("m2", "Ronin"), reel("m1", "Heat")]));

  await receiveMessages(deps);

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
  fakeFetch(meta([reel("m1", "Heat")]));
  await receiveMessages(deps);
  const [share] = await deps.shares.all();
  await deps.shares.delete(share?.id ?? "");
  await receiveMessages(deps);
  expect(await deps.shares.all()).toEqual([]);
});

test("the account's own messages are not read, nor is a stranger's conversation", async () => {
  const deps = await setUp();
  fakeFetch(meta([reel("m1", "Heat", bot)])); // /v26.0/stranger would be an unexpected fetch
  await receiveMessages(deps);
  expect(await deps.shares.all()).toEqual([]);
});

test("Meta hiding the user's conversation says what to do, instead of nothing", async () => {
  const deps = await setUp();
  fakeFetch({ ...meta([]), "/v26.0/178/conversations": { data: [] } });
  await expect(receiveMessages(deps)).rejects.toThrow("add @nathan as a tester");
});

test("Meta refusing a field of `shares`: they are asked without naming any", async () => {
  const deps = await setUp();
  const answers: Record<string, object> = meta([reel("m1", "Heat")]);
  const refusal = { error: { code: 100, message: "(#100) Tried accessing nonexisting field" } };
  const fetch = fakeFetch({});
  fetch.mockImplementation((async (address: string) => {
    const url = new URL(address);
    if (url.searchParams.get("fields")?.includes("shares{")) {
      return Response.json(refusal, { status: 400 });
    }
    return Response.json(answers[url.pathname]);
  }) as unknown as typeof globalThis.fetch);

  await receiveMessages(deps);

  expect(await deps.shares.all()).toHaveLength(1);
});

test("a token that opens no account, or refused, says what to do", async () => {
  const deps = await setUp();
  fakeFetch({ "/v26.0/me/assigned_instagram_accounts": { data: [] } });
  await expect(receiveMessages(deps)).rejects.toThrow("opens no Instagram account");
  mock.restore();
  const fetch = fakeFetch({});
  fetch.mockImplementation((async () =>
    Response.json(
      { error: { code: 190, message: "expired" } },
      { status: 400 },
    )) as unknown as typeof globalThis.fetch);
  await expect(receiveMessages(deps)).rejects.toThrow("make a new one");
});

test("nothing is asked until both the token and the sender are set", async () => {
  const deps = await setUp();
  const fetch = fakeFetch({});
  await deps.settings.update({ instagram: { sender: "" } });
  await receiveMessages(deps);
  expect(fetch).not.toHaveBeenCalled();
});
