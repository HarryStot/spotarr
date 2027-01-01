import { QuotaError, SpotarrError } from "../../errors";
import {
  createRefractList,
  putInRefractList,
  type RefractConfig,
  type RefractTitle,
  refractLibrary,
  refractListItems,
  refractLists,
  sameName,
} from "../../integrations/refract/client";
import type { Tmdb } from "../../integrations/tmdb/client";
import { log } from "../../log";
import { refractConfigFrom, tmdbFrom } from "../settings/adapters";
import type { SettingsRepository } from "../settings/repository";
import type { Settings } from "../settings/schema";
import { listOfGenres } from "./rules/list-of-genres";
import { listsOf } from "./rules/lists-of";

// How many titles TMDB is asked about at once.
const TMDB_AT_ONCE = 8;

type SortTitle = { refractId: string; title: string; year?: number; lists: string[] };

type Progress = {
  step: "IDLE" | "PREPARING" | "READY" | "SORTING" | "DONE" | "FAILED";
  done: number;
  total: number;
  titles: SortTitle[];
  alreadySorted: number;
  error: string;
};

const IDLE: Progress = {
  step: "IDLE",
  done: 0,
  total: 0,
  titles: [],
  alreadySorted: 0,
  error: "",
};

// Sorts the titles of the user's Refract library that are in no list yet. Two
// steps, each started by a click: finding their lists changes nothing, then
// filling the lists takes minutes, as Refract takes few calls a minute. Both go
// on without the page, which asks for the progress. Kept in memory: after a
// restart, preparing again skips what was sorted.
export class RefractSort {
  #settings: SettingsRepository;
  #waitMs: (until: Date) => number;
  #progress = IDLE;
  #stopAsked = false;

  // The tests give their own `waitMs`, not to wait a minute.
  constructor(
    settings: SettingsRepository,
    waitMs = (until: Date) => Math.max(0, until.getTime() - Date.now()),
  ) {
    this.#settings = settings;
    this.#waitMs = waitMs;
  }

  progress(): Progress {
    return this.#progress;
  }

  // Finds a list for each title that is in none. Answers at once.
  async prepare(): Promise<void> {
    const settings = await this.#settings.get();
    const config = configFrom(settings);
    this.#refuseWhileRunning();
    this.#progress = { ...IDLE, step: "PREPARING" };
    this.#inBackground(this.#findLists(config, settings));
  }

  // Puts the titles in the lists found, but for those the user left out.
  async start(skipped: { lists: string[]; refractIds: string[] }): Promise<void> {
    const config = configFrom(await this.#settings.get());
    this.#refuseWhileRunning();
    if (this.#progress.step !== "READY") {
      throw new SpotarrError("invalid_input", "Find the lists first");
    }
    const titles = this.#progress.titles
      .filter((title) => !skipped.refractIds.includes(title.refractId))
      .map((title) => ({
        ...title,
        lists: title.lists.filter((list) => !skipped.lists.includes(list)),
      }))
      .filter((title) => title.lists.length > 0);
    this.#stopAsked = false;
    this.#progress = { ...this.#progress, step: "SORTING", done: 0, total: titles.length, titles };
    this.#inBackground(this.#fillLists(config, titles));
  }

  // After the title being sorted.
  stop(): void {
    this.#stopAsked = true;
  }

  #refuseWhileRunning(): void {
    const { step } = this.#progress;
    if (step === "PREPARING" || step === "SORTING") {
      throw new SpotarrError("busy", "Refract is being sorted already");
    }
  }

  #inBackground(work: Promise<void>): void {
    work.catch((error) => {
      log({ step: "refract sort", error: String(error) });
      const message = error instanceof Error ? error.message : String(error);
      this.#progress = { ...this.#progress, step: "FAILED", error: message };
    });
  }

  async #findLists(config: RefractConfig, settings: Settings): Promise<void> {
    const library = await refractLibrary(config);
    const lists = await refractLists(config);
    const sorted = new Set<string>();
    for (const list of lists) {
      for (const id of await refractListItems(config, list.id)) sorted.add(id);
    }
    const unsorted = library.filter((title) => !sorted.has(title.refractId));
    const alreadySorted = library.length - unsorted.length;
    this.#progress = { ...this.#progress, total: unsorted.length, alreadySorted };

    const tmdb = tmdbFrom(settings);
    const names = lists.map((list) => list.name);
    const titles: SortTitle[] = [];
    for (let i = 0; i < unsorted.length; i += TMDB_AT_ONCE) {
      const some = unsorted.slice(i, i + TMDB_AT_ONCE);
      titles.push(
        ...(await Promise.all(some.map((title) => findListsOf(title, tmdb, settings, names)))),
      );
      this.#progress = { ...this.#progress, done: titles.length };
    }
    this.#progress = { ...this.#progress, step: "READY", titles };
  }

  async #fillLists(config: RefractConfig, titles: SortTitle[]): Promise<void> {
    const lists = await this.#patiently(() => refractLists(config));
    for (const title of titles) {
      for (const name of title.lists) {
        let list = lists.find((one) => sameName(one.name, name));
        if (!list) {
          list = await this.#patiently(() => createRefractList(config, name));
          lists.push(list);
        }
        const { id } = list;
        await this.#patiently(() => putInRefractList(config, id, title.refractId));
      }
      this.#progress = { ...this.#progress, done: this.#progress.done + 1 };
      // Between two titles: one in half of its lists would be skipped next time.
      if (this.#stopAsked) break;
    }
    log({ step: "refract sort", done: this.#progress.done, total: titles.length });
    this.#progress = { ...this.#progress, step: "DONE" };
  }

  // Refract takes few calls a minute: wait when it says so, then ask again.
  async #patiently<T>(ask: () => Promise<T>): Promise<T> {
    while (true) {
      try {
        return await ask();
      } catch (error) {
        if (!(error instanceof QuotaError)) throw error;
        await Bun.sleep(this.#waitMs(error.retryAt));
      }
    }
  }
}

// The lists chosen for the title's keywords in the settings; without any, the
// one of its genres.
async function findListsOf(
  { refractId, tmdbId, type, title, year }: RefractTitle,
  tmdb: Tmdb,
  settings: Settings,
  existing: string[],
): Promise<SortTitle> {
  const keywords = await tmdb.keywords(type, tmdbId);
  const lists = listsOf({ keywords }, settings.refractLists.lists);
  if (lists.length === 0) {
    const list = listOfGenres(await tmdb.englishGenres(type, tmdbId));
    if (list) lists.push(list);
  }
  // Under the name the user gave it on Refract: "Romance" for "Romance ❤️".
  const named = lists.map((list) => existing.find((name) => sameName(name, list)) ?? list);
  return { refractId, title, year, lists: [...new Set(named)] };
}

function configFrom(settings: Settings): RefractConfig {
  const config = refractConfigFrom(settings);
  if (config) return config;
  throw new SpotarrError("not_configured", "Refract's key is not set (Settings → Connections)");
}
