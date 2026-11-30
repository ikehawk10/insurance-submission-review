import type {
  ExtractionQc,
  SubmissionExtraction,
} from "@insurance-submission-review/shared";

export type PdfPageText = {
  pageNumber: number;
  text: string;
};

export type SubmissionStatus = "ready" | "failed";

/** One uploaded PDF kept in IndexedDB for history + detail view. */
export type SubmissionRecord = {
  id: string;
  fileName: string;
  uploadedAt: string;
  fileSize: number;
  mimeType: string;
  pdfBlob: Blob;
  status: SubmissionStatus;
  pageCount: number | null;
  pages: PdfPageText[];
  /** Zod-validated LLM extraction when upload used POST /api/extract. */
  extraction: SubmissionExtraction | null;
  /** Deterministic QC gates from the API (null on older history rows). */
  qc: ExtractionQc | null;
  errorMessage: string | null;
};
