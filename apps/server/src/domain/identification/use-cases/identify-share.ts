import type { Tmdb } from "../../../integrations/tmdb/client";
import { step } from "../../../log";
import type {
  Candidate,
  Clues,
  IdentificationResult,
  RetryRequest,
  ShareInput,
} from "../../shares/types";
import { authorsWords, commentsText } from "../comments";
import { confirmOnTmdb } from "../confirm-on-tmdb";
import { type DirectId, findDirectIds } from "../extractors/direct-ids";
import type { Link } from "../extractors/link";
import { readSharedPicture } from "../extractors/pictures";
import {
  type Guess,
  guessFromCaption,
  guessTitles,
  type Llm,
  type LlmInput,
} from "../guess-titles";
import { namesAWork } from "../names-a-work";

// TMDB stays a class: its tests replay recorded answers. The rest are plain
// functions, so a test hands in what the link, the LLM or the library answer.
export type IdentifyDeps = {
  tmdb: Tmdb;
  readLink: (url: string) => Promise<Link>;
  llm: Llm;
  libraryState: (type: Candidate["type"], tmdbId: number) => Promise<Candidate["libraryState"]>;
};

// How sure the LLM must be of every title of a caption to skip the video.
const SURE = 0.8;

// An IMDb/TMDB link is enough. Otherwise the shared link is read (a video, a
// post of pictures, a web page), the LLM names the works it shows, and TMDB
// confirms them. A video is only downloaded when its caption is not enough.
// Each step logs one line with the Share's id. A Retry always watches the
// video, and its hint goes to the LLM.
export async function identifyShare(
  shareId: string,
  input: ShareInput,
  deps: IdentifyDeps,
  { hint, again }: Pick<RetryRequest, "hint" | "again"> = {},
): Promise<IdentificationResult> {
  const { tmdb, readLink, libraryState } = deps;

  // 1. The shared link, or a link in the shared text, may be an IMDb or TMDB
  // page: certain, no LLM.
  const ids = findDirectIds(`${input.url ?? ""}\n${input.text ?? ""}`);
  if (ids.length > 0) {
    const candidates = await identifyByIds(shareId, ids, tmdb, libraryState);
    if (candidates.length > 0) {
      return {
        status: "READY",
        method: "DIRECT_ID",
        extractors: ["id-link"],
        clues: {},
        candidates,
      };
    }
  }

  // 2. A picture, or a text, without a link: it is all there is to read.
  const { url, text, image } = input;
  if (!url && image) {
    const images = [await readSharedPicture(image)];
    return askLlm(shareId, "image", { clues: { caption: text }, hint, images }, deps);
  }
  if (!url && !text) return { status: "NO_MATCH", extractors: [], clues: {}, candidates: [] };
  const fromText = () =>
    askLlm(shareId, "text", { clues: { caption: text }, hint, images: [] }, deps);
  if (!url) return fromText();

  // 3. A text sent with the link is its caption, as a bot reading Instagram's
  // messages gets it: when it names the works, the link is not even read.
  const textAsked = !again && !!text && namesAWork(text);
  let costUsd: number | undefined;
  if (textAsked) {
    const asked = await askCaption(shareId, { clues: { caption: text } }, deps);
    if (asked.result) return asked.result;
    costUsd = asked.costUsd;
  }

  // 4. The link is read: a video, an Instagram photo post or carousel, or any web page.
  // If it cannot be read, the text may do; else the Identification fails with the reason.
  const read = await step(
    shareId,
    "read",
    () => readLink(url),
    (link) => ({
      extractor: link.extractor,
      images: link.images.length,
      comments: link.comments?.length ?? 0,
      directIds: link.directIds?.length ?? 0,
    }),
  ).catch((error: Error) => error);
  if (read instanceof Error) {
    if (!text) throw read;
    return withCost(costUsd, await orFail(read, fromText()));
  }
  const clues: Clues = { caption: read.caption ?? text, author: read.author };
  const comments = commentsText(read.comments);

  // 5. A web page linking to IMDb or TMDB (Letterboxd, Wikipedia) names its work:
  // certain, no LLM.
  if (read.directIds && read.directIds.length > 0) {
    const candidates = await identifyByIds(shareId, read.directIds, tmdb, libraryState);
    if (candidates.length > 0) {
      return {
        status: "READY",
        method: "DIRECT_ID",
        extractors: [read.extractor],
        clues,
        candidates,
      };
    }
  }

  // 6. No video: the LLM reads the caption (and a page's text) and looks at the images.
  const { watch } = read;
  if (!watch) {
    const { images, firstImageInView } = read;
    const llmInput = { clues, hint, text: read.text, comments, images, firstImageInView };
    return withCost(costUsd, await askLlm(shareId, read.extractor, llmInput, deps));
  }

  // 7. A video whose caption, or its author's own comment, names the works is
  // not downloaded.
  const authorSaid = `${clues.caption ?? ""}\n${authorsWords(read.comments)}`;
  if (!again && !textAsked && namesAWork(authorSaid)) {
    const asked = await askCaption(shareId, { clues, comments }, deps);
    if (asked.result) return asked.result;
    costUsd = asked.costUsd;
  }

  // 8. Otherwise the LLM looks at its frames and listens to its sound. If it
  // cannot be downloaded (Instagram's login wall), its caption, comments and cover may do.
  const footage = await step(shareId, "watch", watch, ({ frames, audio }) => ({
    images: frames.length,
    audio: !!audio,
  })).catch((error: Error) => error);
  if (footage instanceof Error) {
    const images = (await read.pagePictures?.()) ?? [];
    if (!clues.caption && !comments && images.length === 0) throw footage;
    const fromCaption = askLlm(shareId, "caption", { clues, hint, comments, images }, deps);
    return withCost(costUsd, await orFail(footage, fromCaption));
  }
  const { frames, audio } = footage;
  const images = frames.map((frame) => frame.jpeg);
  const result = await askLlm(shareId, "video", { clues, hint, comments, images, audio }, deps);
  return withCost(costUsd, {
    ...result,
    // Kept to show on the Share's page; the full frames only served the LLM.
    frames: frames.map(({ atMs, thumbnail }) => ({ atMs, thumbnail })),
  });
}

