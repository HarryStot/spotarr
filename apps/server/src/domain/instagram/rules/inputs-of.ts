import type { InstagramMessage } from "../types";

// What to identify in a message: a link (with its caption, when Meta gives it),
// a text, or a picture still to download.
export type MessageInput =
  | { url: string; text?: string }
  | { text: string }
  | { pictureUrl: string };

// Attachments with no picture nor video to look at.
const UNREADABLE = ["audio", "file"];

// A message holds one thing, usually: a shared reel or post, a picture, a video,
// or words. Words are a link, or the title of a film. Empty when there is
// nothing to read (a like, a voice message).
export function inputsOf(message: InstagramMessage): MessageInput[] {
  const inputs: MessageInput[] = [];
  for (const { type, payload } of message.attachments ?? []) {
    if (UNREADABLE.includes(type)) continue;
    // A reel's page, or the address of a file: both can be read.
    const url = payload?.url;
    const text = payload?.title?.trim() || undefined;
    if (url && URL.canParse(url)) {
      inputs.push(type === "image" ? { pictureUrl: url } : { url, text });
    } else if (text) inputs.push({ text });
  }
  if (inputs.length > 0) return inputs;

  const words = message.text?.trim();
  if (!words) return [];
  const url = words.match(/https?:\/\/[^\s<>"]+/i)?.[0];
  return [url && URL.canParse(url) ? { url } : { text: words }];
}
