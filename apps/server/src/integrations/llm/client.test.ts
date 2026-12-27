import { afterEach, expect, mock, test } from "bun:test";
import { z } from "zod";
import { QuotaError } from "../../errors";
import { fakeFetch } from "../../testing/fake-fetch";
import { chat, type LlmConfig, ping } from "./client";

afterEach(() => mock.restore());

const config: LlmConfig = {
  apiUrl: "https://openrouter.ai/api/v1",
  apiKey: "key",
  model: "google/gemini-3.8-flash",
  effort: "low",
};
const Answer = z.object({ title: z.string() });

test("returns the answer parsed with the schema", async () => {
  fakeFetch({
    "/api/v1/chat/completions": {
      id: "1",
      object: "chat.completion",
      created: 0,
      model: config.model,
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: '{"title":"Due Date"}' },
        },
      ],
      // OpenRouter's usage carries the price of the call.
      usage: { prompt_tokens: 1800, completion_tokens: 40, total_tokens: 1840, cost: 0.0012 },
    },
  });
  expect(await chat(config, [], Answer)).toEqual({
    answer: { title: "Due Date" },
    costUsd: 0.0012,
  });
});

test("asks for the configured effort", async () => {
  const fetch = fakeFetch({
    "/api/v1/chat/completions": {
      id: "1",
      object: "chat.completion",
      created: 0,
      model: config.model,
      choices: [
        {
          index: 0,
          finish_reason: "stop",
          message: { role: "assistant", content: '{"title":"Due Date"}' },
        },
      ],
    },
  });
  await chat({ ...config, effort: "high" }, [], Answer);

  // The OpenAI SDK calls fetch(url, init), the JSON body in init.
  const init = fetch.mock.calls[0]?.[1];
  expect(JSON.parse(String(init?.body))).toMatchObject({ reasoning_effort: "high" });
});

test("ping fails like chat when the key is refused", async () => {
  fakeFetch({ "/api/v1/chat/completions": 401 });
  await expect(ping(config)).rejects.toMatchObject({ code: "unavailable" });
});

test("a missing key or model is not_configured", async () => {
  await expect(chat({ ...config, apiKey: "" }, [], Answer)).rejects.toMatchObject({
    code: "not_configured",
  });
  await expect(chat({ ...config, model: "" }, [], Answer)).rejects.toMatchObject({
    code: "not_configured",
  });
});

test("an error status is unavailable, with the status", async () => {
  fakeFetch({ "/api/v1/chat/completions": 401 });
  await expect(chat(config, [], Answer)).rejects.toMatchObject({
    code: "unavailable",
    message: expect.stringContaining("401"),
  });
});

test("a limit reached says when to call again, and is not called twice", async () => {
  const fetch = fakeFetch({});
  // Gemini's compatible API answers errors in a list.
  const answer = [
    {
      error: {
        code: 429,
        message: "You exceeded your current quota",
        details: [
          { violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] },
          { retryDelay: "34s" },
        ],
      },
    },
  ];
  fetch.mockImplementation((async () =>
    Response.json(answer, { status: 429 })) as unknown as typeof globalThis.fetch);

  const error = await chat(config, [], Answer).catch((e) => e);

  expect(error).toBeInstanceOf(QuotaError);
  expect(error.certain).toBe(true);
  expect(error.message).toContain("You exceeded your current quota");
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("an overloaded model is waited for, like a limit", async () => {
  const answer = [{ error: { code: 503, message: "high demand" } }];
  fakeFetch({}).mockImplementation((async () =>
    Response.json(answer, { status: 503 })) as unknown as typeof globalThis.fetch);

  const error = await chat(config, [], Answer).catch((e) => e);

  expect(error).toBeInstanceOf(QuotaError);
  expect(error.message).toContain("high demand");
  expect(error.certain).toBe(false);
  expect(error.retryAt.getTime()).toBeGreaterThan(Date.now());
});

test("checking Gemini's key asks about the model, which is no call to it", async () => {
  const gemini = {
    ...config,
    apiUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    model: "gemini-3.8-flash",
  };
  fakeFetch({ "/v1beta/openai/models/gemini-3.8-flash": { id: "models/gemini-3.8-flash" } });
  await ping(gemini);
  mock.restore();
  fakeFetch({ "/v1beta/openai/models/gemini-3.8-flash": 400 });
  await expect(ping(gemini)).rejects.toMatchObject({ code: "unavailable" });
});
