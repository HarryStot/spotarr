import type { RefractTitle } from "../../../integrations/refract/client";

// Meta shows no more.
const MAX_BUTTONS = 13;

// The answers offered under a reply, as buttons: the titles of a list, in its
// order, still to add to Refract. A tap sends the button's words, which
// commandOf() reads like typed ones. "watched 1" is typed only: fewer buttons.
// `statuses`: undefined when a title is not on Refract.
export function buttonsFor(statuses: (RefractTitle["status"] | undefined)[]): string[] {
  const numbers = statuses.flatMap((status, i) => (status === undefined ? [i + 1] : []));
  if (statuses.length === 1) return numbers.map(() => "Add");
  const buttons = numbers.map((number) => `Add ${number}`);
  if (numbers.length > 1) buttons.push("Add all");
  return buttons.slice(0, MAX_BUTTONS);
}
