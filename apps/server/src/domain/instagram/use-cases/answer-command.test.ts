import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { RefractLibrary } from "../../refract/library";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../../shares/repository";
import type { Candidate } from "../../shares/types";
import { InstagramInbox } from "../repository";
import { receiveMessages } from "./receive-messages";
import { replyOnInstagram } from "./reply-on-instagram";

afterEach(() => mock.restore());

const movie = (tmdbId: number, title: string): Candidate => ({
  tmdbId,
  type: "MOVIE",
  title,
  libraryState: "ABSENT",
});
const heat = movie(1, "Heat");
const ronin = movie(2, "Ronin");
const alien = movie(3, "Alien");

// A chat where each reel was identified and answered: reel m1 by reply r1, m2 by r2…
async function chat(...reels: Candidate[][]) {
  const db = await openDatabase(":memory:");
  const settings = new SettingsRepository(db);
  const shares = new ShareRepository(db);
  const inbox = new InstagramInbox(db);
  const deps = { shares, settings, inbox, refract: new RefractLibrary(settings) };
  await settings.update({
    instagram: { token: "EAAtest", sender: "nathan" },
    refract: { apiKey: "rfk_test" },
  });

  const replies: string[] = [];
  // Under the last reply, and the message they are about.
  let buttons: { title: string; payload: string }[] = [];
  const onRefract = new Map<number, string>([[3, "planned"]]);
  const changes: string[] = [];
  fakeFetch({}).mockImplementation((async (input: string, init?: RequestInit) => {
    const { pathname } = new URL(input);
    if (pathname === "/v26.0/me/assigned_instagram_accounts") {
      return Response.json({ data: [{ id: "17", username: "spotarr" }] });
    }
    if (pathname === "/v26.0/17/messages") {
      const { message } = JSON.parse(String(init?.body));
      replies.push(message.text);
      buttons = message.quick_replies ?? [];
      return Response.json({ message_id: `r${replies.length}` });
    }
    if (pathname.startsWith("/v26.0/")) {
      return Response.json({ from: { id: "900", username: "nathan" } });
    }
    if (pathname === "/v1/library") {
      const data = [...onRefract].map(([tmdb, status]) => ({
        type: "movie",
        ids: { refract: `id${tmdb}`, tmdb },
        title: "A movie",
        status,
      }));
      return Response.json({ data, next_cursor: null, has_more: false });
    }
    if (pathname.startsWith("/v1/search/tmdb/")) {
      return Response.json({ data: [{ ids: { refract: `id${pathname.split("/").at(-1)}` } }] });
    }
    if (pathname === "/v1/lists") {
      const xmas = { id: "l1", name: "XMas 🎄", is_smart: false };
      return Response.json({ data: [xmas], next_cursor: null, has_more: false });
    }
    changes.push(`${init?.method} ${pathname}`);
    // Alien is on Refract already.
    if (pathname === "/v1/watchlist/id3") {
      return Response.json({ code: "IN_LIBRARY" }, { status: 409 });
    }
    onRefract.set(
      Number(pathname.slice(-1)),
      pathname.includes("library") ? "completed" : "planned",
    );
    return Response.json({}, { status: 201 });
  }) as unknown as typeof globalThis.fetch);

  for (const [i, candidates] of reels.entries()) {
    const id = await shares.create({ text: `reel ${i}` }, "text");
    const status = candidates.length > 0 ? "READY" : "NO_MATCH";
    await shares.finish(id, { status, extractors: [], clues: {}, candidates }, 10);
    await inbox.addWaiting({ messageId: `m${i + 1}`, recipientId: "900" }, id);
    await replyOnInstagram(id, deps);
  }

  let sent = 0;
  // What Spotarr answers to a message, which may quote another.
  const say = async (text: string, quoted?: string) => {
    const reply_to = quoted ? { mid: quoted } : undefined;
    await receiveMessages([{ mid: `said${++sent}`, text, reply_to }], deps);
    return replies.at(-1);
  };
  const tap = async (title: string) => {
    const button = buttons.find((b) => b.title === title);
    if (!button) throw new Error(`no button ${title}`);
    const quick_reply = { payload: button.payload };
    await receiveMessages([{ mid: `said${++sent}`, text: title, quick_reply }], deps);
    return replies.at(-1);
  };
  return { settings, say, tap, buttons: () => buttons.map((b) => b.title), changes, shares };
}

