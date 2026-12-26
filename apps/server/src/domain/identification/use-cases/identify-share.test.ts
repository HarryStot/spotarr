import { afterEach, expect, mock, spyOn, test } from "bun:test";
import type { ChatMessage } from "../../../integrations/llm/client";
import { Tmdb } from "../../../integrations/tmdb/client";
import {
  getFindByIdResponseMock,
  getMovieDetailsResponseMock,
  getMovieKeywordsResponseMock,
} from "../../../integrations/tmdb/gen/tmdb.faker";
import { fakeFetch } from "../../../testing/fake-fetch";
import type { Candidate } from "../../shares/types";
import type { Link } from "../extractors/link";
import type { Answer, Guess, Llm } from "../guess-titles";
import { identifyShare } from "./identify-share";

afterEach(() => mock.restore());

const tmdb = new Tmdb({ token: "tok", language: "fr-FR" });
const dune = getMovieDetailsResponseMock({
  id: 693134,
  title: "Dune : Deuxième partie",
  release_date: "2024-02-27",
});
const reel: Link = {
  extractor: "video",
  caption: "tu as du choix sur Netflix",
  author: "CameraCam",
  images: [],
  watch: async () => ({
    frames: [{ atMs: 2500, jpeg: new Uint8Array([1]), thumbnail: new Uint8Array([2]) }],
  }),
};

const notCalled = async (): Promise<never> => {
  throw new Error("should not be called");
};
const llmAnswering =
  (answer: Answer): Llm =>
  async () => ({ answer, costUsd: 0.0012 });
const available = async (): Promise<Candidate["libraryState"]> => "AVAILABLE";

test("an IMDb link gives a certain Candidate, without video nor LLM", async () => {
  fakeFetch({ "/3/find/tt15239678": getFindByIdResponseMock({ movie_results: [dune] }) });

  const result = await identifyShare(
    "shr_test",
    { url: "https://www.imdb.com/title/tt15239678/" },
    { tmdb, readLink: notCalled, llm: notCalled, libraryState: available },
  );

  expect(result).toMatchObject({ status: "READY", method: "DIRECT_ID", extractors: ["id-link"] });
  expect(result.candidates).toMatchObject([
    { tmdbId: 693134, title: "Dune : Deuxième partie", year: 2024 },
  ]);
  expect(result.candidates[0]?.confidence).toBeUndefined();
  expect(result.candidates[0]?.libraryState).toBe("AVAILABLE");
});

test("a pasted text with an IMDb link is identified the same way", async () => {
  fakeFetch({ "/3/find/tt15239678": getFindByIdResponseMock({ movie_results: [dune] }) });
  const result = await identifyShare(
    "shr_test",
    { text: "à voir : https://www.imdb.com/title/tt15239678/" },
    { tmdb, readLink: notCalled, llm: notCalled, libraryState: available },
  );
  expect(result).toMatchObject({ status: "READY", method: "DIRECT_ID" });
  expect(result.candidates.map((c) => c.title)).toEqual(["Dune : Deuxième partie"]);
});

test("a TMDB link works the same way", async () => {
  fakeFetch({ "/3/movie/693134": dune });
  const result = await identifyShare(
    "shr_test",
    { url: "https://www.themoviedb.org/movie/693134" },
    { tmdb, readLink: notCalled, llm: notCalled, libraryState: available },
  );
  expect(result.candidates.map((c) => c.title)).toEqual(["Dune : Deuxième partie"]);
});

test("each Candidate gets TMDB's keywords", async () => {
  fakeFetch({
    "/3/movie/693134": dune,
    "/3/movie/693134/keywords": getMovieKeywordsResponseMock({
      keywords: [{ id: 818, name: "based on novel or book" }],
    }),
  });
  const result = await identifyShare(
    "shr_test",
    { url: "https://www.themoviedb.org/movie/693134" },
    { tmdb, readLink: notCalled, llm: notCalled, libraryState: available },
  );
  expect(result.candidates[0]?.keywords).toEqual(["based on novel or book"]);
});

test("TMDB failing on the keywords leaves them unknown, without failing", async () => {
  fakeFetch({ "/3/movie/693134": dune, "/3/movie/693134/keywords": 503 });
  const result = await identifyShare(
    "shr_test",
    { url: "https://www.themoviedb.org/movie/693134" },
    { tmdb, readLink: notCalled, llm: notCalled, libraryState: available },
  );
  expect(result).toMatchObject({
    status: "READY",
    candidates: [{ title: "Dune : Deuxième partie" }],
  });
  expect(result.candidates[0]?.keywords).toBeUndefined();
});

