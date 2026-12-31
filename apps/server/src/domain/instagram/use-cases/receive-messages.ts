import { senderOf } from "../../../integrations/instagram/client";
import { downloadImage } from "../../../integrations/web/page";
import { log } from "../../../log";
import { readSharedPicture } from "../../identification/extractors/pictures";
import type { RefractLibrary } from "../../refract/library";
import { instagramConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import type { ShareInput } from "../../shares/types";
import { createShare } from "../../shares/use-cases/create-share";
import type { InstagramInbox } from "../repository";
import { commandOf } from "../rules/command";
import { inputsOf, type MessageInput } from "../rules/inputs-of";
import type { InstagramMessage } from "../types";
import { answerCommand } from "./answer-command";
import { replyOnInstagram } from "./reply-on-instagram";

type Deps = {
  shares: ShareRepository;
  settings: SettingsRepository;
  inbox: InstagramInbox;
  refract: RefractLibrary;
};

// Makes a Share of each message the user sent to Spotarr's Instagram account.
// Only the user's own: anyone can write to an Instagram account, and each Share
// costs a call to the LLM. Each is answered once its Share is identified, now
// when the same reel already was. "add 2" is no Share: it is about the titles
// of a reply. Throws when Meta cannot say who wrote.
export async function receiveMessages(
  messages: InstagramMessage[],
  { shares, settings, inbox, refract }: Deps,
): Promise<void> {
  const current = await settings.get();
  const config = instagramConfigFrom(current);
  if (!config) return;

  for (const message of messages) {
    if (message.is_echo || (await inbox.has(message.mid))) continue;
    const sender = await senderOf(config, message.mid);
    if (sender?.username?.toLowerCase() !== current.instagram.sender.toLowerCase()) continue;

    const command = message.attachments?.length ? undefined : commandOf(message.text ?? "");
    if (command) {
      // Before, not after: Meta may send it again while Refract is slow.
      await inbox.add(message.mid);
      // A button says which list it was under, as a quote does.
      const quotedId = message.quick_reply?.payload ?? message.reply_to?.mid ?? undefined;
      const about = { recipientId: sender.id, quotedId };
      await answerCommand(command, about, { shares, settings, inbox, refract });
      continue;
    }

    const inputs = inputsOf(message);
    // What came, not what it holds: enough to understand a new shape.
    if (inputs.length === 0) log({ step: "instagram", unreadable: typesOf(message) });
    const shareIds: string[] = [];
    for (const input of inputs) {
      const shareInput = await toShareInput(input);
      if (!shareInput) continue;
      const shareId = await createShare(shareInput, shares, settings);
      log({ shareId, step: "instagram", received: Object.keys(input) });
      await inbox.addWaiting({ messageId: message.mid, recipientId: sender.id }, shareId);
      shareIds.push(shareId);
    }
    await inbox.add(message.mid);
    for (const shareId of shareIds) await replyOnInstagram(shareId, { shares, settings, inbox });
  }
}

// A picture is downloaded now: Meta's address for it stops working after a while.
// Undefined when it cannot be: the message would fail the same way again.
async function toShareInput(input: MessageInput): Promise<ShareInput | undefined> {
  if (!("pictureUrl" in input)) return input;
  try {
    return { image: await readSharedPicture(await downloadImage(input.pictureUrl)) };
  } catch (error) {
    log({ step: "instagram", error: String(error) });
    return undefined;
  }
}

function typesOf(message: InstagramMessage): string[] {
  return (message.attachments ?? []).map((attachment) => attachment.type);
}
