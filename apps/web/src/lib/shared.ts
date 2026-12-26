// What Android's share sheet gives the installed web app (the manifest's
// share_target), as /share?title=…&text=…&url=….
export type Shared = { title?: string; text?: string; url?: string };

// What to send to Spotarr. Android has no field for a link: apps put it in the
// text, often among words ("Watch this reel https://…"). Those words say
// nothing of the film: only the link is sent. Without a link, the text is.
export function shareInputOf({
  title,
  text,
  url,
}: Shared): { url: string } | { text: string } | undefined {
  const all = [url, text, title].filter(Boolean).join("\n");
  const link = all.match(/https?:\/\/[^\s<>"]+/i)?.[0];
  // A sentence's punctuation right after the link is not part of it.
  if (link) return { url: link.replace(/[.,;:!?)\]]+$/, "") };
  const words = [title, text].filter(Boolean).join("\n").trim();
  if (words) return { text: words };
  return undefined;
}

// Where to go after the sign-in: a page of Spotarr only, never another site
// ("//evil.example", "/\\evil.example" are addresses of one).
export function safeNext(next: unknown): string | undefined {
  if (typeof next !== "string" || !/^\/(?![/\\])/.test(next)) return undefined;
  return next;
}
