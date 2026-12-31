import { sendMessage } from "../../../integrations/instagram/client";
import { refractLibrary } from "../../../integrations/refract/client";
import { log } from "../../../log";
import { instagramConfigFrom, refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import type { Candidate, Share } from "../../shares/types";
import { listWatchLinks } from "../../streaming/use-cases/list-watch-links";
import type { InstagramInbox } from "../repository";
import { buttonsFor } from "../rules/buttons";
import { type ReplyTitle, replyText } from "../rules/reply-text";

type Deps = { shares: ShareRepository; settings: SettingsRepository; inbox: InstagramInbox };

// Answers the Instagram messages waiting for this Share, once its Identification
// ended. Never throws: a reply that cannot be sent is logged, the Share is fine.
export async function replyOnInstagram(
  shareId: string,
  { shares, settings, inbox }: Deps,
): Promise<void> {
  try {
    const share = await shares.get(shareId);
    if (!share || ["QUEUED", "PROCESSING"].includes(share.identification.status)) return;
    const config = instagramConfigFrom(await settings.get());
    if (!config) return;

    // Taken before sending: a message is answered once, or not at all.
    const waiting = await inbox.takeWaiting(shareId);
    if (waiting.length === 0) return;
    const hasRefract = refractConfigFrom(await settings.get()) !== undefined;
    const titles = await titlesOf(share, settings);
    const { text, shown } = replyText(share, titles);
    const statuses = titles.slice(0, shown.length).map((title) => title.refractStatus);
    const buttons = hasRefract ? buttonsFor(statuses) : [];
    for (const { messageId, recipientId } of waiting) {
      const quickReplies = buttons.map((title) => ({ title, payload: messageId }));
      const replyId = await sendMessage(config, recipientId, text, quickReplies);
      await inbox.addList(replyId, { messageId, shareId, titles: shown });
    }
    log({ shareId, step: "instagram", replied: waiting.length });
  } catch (error) {
    log({ shareId, step: "instagram", error: String(error) });
  }
}

// Without what Refract or a streaming service fails to say.
async function titlesOf(share: Share, settings: SettingsRepository): Promise<ReplyTitle[]> {
  if (share.candidates.length === 0) return [];
  const config = refractConfigFrom(await settings.get());
  const onRefract = config ? await refractLibrary(config).catch(() => []) : [];
  const isSame = (candidate: Candidate) => (title: { tmdbId: number; type: string }) =>
    title.tmdbId === candidate.tmdbId && title.type === candidate.type;

  return Promise.all(
    share.candidates.map(async (candidate) => {
      const links = await listWatchLinks(settings, candidate.type, candidate.tmdbId).catch(
        () => [],
      );
      return {
        candidate,
        platforms: links.map((link) => link.name),
        refractStatus: onRefract.find(isSame(candidate))?.status,
      };
    }),
  );
}
