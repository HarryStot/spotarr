// What the user asks about the titles of a reply: "add 1 3", "watched all". No
// number is `undefined`: enough when the reply had a single title.
export type Command = { verb: "add" | "watched"; which?: number[] | "all" };

// The whole message must be one: "Add" is a command, "Added Value" is a film.
const COMMAND = /^(add|watched)(?:\s+(all|\d+(?:(?:\s*,\s*|\s*&\s*|\s+and\s+|\s+)\d+)*))?[.!]*$/i;

export function commandOf(text: string): Command | undefined {
  const match = text.trim().match(COMMAND);
  if (!match) return undefined;
  const verb = match[1]?.toLowerCase() === "add" ? "add" : "watched";
  const which = match[2]?.toLowerCase();
  if (which === undefined) return { verb };
  if (which === "all") return { verb, which };
  const numbers = which.match(/\d+/g)?.map(Number) ?? [];
  return { verb, which: [...new Set(numbers)] };
}
