import {
  EXTRACTION_FIELD_META,
  type ExtractionFieldKey,
  type SubmissionExtraction,
} from "./schema.js";

/** Human-facing readiness for underwriter review. */
export type QcStatus = "pass" | "needs_review" | "fail";

export type QcReasonCode =
  | "empty_extraction"
  | "sparse_extraction"
  | "missing_required_field"
  | "value_without_excerpt"
  | "value_without_page"
  | "excerpt_not_on_page"
  | "page_out_of_range";

export type QcReason = {
  code: QcReasonCode;
  /** Field this reason applies to, when field-specific. */
  field?: ExtractionFieldKey;
  message: string;
  /** How this reason contributes to overall status. */
  severity: "fail" | "needs_review";
};

export type ExtractionQc = {
  status: QcStatus;
  reasons: QcReason[];
};

/** Minimal page shape so QC can run without importing server types. */
export type QcPageText = {
  pageNumber: number;
  text: string;
};

/**
 * Fields underwriters typically need before quoting.
 * employeeCount is often absent on short PDFs — treat as optional.
 */
export const QC_REQUIRED_ISH_FIELDS = [
  "businessName",
  "location",
  "businessOperations",
  "annualRevenue",
] as const satisfies ReadonlyArray<ExtractionFieldKey>;

function fieldLabel(key: ExtractionFieldKey): string {
  return (
    EXTRACTION_FIELD_META.find((m) => m.key === key)?.label ?? key
  );
}

/** Collapse whitespace for fuzzy excerpt ↔ page matching. */
export function normalizeForExcerptMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/\s+/g, " ")
    .trim();
}

function excerptFoundOnPage(excerpt: string, pageText: string): boolean {
  const needle = normalizeForExcerptMatch(excerpt);
  if (needle.length < 3) {
    return false;
  }
  const haystack = normalizeForExcerptMatch(pageText);
  return haystack.includes(needle);
}

function hasNonEmptyValue(
  value: string | number | null,
): value is string | number {
  if (value === null) {
    return false;
  }
  if (typeof value === "string" && value.trim() === "") {
    return false;
  }
  return true;
}

function hasNonEmptyExcerpt(excerpt: string | null): excerpt is string {
  return excerpt !== null && excerpt.trim().length > 0;
}

/**
 * Deterministic post-Zod QC gates (no LLM).
 * Prefer simple evidence / completeness heuristics over model confidence scores.
 */
export function runExtractionQc(
  extraction: SubmissionExtraction,
  pages: QcPageText[] = [],
): ExtractionQc {
  const reasons: QcReason[] = [];
  const pageByNumber = new Map(pages.map((p) => [p.pageNumber, p]));

  let presentCount = 0;
  for (const { key } of EXTRACTION_FIELD_META) {
    if (hasNonEmptyValue(extraction[key].value)) {
      presentCount += 1;
    }
  }

  if (presentCount === 0) {
    reasons.push({
      code: "empty_extraction",
      severity: "fail",
      message:
        "No field values were extracted — not ready for underwriter review.",
    });
  } else if (presentCount < 2) {
    reasons.push({
      code: "sparse_extraction",
      severity: "needs_review",
      message: `Only ${presentCount} field has a value; extraction looks thin.`,
    });
  }

  for (const key of QC_REQUIRED_ISH_FIELDS) {
    if (!hasNonEmptyValue(extraction[key].value)) {
      reasons.push({
        code: "missing_required_field",
        field: key,
        severity: "needs_review",
        message: `${fieldLabel(key)} is missing.`,
      });
    }
  }

  for (const { key } of EXTRACTION_FIELD_META) {
    const field = extraction[key];
    if (!hasNonEmptyValue(field.value)) {
      continue;
    }

    if (!hasNonEmptyExcerpt(field.excerpt)) {
      reasons.push({
        code: "value_without_excerpt",
        field: key,
        severity: "fail",
        message: `${fieldLabel(key)} has a value but no supporting excerpt.`,
      });
    }

    if (field.pageNumber === null) {
      reasons.push({
        code: "value_without_page",
        field: key,
        severity: "fail",
        message: `${fieldLabel(key)} has a value but no page number.`,
      });
    } else if (pages.length > 0) {
      const page = pageByNumber.get(field.pageNumber);
      if (!page) {
        reasons.push({
          code: "page_out_of_range",
          field: key,
          severity: "fail",
          message: `${fieldLabel(key)} cites page ${field.pageNumber}, which is not in this PDF.`,
        });
      } else if (
        hasNonEmptyExcerpt(field.excerpt) &&
        !excerptFoundOnPage(field.excerpt, page.text)
      ) {
        reasons.push({
          code: "excerpt_not_on_page",
          field: key,
          severity: "fail",
          message: `${fieldLabel(key)} excerpt was not found on page ${field.pageNumber}.`,
        });
      }
    }
  }

  const status = aggregateQcStatus(reasons);
  return { status, reasons };
}

function aggregateQcStatus(reasons: QcReason[]): QcStatus {
  if (reasons.some((r) => r.severity === "fail")) {
    return "fail";
  }
  if (reasons.some((r) => r.severity === "needs_review")) {
    return "needs_review";
  }
  return "pass";
}
