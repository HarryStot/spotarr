// What the user typed, as an FTS5 expression: every word must be there, in any
// order, each as the start of a word ("inter nolan" finds "Interstellar", shared
// by "nolan_fan"). Quoted, so FTS5's own operators (AND, *, -) are plain text.
// Undefined when there is no letter nor digit to look for.
export function searchExpression(query: string): string | undefined {
  const words = query
    .normalize("NFC")
    .replace(/œ/gi, "oe") // as the index writes them, see the search migration
    .replace(/æ/gi, "ae")
    .match(/[\p{L}\p{M}\p{N}]+/gu);
  return words?.map((word) => `"${word}"*`).join(" ");
}
