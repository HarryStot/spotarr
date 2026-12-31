import { sendMessage } from "../../../integrations/instagram/client";
import { log } from "../../../log";
import type { RefractLibrary } from "../../refract/library";
import { addToRefract } from "../../refract/use-cases/add-to-refract";
import { markWatched } from "../../refract/use-cases/mark-watched";
import { instagramConfigFrom, refractConfigFrom } from "../../settings/adapters";
import type { SettingsRepository } from "../../settings/repository";
import type { ShareRepository } from "../../shares/repository";
import type { InstagramInbox, ListedTitle, TitleList } from "../repository";
import { buttonsFor } from "../rules/buttons";
import type { Command } from "../rules/command";

type Deps = {
  shares: ShareRepository;
  settings: SettingsRepository;
  inbox: InstagramInbox;
  refract: RefractLibrary;
};

// Does what the user asks about a reply's titles, on Refract, then says what was
// done, with buttons for what is left. The reply is the one quoted, or the last
// one. Never throws, so that Meta
// does not send the command again.
export async function answerCommand(
  command: Command,
  { recipientId, quotedId }: { recipientId: string; quotedId?: string },
  deps: Deps,
): Promise<void> {
  try {
    const config = instagramConfigFrom(await deps.settings.get());
    if (!config) return;
    const list = await deps.inbox.findList(quotedId);
    const answer = await answerTo(command, list, quotedId, deps);
    const buttons = list ? await buttonsLeft(list, deps) : [];
    await sendMessage(config, recipientId, answer, buttons);
  } catch (error) {
    log({ step: "instagram", command: command.verb, error: String(error) });
  }
}

// What can still be changed for this list, now. Nothing while Refract is not set.
async function buttonsLeft(list: TitleList, { settings, refract }: Deps) {
  if (!refractConfigFrom(await settings.get())) return [];
  const onRefract = await refract.titlesOrNone();
  const statuses = list.titles.map(
    ({ tmdbId, type }) => onRefract.find((t) => t.tmdbId === tmdbId && t.type === type)?.status,
  );
  return buttonsFor(statuses).map((title) => ({ title, payload: list.messageId }));
}

async function answerTo(
  { verb, which }: Command,
  list: TitleList | undefined,
  quotedId: string | undefined,
  deps: Deps,
): Promise<string> {
  // Never another list than the one quoted: it would change the wrong titles.
  if (!list && quotedId) return "I have no titles for that message. Answer one of my lists.";
  if (!list) return "Send me a reel first.";
  const { titles } = list;
  if (titles.length === 0) return "I found no title in that one.";

  // Several titles and no number: asking is safer than taking them all.
  if (which === undefined && titles.length > 1) {
    return `🤔 Which ones? Answer "${verb} 1 2" or "${verb} all".`;
  }
  const numbers = Array.isArray(which) ? which : titles.map((_, i) => i + 1);
  const chosen: ListedTitle[] = [];
  for (const number of numbers) {
    const title = titles[number - 1];
    if (!title) return `There is no number ${number}: nothing was changed.`;
    chosen.push(title);
  }

  const answer =
    verb === "add" ? await addAll(chosen, list.shareId, deps) : await markAll(chosen, deps);
  // The web UI shows it at once.
  deps.refract.forget();
  return answer;
}

async function addAll(titles: ListedTitle[], shareId: string, deps: Deps): Promise<string> {
  const added: string[] = [];
  const known: string[] = [];
  const failed: string[] = [];
  // The titles put in each list.
  const byList = new Map<string, string[]>();
  let reason = "";
  for (const title of titles) {
    try {
      const result = await addToRefract(shareId, title, deps);
      (result.added ? added : known).push(title.title);
      for (const list of result.lists) {
        byList.set(list, [...(byList.get(list) ?? []), title.title]);
      }
    } catch (error) {
      failed.push(title.title);
      reason = messageOf(error);
    }
  }
  return linesOf([
    ["🔖 Added to your list", added],
    ["👌 Already on Refract", known],
    ...[...byList].map(([list, inIt]): [string, string[]] => [`📁 In ${list}`, inIt]),
    [`⚠️ Not added (${reason})`, failed],
  ]);
}

async function markAll(titles: ListedTitle[], { settings }: Deps): Promise<string> {
  const watched: string[] = [];
  const failed: string[] = [];
  let reason = "";
  for (const title of titles) {
    try {
      await markWatched(title, settings);
      watched.push(title.title);
    } catch (error) {
      failed.push(title.title);
      reason = messageOf(error);
    }
  }
  return linesOf([
    ["✅ Marked as watched", watched],
    [`⚠️ Not marked (${reason})`, failed],
  ]);
}

// "🔖 Added to your list: Heat, Ronin", one line per outcome that happened.
function linesOf(outcomes: [string, string[]][]): string {
  return outcomes
    .filter(([, titles]) => titles.length > 0)
    .map(([outcome, titles]) => `${outcome}: ${titles.join(", ")}`)
    .join("\n");
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
