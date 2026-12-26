import { expect, test } from "bun:test";
import { openDatabase } from "../../../db";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../repository";
import { createShare } from "./create-share";

test("a new Share keeps the effort of the settings, so its page can say how long", async () => {
  const db = await openDatabase(":memory:");
  const shares = new ShareRepository(db);
  const settings = new SettingsRepository(db);
  await settings.update({ identification: { effort: "medium" } });

  const id = await createShare({ text: "Dune" }, shares, settings);

  expect((await shares.get(id))?.identification.effort).toBe("medium");
});

async function setUp() {
  const db = await openDatabase(":memory:");
  const shares = new ShareRepository(db);
  const settings = new SettingsRepository(db);
  return { shares, share: (url: string) => createShare({ url }, shares, settings) };
}

test("a reel shared again gives the Share it already has", async () => {
  const { shares, share } = await setUp();
  const first = await share("https://www.instagram.com/reel/DdmFkS8I7ta/?igsh=abc");
  await shares.finish(first, { status: "NO_MATCH", extractors: [], clues: {}, candidates: [] }, 5);

  expect(await share("https://www.instagram.com/reel/DdmFkS8I7ta/?igsh=xyz")).toBe(first);
  expect(await shares.all()).toHaveLength(1);
  expect((await shares.get(first))?.identification.status).toBe("NO_MATCH");
  expect(await share("https://www.instagram.com/reel/another/")).not.toBe(first);
});

test("a reel that failed is tried again when shared again", async () => {
  const { shares, share } = await setUp();
  const first = await share("https://www.instagram.com/reel/DdmFkS8I7ta/");
  await shares.fail(first, "login required", 5);

  expect(await share("https://www.instagram.com/reel/DdmFkS8I7ta/")).toBe(first);
  expect((await shares.get(first))?.identification.status).toBe("QUEUED");
});

test("a file sent by message that failed is a new Share: its old address expired", async () => {
  const { shares, share } = await setUp();
  const file = "https://lookaside.fbsbx.com/ig_messaging_cdn/?asset_id=181&signature=";
  const first = await share(`${file}a`);
  expect(await share(`${file}b`)).toBe(first);
  await shares.fail(first, "expired", 5);
  expect(await share(`${file}c`)).not.toBe(first);
});
