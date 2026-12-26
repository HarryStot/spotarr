import { expect, test } from "bun:test";
import { nextPacificMidnight, quotaEnd } from "./quota";

const now = new Date("2026-12-26T12:00:00Z"); // 04:00 in California

// Gemini's `error`, for the limit of this name.
const reached = (quotaId: string) => ({
  code: 429,
  status: "RESOURCE_EXHAUSTED",
  details: [
    { "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId }] },
    { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "34.07s" },
  ],
});

test("a daily limit ends at midnight in California, whatever delay comes with it", () => {
  const end = quotaEnd(
    reached("GenerateRequestsPerDayPerProjectPerModel-FreeTier"),
    undefined,
    now,
  );
  expect(end).toEqual({ retryAt: new Date("2026-12-27T08:05:00Z"), certain: true });
});

test("a limit by the minute ends after the delay it gives", () => {
  const end = quotaEnd(
    reached("GenerateRequestsPerMinutePerProjectPerModel-FreeTier"),
    undefined,
    now,
  );
  expect(end).toEqual({ retryAt: new Date("2026-12-26T12:00:34.070Z"), certain: false });
});

test("another provider's Retry-After is used, else a minute", () => {
  const after = quotaEnd({}, new Headers({ "Retry-After": "120" }), now);
  expect(after.retryAt).toEqual(new Date("2026-12-26T12:02:00Z"));
  expect(quotaEnd(undefined, undefined, now).retryAt).toEqual(new Date("2026-12-26T12:01:00Z"));
});

test("midnight in California follows its summer time", () => {
  expect(nextPacificMidnight(new Date("2026-07-01T12:00:00Z"))).toEqual(
    new Date("2026-07-02T07:05:00Z"),
  );
});
