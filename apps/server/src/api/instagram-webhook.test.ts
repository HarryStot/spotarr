import { afterEach, beforeEach, expect, mock, test } from "bun:test";
import { createHmac } from "node:crypto";
import { createApp } from "../app";
import { openDatabase } from "../db";
import { RuleRepository } from "../domain/auto-add/repository";
import { InstagramInbox } from "../domain/instagram/repository";
import { SettingsRepository } from "../domain/settings/repository";
import { ShareRepository } from "../domain/shares/repository";
import { fakeFetch } from "../testing/fake-fetch";

afterEach(() => mock.restore());

let settings: SettingsRepository;
let shares: ShareRepository;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  const db = await openDatabase(":memory:");
  settings = new SettingsRepository(db);
  shares = new ShareRepository(db);
  const rules = new RuleRepository(db);
  const inbox = new InstagramInbox(db);
  app = createApp({ apiToken: () => "api-token", settings, shares, rules, inbox });
  await settings.setInstagramVerifyToken("verify-me");
  await settings.update({
    instagram: { token: "EAAtest", sender: "nathan", appSecret: "app-secret" },
  });
});

// As Meta sent it on 2026-12-29.
const url = "https://www.instagram.com/reel/abc/";
const event = {
  object: "instagram",
  entry: [
    {
      id: "178",
      time: 1,
      messaging: [
        {
          sender: { id: "900" },
          recipient: { id: "178" },
          timestamp: 1,
          message: {
            mid: "m1",
            attachments: [{ type: "ig_reel", payload: { reel_video_id: "1", title: "Heat", url } }],
          },
        },
      ],
    },
  ],
};

const post = (body: string, secret: string) =>
  app.request("/instagram/webhook", {
    method: "POST",
    headers: {
      "X-Hub-Signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
    },
    body,
  });
const verify = (token: string) =>
  app.request(
    `/instagram/webhook?${new URLSearchParams({
      "hub.mode": "subscribe",
      "hub.verify_token": token,
      "hub.challenge": "1234",
    })}`,
  );

test("Meta gets its challenge back with the right verify token only", async () => {
  const right = await verify("verify-me");
  expect(right.status).toBe(200);
  expect(await right.text()).toBe("1234");
  expect((await verify("wrong")).status).toBe(403);
  await settings.setInstagramVerifyToken("");
  expect((await verify("")).status).toBe(403);
});

test("a reel signed by Meta becomes a Share", async () => {
  fakeFetch({ "/v26.0/m1": { from: { id: "900", username: "nathan" } } });
  expect((await post(JSON.stringify(event), "app-secret")).status).toBe(200);
  expect(await shares.all()).toMatchObject([{ input: { url, text: "Heat" } }]);
});

test("a message not signed, or signed with another secret, is refused", async () => {
  const fetch = fakeFetch({});
  const body = JSON.stringify(event);
  const unsigned = await app.request("/instagram/webhook", { method: "POST", body });
  expect(unsigned.status).toBe(401);
  expect((await post(body, "other-secret")).status).toBe(401);
  // No secret set: signing with an empty one opens nothing.
  await settings.update({ instagram: { appSecret: "" } });
  expect((await post(body, "")).status).toBe(401);
  expect(fetch).not.toHaveBeenCalled();
});

test("an event with nothing to read answers 200", async () => {
  const reaction = { entry: [{ messaging: [{ reaction: { emoji: "x" } }] }] };
  expect((await post(JSON.stringify(reaction), "app-secret")).status).toBe(200);
  expect((await post('{"field":"messages"}', "app-secret")).status).toBe(200);
  expect(await shares.all()).toEqual([]);
});

test("Meta is asked to send the message again when it could not be read", async () => {
  const fetch = fakeFetch({});
  fetch.mockImplementation((async () => {
    throw new Error("offline");
  }) as unknown as typeof globalThis.fetch);
  expect((await post(JSON.stringify(event), "app-secret")).status).toBe(500);
});

test("a body too large is refused before it is read", async () => {
  expect((await post("x".repeat(1024 * 1024 + 1), "app-secret")).status).toBe(413);
});

test("the privacy policy is open, and no other page is under /instagram", async () => {
  expect((await app.request("/instagram/privacy")).status).toBe(200);
  expect((await app.request("/instagram/other")).status).toBe(404);
});

test("the verify token cannot be changed by UpdateSettings", async () => {
  await settings.update({ access: { instagramVerifyToken: "mine" } });
  expect((await settings.get()).access.instagramVerifyToken).toBe("verify-me");
});
