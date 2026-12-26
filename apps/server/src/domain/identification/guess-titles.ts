import { z } from "zod";
import { audioPart, type ChatMessage, imagePart } from "../../integrations/llm/client";
import type { Clues } from "../shares/types";

// The answer the LLM must give, sent to it as a strict JSON schema.
// Titles are guesses: TMDB confirms them.
const GuessSchema = z.object({
  title: z.string(),
  originalTitle: z.string().nullable(),
  year: z.int().nullable().describe("Release year"),
  originalLanguage: z
    .string()
    .nullable()
    .describe("ISO 639-1 code of the work's original language, e.g. fr, en, ko"),
  type: z.enum(["movie", "tv"]),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
});
export type Guess = z.infer<typeof GuessSchema>;

export const AnswerSchema = z.object({
  reasoning: z
    .string()
    .describe("Two or three sentences, in French, on what gave the answer away."),
  guesses: z.array(GuessSchema).max(10),
});
export type Answer = z.infer<typeof AnswerSchema>;

// The LLM's answer, and what it cost when its provider says.
export type LlmReply = { answer: Answer; costUsd?: number };
export type Llm = (messages: ChatMessage[]) => Promise<LlmReply>;

const INSTRUCTIONS = `You identify films and TV shows from what someone shared: usually a short social media video, sometimes a post of pictures (a photo or a carousel) or a web page.
For a video, you get the caption, the author, frames taken across the video, and usually its sound. The person speaking often says the title out loud: listen for it. On-screen text, posters and actors' faces are good clues too.
For a web page, you get its title and description as the caption, its site as the author, its text and its pictures (posters, stills, the share picture). Name the works the page is about, not every work it mentions in passing.

Rules:
- One candidate per work when the share presents several (a "5 films to watch" video gives 5 candidates).
- When a single work is uncertain, give up to 3 guesses, the most likely first.
- Prefer the original title and the release year: they are used to search TMDB.
- Never invent a work: an empty list is a valid answer.
- A hint from the person who shared the video corrects an earlier wrong answer: follow it.`;

const CAPTION_INSTRUCTIONS = `You identify films and TV shows from the caption of a social media video. You cannot see the video: someone will watch it if the caption is not enough.

Give the works only when the caption alone settles it:
- it names, in words, every work the video is about;
- a work it only compares to ("if you liked Inception"), tags among many hashtags or mentions in passing is not one the video is about;
- a list announced but not given in full ("5 films to watch", with two named), or a caption cut mid-list, is not enough;
- a plot, an actor or a guess of yours is not enough.
Otherwise answer an empty list of guesses. When in doubt, answer an empty list.
Prefer the original title and the release year: they are used to search TMDB.`;

// What the LLM gets: a video's frames and sound, a post's pictures, or a web
// page's text and pictures, and the hint given with a Retry.
export type LlmInput = {
  clues: Clues;
  hint?: string;
  text?: string;
  images: Uint8Array[];
  audio?: Uint8Array;
  // The first image is the carousel's picture the person shared the link from.
  firstImageInView?: boolean;
};

// Asks the LLM which works the video shows, from what it reads, sees and hears.
// `today` matters: without it the LLM dates a film released this year to the
// years it knows, and TMDB then finds a namesake ("Kraken" 2024 → "Kraken Mare").
export async function guessTitles(
  { clues, hint, text, images, audio, firstImageInView }: LlmInput,
  llm: Llm,
  today = new Date(),
): Promise<LlmReply> {
  return llm([
    {
      role: "system",
      content: `${INSTRUCTIONS}\n\n${dateNote(today)}`,
    },
    {
      role: "user",
      content: [
        {
          type: "text",
          text: cluesText(clues, hint, text, firstImageInView),
        },
        ...images.map(imagePart),
        ...(audio ? [audioPart(audio)] : []),
      ],
    },
  ]);
}

// Asks the LLM which works a video's caption names, without the video. No guess
// means that the caption is not enough.
export async function guessFromCaption(
  clues: Clues,
  llm: Llm,
  today = new Date(),
): Promise<LlmReply> {
  return llm([
    { role: "system", content: `${CAPTION_INSTRUCTIONS}\n\n${dateNote(today)}` },
    { role: "user", content: cluesText(clues, undefined, undefined, undefined) },
  ]);
}

function dateNote(today: Date): string {
  return `Today is ${today.toISOString().slice(0, 10)}. Recent releases exist that you may know little about: trust what the share says and shows.`;
}

function cluesText(
  clues: Clues,
  hint: string | undefined,
  pageText: string | undefined,
  firstImageInView: boolean | undefined,
): string {
  let text = `Caption: ${clues.caption ?? "(none)"}\nAuthor: ${clues.author ?? "(unknown)"}`;
  if (pageText) text += `\nPage text:\n${pageText}`;
  if (firstImageInView) {
    text +=
      "\nThe person shared this carousel while looking at the first picture: its work comes first.";
  }
  if (hint) text += `\nHint from the person who shared it: ${hint}`;
  return text;
}