test("a reel the LLM cannot name ends NO_MATCH, with its reasoning and frames", async () => {
  const llm = llmAnswering({ reasoning: "On reconnaît Zach Galifianakis.", guesses: [] });

  const result = await identifyShare(
    "shr_test",
    { url: "https://www.instagram.com/reel/DeHYOAbo14f/" },
    { tmdb, readLink: async () => reel, llm, libraryState: available },
  );

  expect(result).toEqual({
    status: "NO_MATCH",
    method: "LLM",
    extractors: ["video"],
    clues: { caption: "tu as du choix sur Netflix", author: "CameraCam" },
    reasoning: "On reconnaît Zach Galifianakis.",
    candidates: [],
    frames: [{ atMs: 2500, thumbnail: new Uint8Array([2]) }],
    llmCostUsd: 0.0012,
  });
});

test("a carousel: the LLM gets every picture, without sound, and no frames are kept", async () => {
  const carousel: Link = {
    extractor: "pictures",
    caption: "Add these to your watchlist ASAP!",
    author: "Tiny Tales",
    images: [new Uint8Array([8]), new Uint8Array([1])],
    firstImageInView: true,
  };
  let sent: ChatMessage[] = [];
  const llm: Llm = async (messages) => {
    sent = messages;
    return { answer: { reasoning: "La 8e image nomme le film.", guesses: [] } };
  };

  const result = await identifyShare(
    "shr_test",
    { url: "https://www.instagram.com/p/DeMojWljSKo/?img_index=8" },
    { tmdb, readLink: async () => carousel, llm, libraryState: available },
  );

  expect(result).toMatchObject({
    method: "LLM",
    extractors: ["pictures"],
    clues: { caption: "Add these to your watchlist ASAP!", author: "Tiny Tales" },
  });
  expect(result.frames).toBeUndefined();
  const content = sent[1]?.content;
  const parts = Array.isArray(content) ? content.map((part) => part.type) : [];
  expect(parts).toEqual(["text", "image_url", "image_url"]);
  const text = Array.isArray(content) && content[0]?.type === "text" ? content[0].text : "";
  expect(text).toContain("while looking at the first picture");
});

test("a web page linking to IMDb and TMDB gives its work once, without the LLM", async () => {
  fakeFetch({
    "/3/find/tt15239678": getFindByIdResponseMock({ movie_results: [dune] }),
    "/3/movie/693134": dune,
  });
  const letterboxd: Link = {
    extractor: "web",
    caption: "Dune: Part Two (2024)",
    author: "letterboxd.com",
    text: "Follow the mythic journey of Paul Atreides",
    images: [],
    directIds: [
      { source: "imdb", id: "tt15239678" },
      { source: "tmdb", type: "MOVIE", id: 693134 },
    ],
  };

  const result = await identifyShare(
    "shr_test",
    { url: "https://letterboxd.com/film/dune-part-two/" },
    { tmdb, readLink: async () => letterboxd, llm: notCalled, libraryState: available },
  );

  expect(result).toMatchObject({
    status: "READY",
    method: "DIRECT_ID",
    extractors: ["web"],
    clues: { caption: "Dune: Part Two (2024)", author: "letterboxd.com" },
  });
  expect(result.candidates.map((c) => c.tmdbId)).toEqual([693134]);
});

test("a web page without IDs: the LLM reads its text and sees its picture", async () => {
  const article: Link = {
    extractor: "web",
    caption: "Antonio Banderas tourne dans un film sur Cortés",
    author: "Ecran Large",
    text: "Nicholas Kazan fait mieux avec Cortés, son scénario de film.",
    images: [new Uint8Array([7])],
  };
  let sent: ChatMessage[] = [];
  const llm: Llm = async (messages) => {
    sent = messages;
    return { answer: { reasoning: "L'article parle de Cortés.", guesses: [] } };
  };

  const result = await identifyShare(
    "shr_test",
    { url: "https://www.ecranlarge.com/films/news/x" },
    { tmdb, readLink: async () => article, llm, libraryState: available },
  );

  expect(result).toMatchObject({ method: "LLM", extractors: ["web"] });
  const content = sent[1]?.content;
  const parts = Array.isArray(content) ? content : [];
  expect(parts.map((part) => part.type)).toEqual(["text", "image_url"]);
  expect(parts[0]?.type === "text" && parts[0].text).toContain(
    "Page text:\nNicholas Kazan fait mieux avec Cortés",
  );
});

