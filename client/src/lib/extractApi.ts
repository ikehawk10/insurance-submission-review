import type { SubmissionExtraction } from "@insurance-submission-review/shared";
import type { PdfPageText } from "../types";

export type ExtractTextSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

export type ExtractFieldsSuccess = {
  pageCount: number;
  pages: PdfPageText[];
  extraction: SubmissionExtraction;
};

export type ExtractErrorBody = {
  error?: string;
  message?: string;
};

export type ApiHealth = {
  ok: boolean;
  llmConfigured: boolean;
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

/** Text extract + LLM field mapping (Increment 3). */
export async function extractSubmissionFields(
  file: File,
): Promise<ExtractFieldsSuccess> {
  let response: Response;
  try {
    const body = new FormData();
    body.append("file", file);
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
      return { ok: false, llmConfigured: false };
    }
    const payload = await readApiJson<{
      ok?: boolean;
      llmConfigured?: boolean;
    }>(response);
    return {
      ok: payload.ok === true,
      llmConfigured: payload.llmConfigured === true,
    };
  } catch {
    return { ok: false, llmConfigured: false };
  }
}
