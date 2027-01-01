import { afterEach, expect, mock, test } from "bun:test";
import { openDatabase } from "../../../db";
import { fakeFetch } from "../../../testing/fake-fetch";
import { RefractLibrary } from "../../refract/library";
import { SettingsRepository } from "../../settings/repository";
import { ShareRepository } from "../repository";
import type { Candidate } from "../types";
import { listHistory } from "./list-history";

afterEach(() => mock.restore());

const amelie: Candidate = {
  tmdbId: 194,
  type: "MOVIE",
  title: "Le Fabuleux Destin d'Amélie Poulain",
  year: 2001,
  libraryState: "ABSENT",
  genres: ["Comédie"],
};
const busan: Candidate = {
  tmdbId: 396535,
  type: "MOVIE",
  title: "Train to Busan",
  localTitle: "Dernier train pour Busan",
  originalTitle: "부산행",
  year: 2016,
  libraryState: "ABSENT",
  keywords: ["zombie", "based on novel or book"],
};

// Two finished Shares, and what a search finds in them.
async function history() {
  const db = await openDatabase(":memory:");
  const shares = new ShareRepository(db);
  const settings = new SettingsRepository(db);
  const refract = new RefractLibrary(settings);
  const finish = (id: string, caption: string, candidate: Candidate) =>
    shares.finish(
      id,
      {
        status: "READY",
        extractors: ["video"],
        clues: { caption, author: "CameraCam" },
        candidates: [candidate],
      },
      10,
    );
  const first = await shares.create(
    { url: "https://www.instagram.com/reel/abc/" },
    "instagram.com",
  );
  await finish(first, "Un film plein de cœur à Montmartre", amelie);
  const second = await shares.create({ text: "conseil de Zoé" }, "text");
  await finish(second, "The best heist… no, zombie film", busan);

  const names = new Map([
    [first, "amelie"],
    [second, "busan"],
  ]);
  const search = async (query: string) => {
    const page = await listHistory({ summaries: [], query }, { shares, refract });
    return page.shares.map((share) => names.get(share.id));
  };
  return { shares, settings, refract, first, second, search };
}

test("finds a title, an original title, a year, a genre and a keyword", async () => {
  const { search } = await history();
  expect(await search("poulain")).toEqual(["amelie"]);
  expect(await search("train to busan")).toEqual(["busan"]);
  expect(await search("dernier train")).toEqual(["busan"]);
  expect(await search("부산행")).toEqual(["busan"]);
  expect(await search("2016")).toEqual(["busan"]);
  expect(await search("comédie")).toEqual(["amelie"]);
  expect(await search("novel")).toEqual(["busan"]);
});

test("finds the caption, the author, the shared text and the link", async () => {
  const { search } = await history();
  expect(await search("montmartre")).toEqual(["amelie"]);
  expect(await search("cameracam")).toEqual(["busan", "amelie"]);
  expect(await search("conseil")).toEqual(["busan"]);
  expect(await search("instagram.com/reel/abc")).toEqual(["amelie"]);
});

test("ignores case, accents and ligatures, both ways", async () => {
  const { search } = await history();
  expect(await search("AMELIE")).toEqual(["amelie"]);
  expect(await search("Zoe")).toEqual(["busan"]);
  expect(await search("montmârtre")).toEqual(["amelie"]);
  expect(await search("coeur")).toEqual(["amelie"]);
  expect(await search("cœur")).toEqual(["amelie"]);
});

test("the start of a word is enough, and every word must be there", async () => {
  const { search } = await history();
  expect(await search("fabu ameli")).toEqual(["amelie"]);
  expect(await search("film")).toEqual(["busan", "amelie"]);
  expect(await search("film montmartre")).toEqual(["amelie"]);
  expect(await search("amelie zombie")).toEqual([]);
});

test("no query shows everything; one without a letter finds nothing", async () => {
  const { search } = await history();
  expect(await search("")).toEqual(["busan", "amelie"]);
  expect(await search("?!")).toEqual([]);
});

test("the index follows a Retry, new Candidates and a deletion", async () => {
  const { shares, first, second, search } = await history();
  await shares.setCandidates(second, [{ ...busan, title: "Peninsula", localTitle: undefined }]);
  expect(await search("peninsula")).toEqual(["busan"]);
  expect(await search("dernier")).toEqual([]);

  await shares.requeue(second);
  expect(await search("peninsula")).toEqual([]);
  expect(await search("conseil")).toEqual(["busan"]);

  await shares.delete(first);
  expect(await search("amelie")).toEqual([]);
});

test("a Share whose titles are all on Refract leaves the ones to choose", async () => {
  const { shares, settings, refract, first, second } = await history();
  await settings.update({ refract: { apiKey: "rfk_test" } });
  const data = [
    {
      type: "movie",
      ids: { refract: "a", tmdb: amelie.tmdbId },
      title: "Amélie",
      status: "completed",
    },
    // Another title: a TV show with the other movie's id.
    { type: "show", ids: { refract: "b", tmdb: busan.tmdbId }, title: "Busan", status: "planned" },
  ];
  fakeFetch({ "/v1/library": { data, next_cursor: null, has_more: false } });

  const toChoose = await listHistory({ summaries: ["TO_CHOOSE"] }, { shares, refract });
  expect(toChoose.shares.map((share) => share.id)).toEqual([second]);
  expect(Object.fromEntries(toChoose.counts)).toEqual({ TO_CHOOSE: 1, ON_REFRACT: 1 });
  const onRefract = await listHistory({ summaries: ["ON_REFRACT"] }, { shares, refract });
  expect(onRefract.shares.map((share) => share.id)).toEqual([first]);
});
