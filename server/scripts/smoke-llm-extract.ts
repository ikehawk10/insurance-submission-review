/**
 * Offline smoke test for Increment 3 LLM extract helpers.
 * Injects a mock OpenAI client — no network / API key required.
 *
 * Run: npx tsx server/scripts/smoke-llm-extract.ts
 */
import assert from "node:assert/strict";
import {
  extractFieldsWithLlm,
  LlmExtractError,
  type ChatCompletionsClient,
} from "../src/llmExtract.js";

const pages = [
  {
    pageNumber: 1,
    text: "Named Insured: Harborview Logistics LLC. Principal place of business: Oakland, CA. Operations: freight brokerage. Projected annual revenue: $12,500,000.",
  },
];

function mockClient(
  content: string | null,
  opts: { throwError?: boolean } = {},
): ChatCompletionsClient {
  return {
    chat: {
      completions: {
        create: async () => {
          if (opts.throwError) {
            throw new Error("simulated network failure");
          }
          return {
            id: "mock",
            object: "chat.completion",
            created: 0,
            model: "mock",
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content,
                  refusal: null,
                },
                finish_reason: "stop",
                logprobs: null,
              },
            ],
          } as Awaited<
            ReturnType<ChatCompletionsClient["chat"]["completions"]["create"]>
          >;
        },
      },
    },
  };
}

const validPayload = {
  businessName: {
    value: "Harborview Logistics LLC",
    excerpt: "Named Insured: Harborview Logistics LLC.",
    pageNumber: 1,
  },
  location: {
    value: "Oakland, CA",
    excerpt: "Principal place of business: Oakland, CA.",
    pageNumber: 1,
  },
  businessOperations: {
    value: "freight brokerage",
    excerpt: "Operations: freight brokerage.",
    pageNumber: 1,
  },
  annualRevenue: {
    value: 12500000,
    excerpt: "Projected annual revenue: $12,500,000.",
    pageNumber: 1,
  },
  employeeCount: {
    value: null,
    excerpt: null,
    pageNumber: null,
  },
};

// 1) Missing API key
delete process.env.OPENAI_API_KEY;
await assert.rejects(
  () => extractFieldsWithLlm(pages),
  (err: unknown) =>
    err instanceof LlmExtractError && err.code === "missing_api_key",
);

// 2) Valid LLM JSON → Zod OK
const ok = await extractFieldsWithLlm(pages, {
  client: mockClient(JSON.stringify(validPayload)),
});
assert.equal(ok.businessName.value, "Harborview Logistics LLC");
assert.equal(ok.employeeCount.value, null);
assert.equal(ok.annualRevenue.value, 12500000);

// 3) Invalid page number sanitized to null
const sanitized = await extractFieldsWithLlm(pages, {
  client: mockClient(
    JSON.stringify({
      ...validPayload,
      location: {
        value: "Oakland, CA",
        excerpt: "Principal place of business: Oakland, CA.",
        pageNumber: 99,
      },
    }),
  ),
});
assert.equal(sanitized.location.pageNumber, null);
assert.equal(sanitized.location.value, "Oakland, CA");

// 4) Schema mismatch → invalid_llm_output
await assert.rejects(
  () =>
    extractFieldsWithLlm(pages, {
      client: mockClient(JSON.stringify({ businessName: "not-an-object" })),
    }),
  (err: unknown) =>
    err instanceof LlmExtractError && err.code === "invalid_llm_output",
);

// 5) OpenAI failure → llm_request_failed
await assert.rejects(
  () =>
    extractFieldsWithLlm(pages, {
      client: mockClient("{}", { throwError: true }),
    }),
  (err: unknown) =>
    err instanceof LlmExtractError && err.code === "llm_request_failed",
);

console.log("smoke-llm-extract: all checks passed");
