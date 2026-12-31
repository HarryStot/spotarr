import type { RefractTitle } from "../../../integrations/refract/client";

// Meta shows no more.
const MAX_BUTTONS = 13;

// The answers offered under a reply, as buttons: what is left to change on
// Refract for the titles of a list, in its order. A tap sends the button's words,
// which commandOf() reads like typed ones. `statuses`: undefined when a title is
// not on Refract.
export function buttonsFor(statuses: (RefractTitle["status"] | undefined)[]): string[] {
  const all = statuses.map((status, i) => ({ status, number: i + 1 }));
  const toAdd = all.filter(({ status }) => status === undefined);
  const toWatch = all.filter(({ status }) => status !== "completed" && status !== "up_to_date");
  if (statuses.length === 1) {
    return [...toAdd.map(() => "Add"), ...toWatch.map(() => "Watched")];
  }

  const buttons = toAdd.map(({ number }) => `Add ${number}`);
  if (toAdd.length > 1) buttons.push("Add all");
  buttons.push(...toWatch.map(({ number }) => `Watched ${number}`));
  return buttons.slice(0, MAX_BUTTONS);
}
