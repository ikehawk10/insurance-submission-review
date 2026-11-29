import type { PdfPageText } from "../types";

export type ExtractSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

export type ExtractErrorBody = {
  error?: string;
  message?: string;
};

export async function extractPdfText(file: File): Promise<ExtractSuccess> {
  const body = new FormData();
  body.append("file", file);

  const response = await fetch("/api/extract-text", {
    method: "POST",
    body,
  });

  const payload = (await response.json()) as ExtractSuccess | ExtractErrorBody;

  if (!response.ok) {
    const message =
      "message" in payload && payload.message
        ? payload.message
        : `Upload failed (${response.status}).`;
    throw new Error(message);
  }

  return payload as ExtractSuccess;
}
