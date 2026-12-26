import {
  type InstagramMessage,
  instagramAccount,
  messagesWith,
} from "../../../integrations/instagram/client";
import { downloadImage } from "../../../integrations/web/page";
import { log } from "../../../log";
import { readSharedPicture } from "../../identification/extractors/pictures";
import { instagramConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import { createShare } from "../../shares/use-cases/create-share";
import type { InstagramInbox } from "../repository";
import { inputsOf, type MessageInput } from "../rules/inputs-of";

type Deps = { shares: ShareRepository; settings: SettingsRepository; inbox: InstagramInbox };

// Reads what the user sent to Spotarr's Instagram account since the last time,
// and makes a Share of each. Only the user's own messages: anyone can write to
// an Instagram account, and each Share costs a call to the LLM.
export async function receiveMessages({ shares, settings, inbox }: Deps): Promise<void> {
  const current = await settings.get();
  const config = instagramConfigFrom(current);
  if (!config) return;

  const { sender } = current.instagram;
  const messages = await messagesWith(config, await instagramAccount(config), sender);
  // Oldest first, as they were sent.
  for (const message of messages.reverse()) {
    if (message.from?.username?.toLowerCase() !== sender.toLowerCase()) continue;
    if (await inbox.has(message.id)) continue;
    const inputs = inputsOf(message);
    // Which fields came, not what they hold: enough to understand a new shape.
    if (inputs.length === 0) log({ step: "instagram", unreadable: fieldsOf(message) });
    for (const input of inputs) {
      const shareId = await createShare(await toShareInput(input), shares, settings);
      log({ shareId, step: "instagram", received: Object.keys(input) });
    }
    await inbox.add(message.id);
  }
}

// A picture is downloaded now: Meta's address for it stops working after a while.
async function toShareInput(input: MessageInput) {
  if (!("pictureUrl" in input)) return input;
  return { image: await readSharedPicture(await downloadImage(input.pictureUrl)) };
}

function fieldsOf(message: InstagramMessage): string[] {
  return Object.entries(message)
    .filter(([, value]) => value)
    .map(([name]) => name);
}

let running = false;

// For the timer: one reading at a time, and an error is logged, never thrown.
// The messages not read yet are tried again the next time.
export async function receiveMessagesInBackground(deps: Deps): Promise<void> {
  if (running) return;
  running = true;
  try {
    await receiveMessages(deps);
  } catch (error) {
    log({ step: "instagram", error: String(error) });
  } finally {
    running = false;
  }
}
