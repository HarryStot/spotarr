import { z } from "zod";
import { SpotarrError } from "../../errors";

// A personal key of Refract (https://getrefract.app/developers), "rfk_…", with
// the scopes library:read and library:write.
export type RefractConfig = { apiKey: string };

const API = "https://getrefract.app/v1";

const Found = z.object({ data: z.array(z.object({ ids: z.object({ refract: z.string() }) })) });
const LibraryPage = z.object({
  data: z.array(
    z.object({
      type: z.string(),
      ids: z.object({ tmdb: z.number().nullable() }),
      status: z.string(),
    }),
  ),
  next_cursor: z.string().nullish(),
  has_more: z.boolean(),
});
const Problem = z.object({ code: z.string() });

// `status` is Refract's word: "planned" is the watchlist, "completed" is watched…
export type RefractTitle = { tmdbId: number; type: "MOVIE" | "TV"; status: string };

// Every movie and TV show the user has on Refract, 200 at a time: it has no way
// to ask for the status of a few TMDB ids at once.
export async function refractLibrary(config: RefractConfig): Promise<RefractTitle[]> {
  const titles: RefractTitle[] = [];
  let cursor = "";
  while (true) {
    const answer = await call(config, "GET", `/library?limit=200${cursor && `&cursor=${cursor}`}`);
    if (!answer.ok) throw await refusal(answer);
    const page = LibraryPage.parse(await answer.json());
    for (const { type, ids, status } of page.data) {
      if (ids.tmdb === null) continue;
      // Refract tracks games too.
      if (type === "movie") titles.push({ tmdbId: ids.tmdb, type: "MOVIE", status });
      if (type === "show") titles.push({ tmdbId: ids.tmdb, type: "TV", status });
    }
    if (!page.has_more || !page.next_cursor) return titles;
    cursor = page.next_cursor;
  }
}

// Puts a title on Refract's watchlist. `added` is false when Refract already had
// it, there or with another status (watching, watched), which it keeps.
export async function addToRefractWatchlist(
  config: RefractConfig,
  title: { tmdbId: number; type: "MOVIE" | "TV" },
): Promise<{ added: boolean }> {
  const id = await refractIdOf(config, title);
  const answer = await call(config, "PUT", `/watchlist/${id}`);
  if (answer.ok) return { added: answer.status === 201 };
  if ((await codeOf(answer.clone())) === "IN_LIBRARY") return { added: false };
  throw await refusal(answer);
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
  method: "GET" | "PUT",
  path: string,
  body?: object,
): Promise<Response> {
  return fetch(API + path, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(body && { "Content-Type": "application/json" }),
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
      "Refract's key lacks a right: it needs library:read and library:write",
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
