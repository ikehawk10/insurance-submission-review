import type {
  CompletenessReport,
  ExtractionQc,
  SubmissionExtraction,
} from "@insurance-submission-review/shared";
import type { PdfPageText } from "../types";

export type ExtractTextSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

export type ExtractFieldsSuccess = {
  pageCount: number;
  pages: PdfPageText[];
  extraction: SubmissionExtraction;
  /** Deterministic post-Zod QC gates. */
  qc: ExtractionQc;
  /** Level 2 completeness checklist + draft follow-ups (optional on older servers). */
  completeness?: CompletenessReport;
  /** Correlates with `[trace]` / `.traces/extract.jsonl` spans. */
  traceId?: string;
};

export type ExtractErrorBody = {
  error?: string;
  message?: string;
};

export type LlmProvider = "openai" | "ollama";

export type LlmStatus =
  | "ready"
  | "missing_api_key"
  | "ollama_unreachable"
  | "ollama_model_missing";

export type ApiHealth = {
  ok: boolean;
  llmConfigured: boolean;
  llmProvider: LlmProvider | null;
  llmStatus: LlmStatus | null;
  llmMessage: string | null;
  ollamaModel: string | null;
};

const API_DOWN_HINT =
  "API is not reachable. From the repo root run `npm run dev` and open http://localhost:5173 (use one hostname only). That single command serves the UI and API together.";

async function readApiJson<T>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") ?? "";
  const raw = await response.text();

  if (!raw) {
    if (!response.ok) {
      throw new Error(
        response.status >= 500
          ? API_DOWN_HINT
          : `Upload failed (${response.status}) with an empty response.`,
      );
    }
    throw new Error("API returned an empty response.");
  }

  const looksLikeHtml =
    contentType.includes("text/html") ||
    raw.trimStart().startsWith("<!DOCTYPE") ||
    raw.trimStart().startsWith("<html");

  if (looksLikeHtml || !contentType.includes("application/json")) {
    try {
      return JSON.parse(raw) as T;
    } catch {
      throw new Error(API_DOWN_HINT);
    }
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(API_DOWN_HINT);
  }
}

/** Build a File for multipart upload (retry path starts from a stored Blob). */
export function toUploadFile(
  source: File | Blob,
  fileName: string,
  mimeType?: string,
): File {
  if (source instanceof File) {
    return source;
  }
  return new File([source], fileName, {
    type: mimeType || "application/pdf",
  });
}

/** Text extract + LLM field mapping (Increment 3). */
export async function extractSubmissionFields(
  file: File | Blob,
  fileName = "document.pdf",
): Promise<ExtractFieldsSuccess> {
  let response: Response;
  try {
    const body = new FormData();
    body.append("file", toUploadFile(file, fileName));
    response = await fetch("/api/extract", {
      method: "POST",
      body,
    });
  } catch {
    throw new Error(API_DOWN_HINT);
  }

  const payload = await readApiJson<ExtractFieldsSuccess | ExtractErrorBody>(
    response,
  );

  if (!response.ok) {
    const message =
      "message" in payload && payload.message
        ? payload.message
        : `Upload failed (${response.status}).`;
    throw new Error(message);
  }

  return payload as ExtractFieldsSuccess;
}

export async function checkApiHealth(): Promise<ApiHealth> {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) {
      return {
        ok: false,
        llmConfigured: false,
        llmProvider: null,
        llmStatus: null,
        llmMessage: null,
        ollamaModel: null,
      };
    }
    const payload = await readApiJson<{
      ok?: boolean;
      llmConfigured?: boolean;
      llmProvider?: string;
      llmStatus?: string;
      llmMessage?: string;
      ollamaModel?: string;
    }>(response);

    const provider =
      payload.llmProvider === "openai" || payload.llmProvider === "ollama"
        ? payload.llmProvider
        : null;
    const status =
      payload.llmStatus === "ready" ||
      payload.llmStatus === "missing_api_key" ||
      payload.llmStatus === "ollama_unreachable" ||
      payload.llmStatus === "ollama_model_missing"
        ? payload.llmStatus
        : null;

    return {
      ok: payload.ok === true,
      llmConfigured: payload.llmConfigured === true,
      llmProvider: provider,
      llmStatus: status,
      llmMessage: payload.llmMessage ?? null,
      ollamaModel: payload.ollamaModel ?? null,
    };
  } catch {
    return {
      ok: false,
      llmConfigured: false,
      llmProvider: null,
      llmStatus: null,
      llmMessage: null,
      ollamaModel: null,
    };
  }
}