test("the LLM's guesses, confirmed on TMDB, become Candidates with their Library state", async () => {
  // Real TMDB answers recorded on 2026-10-12, keyed "query|year".
  const recorded: Record<string, object> = await Bun.file(
    new URL("../fixtures/tmdb-searches.json", import.meta.url),
  ).json();
  fakeFetch({
    "/3/search/movie": (url) => {
      const key = `${url.searchParams.get("query")}|${url.searchParams.get("primary_release_year") ?? ""}`;
      return recorded[key] ?? { page: 1, results: [] };
    },
  });
  const kraken: Guess = {
    title: "Kraken",
    originalTitle: "Kraken",
    year: 2024,
    originalLanguage: "fr",
    type: "movie",
    confidence: 0.8,
    reason: "La légende parle du film Kraken.",
  };
  const llm = llmAnswering({ reasoning: "Un film français.", guesses: [kraken] });

  const result = await identifyShare(
    "shr_test",
    { url: "https://www.instagram.com/reel/x/" },
    { tmdb, readLink: async () => reel, llm, libraryState: available },
  );

  expect(result).toMatchObject({ status: "READY", method: "LLM", extractors: ["video"] });
  expect(result.candidates).toMatchObject([
    { tmdbId: 1571766, title: "Kraken", year: 2026, confidence: 0.8, libraryState: "AVAILABLE" },
  ]);
});

test("a video that cannot be read fails the Identification with the reason", async () => {
  const readLink = async (): Promise<Link> => {
    throw new Error("yt-dlp failed: ERROR: Requested content is not available");
  };
  await expect(
    identifyShare(
      "shr_test",
      { url: "https://www.instagram.com/reel/x/" },
      { tmdb, readLink, llm: notCalled, libraryState: available },
    ),
  ).rejects.toThrow("Requested content is not available");
});

test("Seerr being down leaves the Candidates ABSENT, without failing", async () => {
  fakeFetch({ "/3/movie/693134": dune });
  const seerrDown = async (): Promise<never> => {
    throw new Error("Seerr answered 503");
  };
  const result = await identifyShare(
    "shr_test",
    { url: "https://www.themoviedb.org/movie/693134" },
    { tmdb, readLink: notCalled, llm: notCalled, libraryState: seerrDown },
  );
  expect(result).toMatchObject({ status: "READY", candidates: [{ libraryState: "ABSENT" }] });
});

test("every step of an Identification logs one line with the Share's id", async () => {
  const printed = spyOn(console, "log").mockImplementation(() => {});
  process.env.NODE_ENV = "development"; // log() is silent under bun test
  try {
    const llm = llmAnswering({ reasoning: "", guesses: [] });
    await identifyShare(
      "shr_42",
      { url: "https://www.instagram.com/reel/x/" },
      { tmdb, readLink: async () => reel, llm, libraryState: available },
    );
  } finally {
    process.env.NODE_ENV = "test";
  }

  const lines = printed.mock.calls.map(([line]) => JSON.parse(String(line)));
  expect(lines.map((line) => line.step)).toEqual([
    "read",
    "watch",
    "llm",
    "tmdb",
    "keywords",
    "library-check",
  ]);
  expect(lines.every((line) => line.shareId === "shr_42")).toBe(true);
  expect(lines[0]).toMatchObject({ extractor: "video", images: 0, directIds: 0 });
  expect(lines[1]).toMatchObject({ images: 1, audio: false });
  expect(lines[2]).toMatchObject({ guesses: 0, costUsd: 0.0012 });
});

// A reel whose caption names its film, and the LLM's answers, one per call.
const named: Link = { ...reel, caption: "Dune : Deuxième partie (2024) 🏜️" };
const duneGuess: Guess = {
  title: "Dune : Deuxième partie",
  originalTitle: "Dune: Part Two",
  year: 2024,
  originalLanguage: "en",
  type: "movie",
  confidence: 0.95,
  reason: "La légende le nomme.",
};
const nothing: Answer = { reasoning: "", guesses: [] };
const found: Answer = { reasoning: "La légende.", guesses: [duneGuess] };
const reelUrl = "https://www.instagram.com/reel/x/";
const duneOnTmdb = () => fakeFetch({ "/3/search/movie": () => ({ page: 1, results: [dune] }) });
const watchFails = async (): Promise<never> => {
  throw new Error("yt-dlp failed: login required");
};

function llmAnsweringInTurn(...answers: Answer[]) {
  const calls: ChatMessage[][] = [];
  const llm: Llm = async (messages) => {
    calls.push(messages);
    const answer = answers[calls.length - 1];
    if (!answer) throw new Error("one call too many");
    return { answer, costUsd: 0.001 };
  };
  return { llm, calls };
}

