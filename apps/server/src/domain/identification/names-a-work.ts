// Whether a caption looks like it names a film or a show, so that asking the
// LLM about it alone is worth a call: a year, a title in quotes, a clapperboard,
// a numbered list, or "film:". Without any ("tu as du choix sur Netflix"), the
// video is watched at once. Wrong either way, it only costs a small call or a
// download: the LLM and TMDB decide.
export function namesAWork(caption: string): boolean {
  return SIGNS.some((sign) => sign.test(caption));
}

const SIGNS = [
  /\b(19[2-9]|20[0-4])\d\b/, // a year, 1920 to 2049
  /«[^»]{2,60}»|“[^”]{2,60}”|"[^"\n]{2,60}"/, // a title in quotes
  /🎬|🎥|📽|🎞|📺/u,
  /^\s*([1-9]|1\d)\s*(\uFE0F?\u20E3|[.)\-:])/mu, // "1. Dune", "2) Heat", "3️⃣ Alien"
  /\b(films?|movies?|titres?|titles?|séries?|series|shows?|names?|noms?)\s*:/i,
];
