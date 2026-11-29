/**
 * LLM provider resolution for structured field extraction.
 *
 * Providers: openai (hosted) | ollama (local OpenAI-compatible API).
 * Prefer explicit LLM_PROVIDER; otherwise openai when a key is set, else ollama.
 */

export type LlmProvider = "openai" | "ollama";

export type LlmReadyStatus = "ready";

export type LlmNotReadyStatus =
  | "missing_api_key"
  | "ollama_unreachable"
  | "ollama_model_missing";

export type LlmStatus = LlmReadyStatus | LlmNotReadyStatus;

export type LlmHealth = {
  provider: LlmProvider;
  configured: boolean;
  status: LlmStatus;
  message: string;
  openaiModel?: string;
  ollamaBaseUrl?: string;
  ollamaModel?: string;
};

const DEFAULT_OPENAI_MODEL = "gpt-4o-mini";
const DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_OLLAMA_MODEL = "llama3.2";

export function getLlmProvider(): LlmProvider {
  const explicit = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (explicit === "openai" || explicit === "ollama") {
    return explicit;
  }
  // Backward compatible: key present → openai; otherwise local Ollama.
  if (process.env.OPENAI_API_KEY?.trim()) {
    return "openai";
  }
  return "ollama";
}

export function getOpenAiApiKey(): string | undefined {
  const key = process.env.OPENAI_API_KEY?.trim();
  return key || undefined;
}

export function getOpenAiModel(): string {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL;
}

export function getOllamaBaseUrl(): string {
  const raw = process.env.OLLAMA_BASE_URL?.trim() || DEFAULT_OLLAMA_BASE_URL;
  return raw.replace(/\/+$/, "");
}

export function getOllamaModel(): string {
  return process.env.OLLAMA_MODEL?.trim() || DEFAULT_OLLAMA_MODEL;
}

/** OpenAI SDK base URL for Ollama's compatible Chat Completions endpoint. */
export function getOllamaOpenAiBaseUrl(): string {
  return `${getOllamaBaseUrl()}/v1`;
}

function modelNameMatches(pulledName: string, wanted: string): boolean {
  if (pulledName === wanted) {
    return true;
  }
  // "llama3.2:latest" matches wanted "llama3.2"
  if (pulledName.startsWith(`${wanted}:`)) {
    return true;
  }
  // wanted "llama3.2:latest" matches pulled "llama3.2"
  if (wanted.startsWith(`${pulledName}:`)) {
    return true;
  }
  return false;
}

/**
 * Probe whether the configured LLM backend is ready for /api/extract.
 * For Ollama: GET /api/tags (reachable + model present).
 */
export async function probeLlmHealth(): Promise<LlmHealth> {
  const provider = getLlmProvider();

  if (provider === "openai") {
    const model = getOpenAiModel();
    if (!getOpenAiApiKey()) {
      return {
        provider,
        configured: false,
        status: "missing_api_key",
        message:
          "OPENAI_API_KEY is not set. Add it to .env (see README), or set LLM_PROVIDER=ollama to use local Ollama.",
        openaiModel: model,
      };
    }
    return {
      provider,
      configured: true,
      status: "ready",
      message: `OpenAI ready (model ${model}).`,
      openaiModel: model,
    };
  }

  const baseUrl = getOllamaBaseUrl();
  const model = getOllamaModel();

  let tagsPayload: { models?: Array<{ name?: string }> };
  try {
    const response = await fetch(`${baseUrl}/api/tags`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) {
      return {
        provider,
        configured: false,
        status: "ollama_unreachable",
        message: `Ollama responded with HTTP ${response.status} at ${baseUrl}. Is the server running?`,
        ollamaBaseUrl: baseUrl,
        ollamaModel: model,
      };
    }
    tagsPayload = (await response.json()) as typeof tagsPayload;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "connection failed";
    return {
      provider,
      configured: false,
      status: "ollama_unreachable",
      message: `Cannot reach Ollama at ${baseUrl} (${detail}). Install/start Ollama, then retry.`,
      ollamaBaseUrl: baseUrl,
      ollamaModel: model,
    };
  }

  const names = (tagsPayload.models ?? [])
    .map((m) => m.name?.trim())
    .filter((n): n is string => Boolean(n));

  const found = names.some((name) => modelNameMatches(name, model));
  if (!found) {
    return {
      provider,
      configured: false,
      status: "ollama_model_missing",
      message: `Ollama is running, but model "${model}" is not pulled. Run: ollama pull ${model}`,
      ollamaBaseUrl: baseUrl,
      ollamaModel: model,
    };
  }

  return {
    provider,
    configured: true,
    status: "ready",
    message: `Ollama ready (model ${model} at ${baseUrl}).`,
    ollamaBaseUrl: baseUrl,
    ollamaModel: model,
  };
}

/** One-line startup warning when the configured provider is not ready. */
export async function logLlmStartupStatus(): Promise<void> {
  const health = await probeLlmHealth();
  if (health.status === "ready") {
    console.log(`LLM: ${health.message}`);
    return;
  }
  console.warn(
    `LLM not ready (${health.status}): ${health.message} — POST /api/extract will return 503 until fixed.`,
  );
}