// Asks the LLM about a caption alone. A result only when it is sure of every
// work and TMDB knows them all; what it cost either way.
async function askCaption(
  shareId: string,
  llmInput: Pick<LlmInput, "clues" | "comments">,
  deps: IdentifyDeps,
): Promise<{ result?: IdentificationResult; costUsd?: number }> {
  const { answer, costUsd } = await step(
    shareId,
    "llm-caption",
    () => guessFromCaption(llmInput, deps.llm),
    (reply) => ({ guesses: reply.answer.guesses.length, costUsd: reply.costUsd }),
  );
  const { guesses, reasoning } = answer;
  if (guesses.length === 0 || guesses.some((guess) => guess.confidence < SURE)) return { costUsd };
  const confirmed = await confirm(shareId, guesses, deps.tmdb);
  if (confirmed.length < guesses.length) return { costUsd };

  const candidates = await complete(shareId, confirmed, deps);
  return {
    costUsd,
    result: {
      status: "READY",
      method: "LLM",
      extractors: sourcesOf("caption", llmInput),
      clues: llmInput.clues,
      reasoning,
      candidates,
      llmCostUsd: costUsd,
    },
  };
}

// Asks the LLM about everything there is; TMDB confirms its guesses.
async function askLlm(
  shareId: string,
  extractor: string,
  llmInput: LlmInput,
  deps: IdentifyDeps,
): Promise<IdentificationResult> {
  const { answer, costUsd } = await step(
    shareId,
    "llm",
    () => guessTitles(llmInput, deps.llm),
    (reply) => ({ guesses: reply.answer.guesses.length, costUsd: reply.costUsd }),
  );
  const confirmed = await confirm(shareId, answer.guesses, deps.tmdb);
  const candidates = await complete(shareId, confirmed, deps);
  return {
    status: candidates.length > 0 ? "READY" : "NO_MATCH",
    method: "LLM",
    extractors: sourcesOf(extractor, llmInput),
    clues: llmInput.clues,
    reasoning: answer.reasoning,
    candidates,
    llmCostUsd: costUsd,
  };
}

// The comments show among the Sources when the LLM got some.
function sourcesOf(extractor: string, { comments }: Pick<LlmInput, "comments">): string[] {
  return comments ? [extractor, "comments"] : [extractor];
}

