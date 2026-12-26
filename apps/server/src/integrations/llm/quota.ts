import { z } from "zod";

// Gemini's error details: the limit reached, and a delay. The delay is short
// even when the limit is the day's: only the limit's name tells them apart
// ("GenerateRequestsPerDayPerProjectPerModel-FreeTier").
const Details = z.object({
  details: z.array(
    z.object({
      violations: z.array(z.object({ quotaId: z.string().optional() })).optional(),
      retryDelay: z.string().optional(),
    }),
  ),
});

const MINUTE = 60_000;

// When to call again after a 429, from its body's `error` and its headers.
export function quotaEnd(
  error: unknown,
  headers: Headers | undefined,
  now = new Date(),
): { retryAt: Date; certain: boolean } {
  const details = Details.safeParse(error).data?.details ?? [];
  const daily = details.some((detail) =>
    detail.violations?.some((violation) => violation.quotaId?.includes("PerDay")),
  );
  if (daily) return { retryAt: nextPacificMidnight(now), certain: true };

  const suggested =
    details.map((detail) => Number.parseFloat(detail.retryDelay ?? "")).find((s) => s > 0) ??
    Number(headers?.get("retry-after"));
  const wait = suggested > 0 ? suggested * 1000 : MINUTE;
  return { retryAt: new Date(now.getTime() + wait), certain: false };
}

// Gemini's days end at midnight in California. A few minutes later, to be safe.
export function nextPacificMidnight(now: Date): Date {
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Los_Angeles",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  const left = 24 * 60 - (hours * 60 + minutes);
  return new Date(now.getTime() + (left + 5) * MINUTE);
}