test("add and watched change the single title of the last reply", async () => {
  const { say, changes, shares } = await chat([ronin], [heat]);
  expect(await say("Add")).toBe("🔖 Added to your list: Heat");
  expect(await say("watched")).toBe("✅ Marked as watched: Heat");
  expect(changes).toEqual(["PUT /v1/watchlist/id1", "PUT /v1/library/id1"]);
  // A command is no Share.
  expect(await shares.all()).toHaveLength(2);
});

test("numbers choose among several titles, all takes them all", async () => {
  const { say, changes } = await chat([heat, ronin, alien]);
  expect(await say("watched 2")).toBe("✅ Marked as watched: Ronin");
  expect(await say("add all")).toBe(
    "🔖 Added to your list: Heat, Ronin\n👌 Already on Refract: Alien",
  );
  expect(changes).toHaveLength(4);
});

test("nothing changes without a number, or with a wrong one", async () => {
  const { say, changes } = await chat([heat, ronin]);
  expect(await say("add")).toBe('🤔 Which ones? Answer "add 1 2" or "add all".');
  expect(await say("add 1 5")).toBe("There is no number 5: nothing was changed.");
  expect(await say("add 0")).toContain("nothing was changed");
  expect(changes).toEqual([]);
});

test("a quoted reel or reply chooses its titles, an unknown one changes nothing", async () => {
  const { say, changes } = await chat([heat], [ronin]);
  expect(await say("add", "r1")).toBe("🔖 Added to your list: Heat");
  expect(await say("watched", "m1")).toBe("✅ Marked as watched: Heat");
  expect(await say("add", "other")).toContain("no titles for that message");
  expect(changes).toHaveLength(2);
});

test("a reel with no title never makes the command about an older one", async () => {
  const { say, changes } = await chat([heat], []);
  expect(await say("add")).toBe("I found no title in that one.");
  expect(changes).toEqual([]);
});

test("a deleted Share's title is not added, nor one of an older list", async () => {
  const { say, changes, shares } = await chat([heat], [ronin]);
  const [latest] = await shares.all();
  await shares.delete(latest?.id ?? "");
  expect(await say("add")).toStartWith("⚠️ Not added (");
  expect(changes).toEqual([]);
});

test("a command before any reel says what to do", async () => {
  const { say } = await chat();
  expect(await say("add")).toBe("Send me a reel first.");
});

test("buttons do the same, and offer what is left each time", async () => {
  const { say, tap, buttons } = await chat([heat, ronin, alien]);
  expect(buttons()).toEqual(["Add 1", "Add 2", "Add all"]);
  expect(await tap("Add 2")).toBe("🔖 Added to your list: Ronin");
  expect(buttons()).toEqual(["Add 1"]);
  expect(await say("watched 1")).toBe("✅ Marked as watched: Heat");
  expect(buttons()).toEqual([]);
});

test("a button is about its own list, even after a newer one", async () => {
  const { say, tap, changes } = await chat([heat, ronin], [movie(4, "Fargo")]);
  await say("add 1", "r1");
  expect(await tap("Add 2")).toBe("🔖 Added to your list: Ronin");
  expect(changes).toEqual(["PUT /v1/watchlist/id1", "PUT /v1/watchlist/id2"]);
});

test("the answer names the lists titles went in", async () => {
  const festive = (title: Candidate) => ({ ...title, keywords: ["christmas"] });
  const { settings, say } = await chat([festive(heat), ronin, festive(alien)]);
  await settings.update({ refractLists: { lists: [{ keyword: "christmas", list: "xmas" }] } });
  expect(await say("add all")).toBe(
    "🔖 Added to your list: Heat, Ronin\n👌 Already on Refract: Alien\n📁 In XMas 🎄: Heat, Alien",
  );
});
