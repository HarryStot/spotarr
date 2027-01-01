import { z } from "zod";
import { QuotaError, SpotarrError } from "../../errors";

// A personal key of Refract (https://getrefract.app/developers), "rfk_…", with
// the scopes library:read, library:write, lists:read and lists:write.
export type RefractConfig = { apiKey: string };

const API = "https://getrefract.app/v1";

const Found = z.object({ data: z.array(z.object({ ids: z.object({ refract: z.string() }) })) });
const LibraryPage = z.object({
  data: z.array(
    z.object({
      type: z.string(),
      ids: z.object({ refract: z.string(), tmdb: z.number().nullable() }),
      title: z.string(),
      year: z.number().nullish(),
      status: z.string(),
    }),
  ),
  next_cursor: z.string().nullish(),
  has_more: z.boolean(),
});
const ListSchema = z.object({ id: z.string(), name: z.string(), is_smart: z.boolean() });
export type RefractList = z.infer<typeof ListSchema>;
const ListsPage = z.object({
  data: z.array(ListSchema),
  next_cursor: z.string().nullable(),
  has_more: z.boolean(),
});
const ListItemsPage = z.object({
  data: z.array(z.object({ ids: z.object({ refract: z.string() }) })),
  next_cursor: z.string().nullish(),
  has_more: z.boolean(),
});
const Problem = z.object({ code: z.string() });

// `status` is Refract's word: "planned" is the watchlist, "completed" is watched…
// `refractId` is the title's own id there.
export type RefractTitle = {
  refractId: string;
  tmdbId: number;
  type: "MOVIE" | "TV";
  title: string;
  year?: number;
  status: string;
};

// Every movie and TV show the user has on Refract, 200 at a time: it has no way
// to ask for the status of a few TMDB ids at once.
export async function refractLibrary(config: RefractConfig): Promise<RefractTitle[]> {
  const titles: RefractTitle[] = [];
  let cursor = "";
  while (true) {
    const answer = await call(config, "GET", `/library?limit=200${cursor && `&cursor=${cursor}`}`);
    if (!answer.ok) throw await refusal(answer);
    const page = LibraryPage.parse(await answer.json());
    for (const { type, ids, title, year, status } of page.data) {
      if (ids.tmdb === null) continue;
      const found = {
        refractId: ids.refract,
        tmdbId: ids.tmdb,
        title,
        year: year ?? undefined,
        status,
      };
      // Refract tracks games too.
      if (type === "movie") titles.push({ ...found, type: "MOVIE" });
      if (type === "show") titles.push({ ...found, type: "TV" });
    }
    if (!page.has_more || !page.next_cursor) return titles;
    cursor = page.next_cursor;
  }
}

// Puts a title on Refract's watchlist. `added` is false when Refract already had
// it, there or with another status (watching, watched), which it keeps. `id` is
// the title's on Refract.
export async function addToRefractWatchlist(
  config: RefractConfig,
  title: { tmdbId: number; type: "MOVIE" | "TV" },
): Promise<{ id: string; added: boolean }> {
  const id = await refractIdOf(config, title);
  const answer = await call(config, "PUT", `/watchlist/${id}`);
  if (answer.ok) return { id, added: answer.status === 201 };
  if ((await codeOf(answer.clone())) === "IN_LIBRARY") return { id, added: false };
  throw await refusal(answer);
}

// The lists the user made. A smart list fills itself from its filters: nothing
// can be put in it.
export async function refractLists(config: RefractConfig): Promise<RefractList[]> {
  const lists: RefractList[] = [];
  let cursor = "";
  while (true) {
    const answer = await call(config, "GET", `/lists?limit=200${cursor && `&cursor=${cursor}`}`);
    if (!answer.ok) throw await refusal(answer);
    const page = ListsPage.parse(await answer.json());
    lists.push(...page.data.filter((list) => !list.is_smart));
    if (!page.has_more || !page.next_cursor) return lists;
    cursor = page.next_cursor;
  }
}

// The titles in a list, by their ids on Refract.
export async function refractListItems(config: RefractConfig, listId: string): Promise<string[]> {
  const ids: string[] = [];
  let cursor = "";
  while (true) {
    const path = `/lists/${encodeURIComponent(listId)}/items?limit=200`;
    const answer = await call(config, "GET", path + (cursor && `&cursor=${cursor}`));
    if (!answer.ok) throw await refusal(answer);
    const page = ListItemsPage.parse(await answer.json());
    ids.push(...page.data.map((item) => item.ids.refract));
    if (!page.has_more || !page.next_cursor) return ids;
    cursor = page.next_cursor;
  }
}

