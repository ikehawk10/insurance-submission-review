import type { PdfPageText } from "../types";

export type ExtractSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

export type ExtractErrorBody = {
  error?: string;
  message?: string;
};

const API_DOWN_HINT =
  "API is not reachable. From the repo root run `npm run dev` and open the URL it prints (usually http://127.0.0.1:5173). That single command serves the UI and API together.";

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

export async function extractPdfText(file: File): Promise<ExtractSuccess> {
  let response: Response;
  try {
    const body = new FormData();
    body.append("file", file);
    response = await fetch("/api/extract-text", {
      method: "POST",
      body,
    });
  } catch {
    throw new Error(API_DOWN_HINT);
  }

  const payload = await readApiJson<ExtractSuccess | ExtractErrorBody>(response);

  if (!response.ok) {
    const message =
      "message" in payload && payload.message
        ? payload.message
        : `Upload failed (${response.status}).`;
    throw new Error(message);
  }

  return payload as ExtractSuccess;
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const response = await fetch("/api/health");
    if (!response.ok) {
      return false;
    }
    const payload = await readApiJson<{ ok?: boolean }>(response);
    return payload.ok === true;
  } catch {
    return false;
  }
}
