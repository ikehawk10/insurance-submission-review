import type {
  CompletenessReport,
  ExtractionQc,
  FieldLabels,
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
  /**
   * Level 2 completeness checklist + draft follow-ups (null on older rows).
   * Recomputed client-side when missing.
   */
  completeness: CompletenessReport | null;
  /**
   * Human field labels (correct / incorrect + optional corrected value).
   * Stored in IndexedDB with the submission — browser-local only.
   */
  fieldLabels: FieldLabels;
  errorMessage: string | null;
};