test("a caption naming the film is enough: the video is not downloaded", async () => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(found);
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => ({ ...named, watch: notCalled }), llm, libraryState: available },
  );
  expect(result).toMatchObject({
    status: "READY",
    extractors: ["caption"],
    candidates: [{ tmdbId: 693134, confidence: 0.95, libraryState: "AVAILABLE" }],
    llmCostUsd: 0.001,
  });
  expect(result.frames).toBeUndefined();
  expect(calls).toHaveLength(1);
});

test.each<[string, Answer]>([
  ["names nothing", nothing],
  ["leaves a doubt", { ...found, guesses: [duneGuess, { ...duneGuess, confidence: 0.6 }] }],
])("when the caption %s, the video is watched, and both calls are paid", async (_, first) => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(first, found);
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => named, llm, libraryState: available },
  );
  expect(result).toMatchObject({ status: "READY", extractors: ["video"], llmCostUsd: 0.002 });
  expect(result.frames).toHaveLength(1);
  expect(calls).toHaveLength(2);
});

test("a film of the caption TMDB does not know: the video is watched", async () => {
  fakeFetch({ "/3/search/movie": () => ({ page: 1, results: [] }) });
  const { llm, calls } = llmAnsweringInTurn(found, nothing);
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => named, llm, libraryState: available },
  );
  expect(result).toMatchObject({ status: "NO_MATCH", extractors: ["video"] });
  expect(calls).toHaveLength(2);
});

test("a Retry watches the video, whatever its caption says", async () => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(found);
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => named, llm, libraryState: available },
    { again: true },
  );
  expect(result.extractors).toEqual(["video"]);
  expect(calls).toHaveLength(1);
});

test("a video that cannot be downloaded: its caption and its page's cover are used", async () => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(found);
  const pagePictures = async () => [new Uint8Array([7])];
  const link: Link = { ...reel, watch: watchFails, pagePictures };
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => link, llm, libraryState: available },
  );
  expect(result).toMatchObject({ status: "READY", extractors: ["caption"] });
  const content = calls[0]?.[1]?.content;
  const parts = Array.isArray(content) ? content.map((part) => part.type) : [];
  expect(parts).toEqual(["text", "image_url"]);
});

test("a video that cannot be downloaded, whose caption says nothing: the reason", async () => {
  const identify = (link: Link, llm: Llm) =>
    identifyShare(
      "shr_test",
      { url: reelUrl },
      { tmdb, readLink: async () => link, llm, libraryState: available },
    );
  const { llm } = llmAnsweringInTurn(nothing);
  await expect(identify({ ...reel, watch: watchFails }, llm)).rejects.toThrow("login required");
  const mute: Link = { ...reel, caption: undefined, watch: watchFails };
  await expect(identify(mute, notCalled)).rejects.toThrow("login required");
});

test("a text without a link is read by the LLM", async () => {
  duneOnTmdb();
  const { llm } = llmAnsweringInTurn(found);
  const result = await identifyShare(
    "shr_test",
    { text: "faut que je voie Dune 2" },
    { tmdb, readLink: notCalled, llm, libraryState: available },
  );
  expect(result).toMatchObject({
    status: "READY",
    extractors: ["text"],
    clues: { caption: "faut que je voie Dune 2" },
  });
});

test("a caption sent with the link is enough: the link is not read", async () => {
  duneOnTmdb();
  const { llm } = llmAnsweringInTurn(found);
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl, text: "Dune : Deuxième partie (2024)" },
    { tmdb, readLink: notCalled, llm, libraryState: available },
  );
  expect(result).toMatchObject({ status: "READY", extractors: ["caption"] });
});

test("a caption sent with a link that cannot be read is used, else the link's error", async () => {
  duneOnTmdb();
  const identify = (llm: Llm) =>
    identifyShare(
      "shr_test",
      { url: reelUrl, text: "la suite de Dune" },
      { tmdb, readLink: watchFails, llm, libraryState: available },
    );
  expect(await identify(llmAnsweringInTurn(found).llm)).toMatchObject({ extractors: ["text"] });
  await expect(identify(llmAnsweringInTurn(nothing).llm)).rejects.toThrow("login required");
});

// The same movie's details in each language, as TMDB answers them.
function invitationIn(
  titles: Record<string, string>,
  original = { title: "The Invite", language: "en" },
) {
  return (url: URL) =>
    getMovieDetailsResponseMock({
      id: 950028,
      title: titles[url.searchParams.get("language") ?? ""] ?? original.title,
      original_title: original.title,
      original_language: original.language,
    });
}
const identifyInvitation = () =>
  identifyShare(
    "shr_test",
    { url: "https://www.themoviedb.org/movie/950028" },
    {
      tmdb: new Tmdb({ token: "tok", language: "fr-FR", titleLanguage: "en-US" }),
      readLink: notCalled,
      llm: notCalled,
      libraryState: available,
    },
  );

