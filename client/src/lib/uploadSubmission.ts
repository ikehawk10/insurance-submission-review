import { runCompletenessCheck } from "@insurance-submission-review/shared";
import { extractSubmissionFields, toUploadFile } from "./extractApi";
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
    const completeness =
      extracted.completeness ??
      runCompletenessCheck(extracted.extraction, extracted.qc);
    const record: SubmissionRecord = {
      ...base,
      status: "ready",
      pageCount: extracted.pageCount,
      pages: extracted.pages,
      extraction: extracted.extraction,
      qc: extracted.qc,
      completeness,
      fieldLabels: {},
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
      qc: null,
      completeness: null,
      fieldLabels: {},
      errorMessage: message,
    };
    await saveSubmission(record);
    return { fileName: file.name, record, ok: false };
  }
}

/**
 * Re-run extract on a failed (or any) history row using the PDF already in
 * IndexedDB — same id, no file picker.
 */
export async function retrySubmission(
  existing: SubmissionRecord,
): Promise<UploadFileResult> {
  const file = toUploadFile(
    existing.pdfBlob,
    existing.fileName,
    existing.mimeType,
  );
  const base = {
    id: existing.id,
    fileName: existing.fileName,
    uploadedAt: existing.uploadedAt,
    fileSize: existing.fileSize,
    mimeType: existing.mimeType,
    pdfBlob: existing.pdfBlob,
  };

  try {
    const extracted = await extractSubmissionFields(file, existing.fileName);
    const completeness =
      extracted.completeness ??
      runCompletenessCheck(extracted.extraction, extracted.qc);
    // Fresh extraction → clear prior human labels (values may have changed).
    const record: SubmissionRecord = {
      ...base,
      status: "ready",
      pageCount: extracted.pageCount,
      pages: extracted.pages,
      extraction: extracted.extraction,
      qc: extracted.qc,
      completeness,
      fieldLabels: {},
      errorMessage: null,
    };
    await saveSubmission(record);
    return { fileName: existing.fileName, record, ok: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Retry failed unexpectedly.";
    const record: SubmissionRecord = {
      ...base,
      status: "failed",
      pageCount: null,
      pages: [],
      extraction: null,
      qc: null,
      completeness: null,
      fieldLabels: existing.fieldLabels ?? {},
      errorMessage: message,
    };
    await saveSubmission(record);
    return { fileName: existing.fileName, record, ok: false };
  }
}
