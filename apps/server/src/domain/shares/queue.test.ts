import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { openDatabase } from "../../db";
import { QuotaError, SpotarrError } from "../../errors";
import { fakeFetch } from "../../testing/fake-fetch";
import { RuleRepository } from "../auto-add/repository";
import { InstagramInbox } from "../instagram/repository";
import { SettingsRepository } from "../settings/repository";
import { type Identify, ShareQueue } from "./queue";
import { ShareRepository } from "./repository";
import { deferred, until } from "./test-helpers";
import type { IdentificationResult, RetryRequest } from "./types";

afterEach(() => mock.restore());

const noMatch: IdentificationResult = {
  status: "NO_MATCH",
  extractors: [],
  clues: {},
  candidates: [],
};

// A queue on a fresh database, with the default Settings (concurrency 2).
// Call queue.start() to run its workers; they look for work every 5 ms.
async function setUp(identify: Identify) {
  const db = await openDatabase(":memory:");
  const shares = new ShareRepository(db);
  const settings = new SettingsRepository(db);
  const rules = new RuleRepository(db);
  const inbox = new InstagramInbox(db);
  const queue = new ShareQueue({ shares, settings, rules, inbox, identify, idleMs: 5 });
  return { shares, settings, inbox, queue };
}

test("at most `concurrency` Identifications run at once, and all of them finish", async () => {
  const gate = deferred<void>();
  let running = 0;
  let peak = 0;
  const { shares, queue } = await setUp(async () => {
    running++;
    peak = Math.max(peak, running);
    await gate.promise;
    running--;
    return noMatch;
  });

  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.push(await shares.create({ text: `share ${i}` }, "text"));
  await queue.start();
  await until(async () => running === 2);
  const statuses = async () =>
    Promise.all(ids.map(async (id) => (await shares.get(id))?.identification.status));
  expect(await statuses()).toEqual(["PROCESSING", "PROCESSING", "QUEUED"]);

  gate.resolve();
  await until(async () => (await statuses()).every((s) => s === "NO_MATCH"));
  expect(peak).toBe(2);
});

test("an Identification that throws ends FAILED with its error", async () => {
  const { shares, queue } = await setUp(async () => {
    throw new Error("TMDB unreachable");
  });
  const id = await shares.create({ text: "x" }, "text");
  await queue.start();

  await until(async () => (await shares.get(id))?.identification.status === "FAILED");
  expect((await shares.get(id))?.identification.error).toBe("TMDB unreachable");
});

test("start() resumes an Identification interrupted by a restart", async () => {
  const { shares, queue } = await setUp(async () => noMatch);
  const id = await shares.create({ text: "x" }, "text");
  await shares.claimNext(); // the previous process took it, then died
  expect((await shares.get(id))?.identification.status).toBe("PROCESSING");

  await queue.start();

  await until(async () => (await shares.get(id))?.identification.status === "NO_MATCH");
});

test("a worker survives a database error and takes the next Share", async () => {
  const { shares, settings, queue } = await setUp(async () => noMatch);
  await settings.update({ extraction: { concurrency: 1 } });
  const claim = spyOn(shares, "claimNext").mockRejectedValueOnce(new Error("database is locked"));
  await queue.start();
  await until(async () => claim.mock.calls.length >= 1);

  const id = await shares.create({ text: "x" }, "text");
  await until(async () => (await shares.get(id))?.identification.status === "NO_MATCH");
});

test("a Share queued after start() is picked up", async () => {
  const { shares, queue } = await setUp(async () => noMatch);
  await queue.start();
  const id = await shares.create({ text: "x" }, "text");
  await until(async () => (await shares.get(id))?.identification.status === "NO_MATCH");
});

test("what Retry asked for reaches that Identification only", async () => {
  const asked: RetryRequest[] = [];
  const { shares, queue } = await setUp(async (_id, _input, retry) => {
    asked.push(retry);
    return noMatch;
  });
  const id = await shares.create({ text: "x" }, "text");
  await queue.start();
  await until(async () => asked.length === 1);
  await until(async () => (await shares.get(id))?.summary === "NO_MATCH");

  await shares.requeue(id, { effort: "high", hint: "the Korean show" });
  await until(async () => asked.length === 2);
  await until(async () => (await shares.get(id))?.summary === "NO_MATCH");
  await shares.requeue(id);
  await until(async () => asked.length === 3);

  // Nothing asked: the setting's effort, no hint. A Retry says it is one.
  expect(asked).toEqual([
    {},
    { effort: "high", hint: "the Korean show", again: true },
    { again: true },
  ]);
});

test("the LLM's limit makes every Share wait, then they are identified", async () => {
  const retryAt = new Date(Date.now() + 3_600_000);
  let calls = 0;
  const { shares, settings, queue } = await setUp(async () => {
    calls++;
    if (calls === 1) throw new QuotaError("20 a day", retryAt, true);
    return { ...noMatch, method: "LLM" };
  });
  await settings.update({ extraction: { concurrency: 1 } });
  const first = await shares.create({ text: "a" }, "text");
  const second = await shares.create({ text: "b" }, "text");
  await queue.start();
  await until(async () => (await shares.get(first))?.identification.waitingUntil !== undefined);
  expect(await shares.claimNext()).toBeUndefined();

  // Neither failed nor tried again; the other one was not tried at all.
  for (const id of [first, second]) {
    expect((await shares.get(id))?.identification).toMatchObject({
      status: "QUEUED",
      waitingUntil: retryAt.toISOString(),
    });
  }
  expect(calls).toBe(1);

  await shares.resume();
  await until(async () => (await shares.get(second))?.identification.status === "NO_MATCH");
  expect((await shares.get(first))?.identification.status).toBe("NO_MATCH");
});

test("a Share that took too long waits alone, and is given up after three more tries", async () => {
  let calls = 0;
  const { shares, queue } = await setUp(async (_id, input) => {
    if (input.text !== "slow") return noMatch;
    calls++;
    throw new SpotarrError("timeout", "the LLM took more than 60 s");
  });
  const slow = await shares.create({ text: "slow" }, "text");
  const other = await shares.create({ text: "other" }, "text");
  await queue.start();

  for (let tries = 1; tries <= 3; tries++) {
    await until(async () => (await shares.get(slow))?.identification.waitingUntil !== undefined);
    expect(calls).toBe(tries);
    await shares.retryNow();
  }
  await until(async () => (await shares.get(slow))?.identification.status === "FAILED");
  expect(calls).toBe(4);
  expect((await shares.get(other))?.identification.status).toBe("NO_MATCH");

  // A Retry by hand starts the count again.
  await shares.requeue(slow);
  await until(async () => (await shares.get(slow))?.identification.waitingUntil !== undefined);
  expect(calls).toBe(5);
});

test("the Instagram message a Share came from is answered when it ends", async () => {
  const { shares, settings, inbox, queue } = await setUp(async () => noMatch);
  await settings.update({ instagram: { token: "EAAtest", sender: "nathan" } });
  const fetch = fakeFetch({
    "/v26.0/me/assigned_instagram_accounts": { data: [{ id: "17", username: "spotarr" }] },
    "/v26.0/17/messages": { message_id: "r1" },
  });
  const id = await shares.create({ text: "x" }, "text");
  await inbox.addWaiting({ messageId: "m1", recipientId: "900" }, id);
  await queue.start();
  await until(async () => fetch.mock.calls.length === 2);
  expect(await inbox.takeWaiting(id)).toEqual([]);
});