// Puts a title, by its id on Refract, in each of these lists. A list that does
// not exist is created, private. Gives the lists' names as Refract has them.
export async function addToRefractLists(
  config: RefractConfig,
  titleId: string,
  names: string[],
): Promise<string[]> {
  const existing = await refractLists(config);
  const filled: string[] = [];
  for (const name of names) {
    const known = existing.find((list) => sameName(list.name, name));
    const list = known ?? (await createRefractList(config, name));
    await putInRefractList(config, list.id, titleId);
    filled.push(list.name);
  }
  return filled;
}

export async function putInRefractList(
  config: RefractConfig,
  listId: string,
  titleId: string,
): Promise<void> {
  const path = `/lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(titleId)}`;
  const answer = await call(config, "PUT", path);
  // Another edition of the title may be there: as good as this one.
  const isThere = answer.status === 409;
  if (!answer.ok && !isThere) throw await refusal(answer);
}

// A new list, private.
export async function createRefractList(config: RefractConfig, name: string): Promise<RefractList> {
  const answer = await call(config, "POST", "/lists", { name });
  if (!answer.ok) throw await refusal(answer);
  return ListSchema.parse(await answer.json());
}

// "xmas" is the list "XMas 🎄": only letters and digits count.
export function sameName(a: string, b: string): boolean {
  const plain = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "") || name;
  return plain(a) === plain(b);
}

// Marks a title as watched, as Refract's own status picker does: a movie gets a
// first watch, dated now. A TV show with episodes to come cannot be "completed":
// it is "up_to_date".
export async function markWatchedOnRefract(
  config: RefractConfig,
  title: { tmdbId: number; type: "MOVIE" | "TV" },
): Promise<void> {
  const path = `/library/${await refractIdOf(config, title)}`;
  let answer = await call(config, "PUT", path, { status: "completed" });
  if (answer.status === 422 && title.type === "TV") {
    answer = await call(config, "PUT", path, { status: "up_to_date" });
  }
  if (!answer.ok) throw await refusal(answer);
}

// Refract names titles by its own ids: ask for the one of this TMDB id. A title
// nobody tracks yet is created there, which can take a while.
async function refractIdOf(
  config: RefractConfig,
  title: { tmdbId: number; type: "MOVIE" | "TV" },
): Promise<string> {
  const kind = title.type === "TV" ? "show" : "movie";
  const search = await call(config, "GET", `/search/tmdb/${title.tmdbId}?type=${kind}`);
  if (!search.ok) throw await refusal(search);
  const id = Found.parse(await search.json()).data[0]?.ids.refract;
  if (!id) throw new SpotarrError("not_found", "Refract does not know this title");
  return encodeURIComponent(id);
}

function call(
  { apiKey }: RefractConfig,
  method: "GET" | "PUT" | "POST",
  path: string,
  body?: object,
): Promise<Response> {
  return fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(body && { "Content-Type": "application/json" }),
      // Refract asks for one, to know a request sent twice.
      ...(method === "POST" && { "Idempotency-Key": crypto.randomUUID() }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  }).catch(unreachable);
}

// Refract's errors carry a stable code: application/problem+json.
async function codeOf(res: Response): Promise<string | undefined> {
  const problem = Problem.safeParse(await res.json().catch(() => undefined));
  return problem.data?.code;
}

async function refusal(res: Response): Promise<SpotarrError> {
  if (res.status === 401) {
    return new SpotarrError("unavailable", "Refract refused the key: create a new one in Refract");
  }
  if (res.status === 403) {
    return new SpotarrError(
      "unavailable",
      "Refract's key lacks a right: it needs library and lists, read and write",
    );
  }
  if (res.status === 429) {
    // In seconds. Refract counts calls by the minute.
    const seconds = Number(res.headers.get("Retry-After")) || 60;
    return new QuotaError(
      "Refract wants fewer calls: try again in a minute",
      new Date(Date.now() + seconds * 1000),
      false,
    );
  }
  const code = await codeOf(res);
  return new SpotarrError(
    "unavailable",
    `Refract answered ${res.status}${code ? ` (${code})` : ""}`,
  );
}

// fetch itself failed: no network, or the 20 s timeout ran out.
function unreachable(error: unknown): never {
  if (error instanceof Error && error.name === "TimeoutError") {
    throw new SpotarrError("timeout", "Refract took more than 20 s");
  }
  throw new SpotarrError("unavailable", `Refract could not be reached: ${String(error)}`);
}
