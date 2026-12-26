import type { InstagramMessage } from "../../../integrations/instagram/client";

// What to identify in a message: a link (with its caption, when Meta gives it),
// a text, or a picture still to download.
export type MessageInput =
  | { url: string; text?: string }
  | { text: string }
  | { pictureUrl: string };

// A message holds one thing, usually: a shared reel or post, a picture, a video,
// or words. Words are a link, or the title of a film. Empty when Meta gives
// nothing to read (a like, a voice message, a reel of a private account).
export function inputsOf(message: InstagramMessage): MessageInput[] {
  const inputs: MessageInput[] = [];
  for (const share of message.shares?.data ?? []) {
    // The post's page, or the address of its file: both can be read.
    const url = share.url || share.link;
    const text = share.description?.trim() || share.name?.trim() || undefined;
    if (url && URL.canParse(url)) inputs.push({ url, text });
    else if (text) inputs.push({ text });
  }
  for (const { image_data, video_data } of message.attachments?.data ?? []) {
    if (image_data?.url) inputs.push({ pictureUrl: image_data.url });
    else if (video_data?.url) inputs.push({ url: video_data.url });
  }
  // A share may repeat its link as the message's text.
  if (inputs.length > 0) return inputs;

  const words = message.message?.trim();
  if (!words) return [];
  const url = words.match(/https?:\/\/[^\s<>"]+/i)?.[0];
  return [url && URL.canParse(url) ? { url } : { text: words }];
}
