import type { Handler } from "hono";
import type { InstagramInbox } from "../domain/instagram/repository";
import { InstagramEventsSchema } from "../domain/instagram/types";
import { receiveMessages } from "../domain/instagram/use-cases/receive-messages";
import type { RefractLibrary } from "../domain/refract/library";
import type { SettingsRepository } from "../domain/settings/repository";
import type { ShareRepository } from "../domain/shares/repository";
import { sameSecret } from "./auth";

// GET /instagram/webhook: Meta checks the address once, when it is entered in
// the Meta app. It sends the verify token, and wants its challenge back.
export function verifyInstagramWebhook(settings: SettingsRepository): Handler {
  return async (c) => {
    const { instagramVerifyToken } = (await settings.get()).access;
    const given = c.req.query("hub.verify_token");
    if (!given || !sameSecret(given, instagramVerifyToken)) return c.text("wrong token", 403);
    return c.text(c.req.query("hub.challenge") ?? "");
  };
}

// POST /instagram/webhook: messages sent to Spotarr's Instagram account. Behind
// Meta's signature. An error answers 500: Meta sends the messages again later.
export function instagramWebhook(deps: {
  shares: ShareRepository;
  settings: SettingsRepository;
  inbox: InstagramInbox;
  refract: RefractLibrary;
}): Handler {
  return async (c) => {
    const events = InstagramEventsSchema.safeParse(await c.req.json().catch(() => undefined));
    // Meta's Test button sends another shape: nothing to read, and no error.
    if (!events.success) return c.json({ ok: true });

    const messages = events.data.entry
      .flatMap((entry) => entry.messaging ?? [])
      .flatMap((event) => event.message ?? []);
    await receiveMessages(messages, deps);
    return c.json({ ok: true });
  };
}

// GET /instagram/privacy: Meta publishes no app without a privacy policy, and
// an app must be published to receive messages.
export const instagramPrivacy: Handler = (c) => c.html(PRIVACY);

const PRIVACY = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Privacy policy</title>
<style>body{font:16px/1.6 system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px}</style>
</head>
<body>
<h1>Privacy policy</h1>
<p>This is a personal, non-commercial app used by its owner only. It connects one Instagram account to Spotarr, a program the owner runs at home, to find which film or TV show a reel is about.</p>
<h2>What it receives</h2>
<p>The messages sent to that Instagram account: the sender's Instagram username, the message's text, and the shared reel, post or picture.</p>
<h2>What it does with them</h2>
<p>Only the owner's own messages are used, and answered with the titles found; the others are ignored and not kept. What the owner shared (the video or picture, its caption and its public comments) is sent to the AI service the owner chose, to name the film or show, and the titles found are looked up on TMDB. Nothing is sold, and nothing is used for advertising.</p>
<h2>What is kept</h2>
<p>The list of links shared and titles found stays on the owner's computer until the owner deletes it.</p>
<h2>Deleting your data</h2>
<p>Nothing is kept about anyone but the owner. To ask about it, write to this Instagram account.</p>
</body>
</html>`;
