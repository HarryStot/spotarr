import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { RefractLibrary } from "../../refract/library";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../../shares/repository";
import { InstagramInbox } from "../repository";
import { receiveMessages } from "./receive-messages";
import { replyOnInstagram } from "./reply-on-instagram";

afterEach(() => mock.restore());

const reel = (mid: string) => ({
  mid,
  attachments: [
    { type: "ig_reel", payload: { url: "https://www.instagram.com/reel/abc/", title: "Heat" } },
  ],
});
const fromNathan = { from: { id: "900", username: "nathan" } };
const answers = {
  "/v26.0/m1": fromNathan,
  "/v26.0/m2": fromNathan,
  "/v26.0/me/assigned_instagram_accounts": { data: [{ id: "17", username: "spotarr" }] },
  "/v26.0/17/messages": { message_id: "r1" },
};

async function setUp() {
  const db = await openDatabase(":memory:");
  const settings = new SettingsRepository(db);
  const deps = {
    shares: new ShareRepository(db),
    settings,
    inbox: new InstagramInbox(db),
    refract: new RefractLibrary(settings),
  };
  await deps.settings.update({ instagram: { token: "EAAtest", sender: "nathan" } });
  return deps;
}
type Deps = Awaited<ReturnType<typeof setUp>>;

async function finish({ shares }: Deps, id: string) {
  const heat = {
    tmdbId: 949,
    type: "MOVIE" as const,
    title: "Heat",
    year: 1995,
    libraryState: "ABSENT" as const,
  };
  await shares.finish(id, { status: "READY", extractors: [], clues: {}, candidates: [heat] }, 10);
}

// The replies sent, among all the calls.
function sent(fetch: ReturnType<typeof fakeFetch>) {
  return fetch.mock.calls
    .filter(([url]) => String(url).includes("/17/messages"))
    .map(([, init]) => JSON.parse(String(init?.body)));
}

test("a reel is answered once, when its Identification ended", async () => {
  const deps = await setUp();
  const fetch = fakeFetch(answers);
  await receiveMessages([reel("m1")], deps);
  expect(sent(fetch)).toEqual([]);

  const [share] = await deps.shares.all();
  const id = share?.id ?? "";
  await finish(deps, id);
  await replyOnInstagram(id, deps);
  await replyOnInstagram(id, deps);
  expect(sent(fetch)).toEqual([{ recipient: { id: "900" }, message: { text: "🎬 Heat (1995)" } }]);
});

test("a reel already identified is answered at once", async () => {
  const deps = await setUp();
  const fetch = fakeFetch(answers);
  await receiveMessages([reel("m1")], deps);
  const [share] = await deps.shares.all();
  await finish(deps, share?.id ?? "");
  await receiveMessages([reel("m2")], deps);
  expect(sent(fetch)).toHaveLength(2);
});

test("ClipCue's own reply coming back is not read", async () => {
  const deps = await setUp();
  const fetch = fakeFetch({});
  await receiveMessages([{ mid: "r1", is_echo: true, text: "Heat (1995)" }], deps);
  expect(fetch).not.toHaveBeenCalled();
});

test("a reply Meta refuses never throws, and is not sent again", async () => {
  const deps = await setUp();
  const fetch = fakeFetch({ ...answers, "/v26.0/17/messages": 400 });
  await receiveMessages([reel("m1")], deps);
  const [share] = await deps.shares.all();
  await finish(deps, share?.id ?? "");
  await replyOnInstagram(share?.id ?? "", deps);
  await replyOnInstagram(share?.id ?? "", deps);
  expect(sent(fetch)).toHaveLength(1);
});