function confirm(shareId: string, guesses: Guess[], tmdb: Tmdb): Promise<Candidate[]> {
  return step(
    shareId,
    "tmdb",
    () => confirmOnTmdb(guesses, tmdb),
    (titles) => ({ candidates: titles.length }),
  );
}

// The Candidates with their title in the title language first, their keywords
// and their Library state.
async function complete(
  shareId: string,
  candidates: Candidate[],
  { tmdb, libraryState }: Pick<IdentifyDeps, "tmdb" | "libraryState">,
): Promise<Candidate[]> {
  const tagged = await addKeywords(shareId, await addFirstTitles(candidates, tmdb), tmdb);
  return checkLibrary(shareId, tagged, libraryState);
}

// What was found without the link or its video, if anything was. Otherwise the
// reason they could not be read says more than "no match".
async function orFail(
  reason: Error,
  attempt: Promise<IdentificationResult>,
): Promise<IdentificationResult> {
  const result = await attempt;
  if (result.candidates.length === 0) throw reason;
  return result;
}

// Adds what an earlier call to the LLM cost.
function withCost(costUsd: number | undefined, result: IdentificationResult): IdentificationResult {
  if (costUsd === undefined) return result;
  return { ...result, llmCostUsd: costUsd + (result.llmCostUsd ?? 0) };
}

// Asks Seerr whether each Candidate is already in the library. Seerr being down
// or not configured does not fail the Identification: Candidates stay ABSENT.
async function checkLibrary(
  shareId: string,
  candidates: Candidate[],
  libraryState: IdentifyDeps["libraryState"],
): Promise<Candidate[]> {
  try {
    return await step(shareId, "library-check", async () => {
      const checked: Candidate[] = [];
      for (const candidate of candidates) {
        checked.push({
          ...candidate,
          libraryState: await libraryState(candidate.type, candidate.tmdbId),
        });
      }
      return checked;
    });
  } catch {
    // Already logged by step().
    return candidates;
  }
}

async function identifyByIds(
  shareId: string,
  ids: DirectId[],
  tmdb: Tmdb,
  libraryState: IdentifyDeps["libraryState"],
): Promise<Candidate[]> {
  const found = await step(
    shareId,
    "direct-id",
    () => lookUpAll(ids, tmdb),
    (titles) => ({ candidates: titles.length }),
  );
  return complete(shareId, found, { tmdb, libraryState });
}

// The title in the settings' title language goes first, the other one is kept.
// A failure leaves the title as it is.
async function addFirstTitles(candidates: Candidate[], tmdb: Tmdb): Promise<Candidate[]> {
  const titled: Candidate[] = [];
  for (const candidate of candidates) {
    const first = await tmdb.firstTitle(candidate.type, candidate.tmdbId).catch(() => undefined);
    if (!first || first === candidate.title) titled.push(candidate);
    else titled.push({ ...candidate, title: first, localTitle: candidate.title });
  }
  return titled;
}

// TMDB's keywords of each Candidate, one call each: searches do not carry them.
// A failure only costs that Candidate's keywords, filled at the next start.
function addKeywords(shareId: string, candidates: Candidate[], tmdb: Tmdb): Promise<Candidate[]> {
  return step(
    shareId,
    "keywords",
    async () => {
      const tagged: Candidate[] = [];
      for (const candidate of candidates) {
        const keywords = await tmdb
          .keywords(candidate.type, candidate.tmdbId)
          .catch(() => undefined);
        tagged.push({ ...candidate, keywords });
      }
      return tagged;
    },
    (tagged) => ({ missing: tagged.filter((c) => c.keywords === undefined).length }),
  );
}

async function lookUpAll(ids: DirectId[], tmdb: Tmdb): Promise<Candidate[]> {
  const candidates: Candidate[] = [];
  for (const id of ids) {
    const title = await lookUp(id, tmdb);
    // The IMDb and TMDB links of one work (a Wikipedia page has both) give it once.
    const seen = candidates.some((c) => c.type === title?.type && c.tmdbId === title?.tmdbId);
    // A direct ID is certain: no confidence.
    if (title && !seen) candidates.push({ ...title, libraryState: "ABSENT" });
  }
  return candidates;
}

function lookUp(id: DirectId, tmdb: Tmdb) {
  if (id.source === "imdb") return tmdb.findByImdbId(id.id);
  if (id.type === "MOVIE") return tmdb.movie(id.id);
  return tmdb.show(id.id);
}
