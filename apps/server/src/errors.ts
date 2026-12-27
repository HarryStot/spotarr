// Every error Spotarr expects carries one of these codes. Catch them all with
// `error instanceof SpotarrError`, then decide on `error.code`.
export type ErrorCode =
  | "unauthenticated" // missing or wrong API token
  | "invalid_input" // what the client sent is wrong
  | "not_found" // no such Share
  | "busy" // the Share is still being identified
  | "not_configured" // a setting is missing (a key, a model)
  | "unavailable" // a service failed or refused: TMDB, the LLM, yt-dlp…
  | "timeout"; // a service took too long

export class SpotarrError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "SpotarrError";
  }
}

// The LLM's provider wants no more calls for now: too many this minute, or today,
// or its model is overloaded.
export class QuotaError extends SpotarrError {
  constructor(
    message: string,
    // When calls are accepted again. `certain` for a daily limit, whose end is
    // known; otherwise what the provider suggests, or a guess.
    readonly retryAt: Date,
    readonly certain: boolean,
  ) {
    super("unavailable", message);
    this.name = "QuotaError";
  }
}
