import { z } from "zod";

// A message as Meta sends it to the webhook. A shared reel is an attachment of
// type "ig_reel", with its link and its caption (`title`), seen on 2026-12-29.
// Meta documents little of it: every field may be missing.
const InstagramMessageSchema = z.object({
  mid: z.string(),
  // Spotarr's own replies come back through the webhook, marked so.
  is_echo: z.boolean().nullish(),
  text: z.string().nullish(),
  // The message this one answers, when the user quotes it.
  reply_to: z.object({ mid: z.string().nullish() }).nullish(),
  // A button tapped under a reply: `text` is its title.
  quick_reply: z.object({ payload: z.string().nullish() }).nullish(),
  attachments: z
    .array(
      z.object({
        type: z.string(),
        payload: z.object({ url: z.string().nullish(), title: z.string().nullish() }).nullish(),
      }),
    )
    .nullish(),
});
export type InstagramMessage = z.infer<typeof InstagramMessageSchema>;

// What Meta posts: several messages may come at once. An event with no message
// (a reaction, a message read) is not for Spotarr.
export const InstagramEventsSchema = z.object({
  entry: z.array(
    z.object({
      messaging: z.array(z.object({ message: InstagramMessageSchema.nullish() })).nullish(),
    }),
  ),
});