test("the title language's title goes first, the other one is kept", async () => {
  fakeFetch({
    "/3/movie/950028": invitationIn({ "fr-FR": "L'Invitation", "en-US": "The Invite" }),
  });
  const { candidates } = await identifyInvitation();
  expect(candidates).toMatchObject([{ title: "The Invite", localTitle: "L'Invitation" }]);
});

test("the same title in both languages is kept once", async () => {
  fakeFetch({ "/3/movie/950028": invitationIn({ "fr-FR": "Kraken", "en-US": "Kraken" }) });
  const { candidates } = await identifyInvitation();
  expect(candidates[0]).toMatchObject({ title: "Kraken" });
  expect(candidates[0]?.localTitle).toBeUndefined();
});

test("without a title in the title language, the other one stays first", async () => {
  const korean = { title: "부산행", language: "ko" };
  fakeFetch({ "/3/movie/950028": invitationIn({ "fr-FR": "Dernier train pour Busan" }, korean) });
  const { candidates } = await identifyInvitation();
  expect(candidates[0]).toMatchObject({ title: "Dernier train pour Busan" });
  expect(candidates[0]?.localTitle).toBeUndefined();
});

test("TMDB failing on the title language leaves the title as it is", async () => {
  const french = invitationIn({ "fr-FR": "L'Invitation" });
  fakeFetch({
    "/3/movie/950028": (url) => (url.searchParams.get("language") === "en-US" ? 503 : french(url)),
  });
  const { candidates } = await identifyInvitation();
  expect(candidates[0]).toMatchObject({ title: "L'Invitation" });
});

const textSent = (messages: ChatMessage[] | undefined): string => {
  const content = messages?.[1]?.content;
  if (typeof content === "string") return content;
  const part = Array.isArray(content) ? content[0] : undefined;
  return part?.type === "text" ? part.text : "";
};

test("a title only in the comments: the LLM reads them with the video", async () => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(found);
  const comments = [
    { text: "movie?", likes: 2, byAuthor: false },
    { text: "Dune part two", likes: 51, byAuthor: false },
  ];
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => ({ ...reel, comments }), llm, libraryState: available },
  );
  expect(result).toMatchObject({ status: "READY", extractors: ["video", "comments"] });
  expect(calls).toHaveLength(1);
  expect(textSent(calls[0])).toContain("- (51 likes) Dune part two\n- (2 likes) movie?");
});

test("the author naming the film in a comment is enough, like the caption", async () => {
  duneOnTmdb();
  const { llm } = llmAnsweringInTurn(found);
  const comments = [{ text: "Movie: Dune part two", likes: 0, byAuthor: true }];
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    {
      tmdb,
      readLink: async () => ({ ...reel, comments, watch: notCalled }),
      llm,
      libraryState: available,
    },
  );
  expect(result.extractors).toEqual(["caption", "comments"]);
});

test("a video that cannot be downloaded: its comments are used too", async () => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(found);
  const comments = [{ text: "Dune part two", likes: 5, byAuthor: false }];
  const link: Link = { ...reel, caption: undefined, comments, watch: watchFails };
  const result = await identifyShare(
    "shr_test",
    { url: reelUrl },
    { tmdb, readLink: async () => link, llm, libraryState: available },
  );
  expect(result.status).toBe("READY");
  expect(textSent(calls[0])).toContain("Dune part two");
});

test("a screenshot is read by the LLM, as a JPEG", async () => {
  duneOnTmdb();
  const { llm, calls } = llmAnsweringInTurn(found);
  // The smallest PNG.
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  const result = await identifyShare(
    "shr_test",
    { image },
    { tmdb, readLink: notCalled, llm, libraryState: available },
  );
  expect(result).toMatchObject({ status: "READY", extractors: ["image"] });
  const content = calls[0]?.[1]?.content;
  const picture = Array.isArray(content) ? content[1] : undefined;
  expect(picture?.type === "image_url" && picture.image_url.url).toStartWith(
    "data:image/jpeg;base64,/9j/",
  );
});

test("a file that is no picture says so", async () => {
  await expect(
    identifyShare(
      "shr_test",
      { image: new Uint8Array([1, 2, 3]) },
      { tmdb, readLink: notCalled, llm: notCalled, libraryState: available },
    ),
  ).rejects.toThrow("the picture could not be read");
});
