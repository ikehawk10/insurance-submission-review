import { extractSubmissionFields } from "./extractApi";
import { createSubmissionId, saveSubmission } from "./submissionsDb";
import type { SubmissionRecord } from "../types";

export type UploadFileResult = {
  fileName: string;
  record: SubmissionRecord;
  ok: boolean;
};

/** Run one PDF through POST /api/extract and persist to local history. */
export async function uploadOneSubmission(
  file: File,
): Promise<UploadFileResult> {
  const id = createSubmissionId();
  const uploadedAt = new Date().toISOString();
  const base = {
    id,
    fileName: file.name,
    uploadedAt,
    fileSize: file.size,
    mimeType: file.type || "application/pdf",
    pdfBlob: file as Blob,
  };

  try {
    const extracted = await extractSubmissionFields(file);
    const record: SubmissionRecord = {
      ...base,
      status: "ready",
      pageCount: extracted.pageCount,
      pages: extracted.pages,
      extraction: extracted.extraction,
      errorMessage: null,
    };
    await saveSubmission(record);
    return { fileName: file.name, record, ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Upload failed unexpectedly.";
    const record: SubmissionRecord = {
      ...base,
      status: "failed",
      pageCount: null,
      pages: [],
      extraction: null,
      errorMessage: message,
    };
    await saveSubmission(record);
    return { fileName: file.name, record, ok: false };
  }
}
