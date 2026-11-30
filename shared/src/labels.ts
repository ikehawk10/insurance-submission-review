import {
  EXTRACTION_FIELD_META,
  type ExtractionFieldKey,
  type SubmissionExtraction,
} from "./schema.js";

/** Reviewer judgment for one extracted field. */
export type FieldJudgment = "correct" | "incorrect";

/**
 * Human label on a single extraction field.
 * When `incorrect`, `correctedValue` is the gold value (null = should be missing).
 */
export type FieldLabel = {
  judgment: FieldJudgment;
  /** Present when judgment is incorrect — gold value for evals. */
  correctedValue?: string | number | null;
  labeledAt: string;
};

/** Per-field labels keyed by extraction schema keys. */
export type FieldLabels = Partial<Record<ExtractionFieldKey, FieldLabel>>;

/** One exported labeled case ready to fold into eval goldens. */
export type HumanLabelExportCase = {
  id: string;
  sourceSubmissionId: string;
  fileName: string;
  notes?: string;
  requiresLlm: true;
  /** Extracted values at label time (audit trail). */
  extracted: Partial<
    Record<ExtractionFieldKey, { value: string | number | null }>
  >;
  labels: FieldLabels;
  /**
   * Eval-ready expected values derived from labels:
   * correct → extracted value; incorrect → correctedValue.
   */
  expected: Partial<
    Record<ExtractionFieldKey, { value: string | number | null }>
  >;
};

export type HumanLabelExport = {
  version: 1;
  description: string;
  exportedAt: string;
  cases: HumanLabelExportCase[];
};

/** Numeric fields: coerce corrected text input to number when possible. */
const NUMERIC_FIELDS = new Set<ExtractionFieldKey>([
  "annualRevenue",
  "employeeCount",
]);

export function parseCorrectedValue(
  key: ExtractionFieldKey,
  raw: string,
): string | number | null {
  const trimmed = raw.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") {
    return null;
  }
  if (NUMERIC_FIELDS.has(key)) {
    const cleaned = trimmed.replace(/[$€£,\s]/g, "");
    if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
      const n = Number(cleaned);
      if (Number.isFinite(n)) {
        return n;
      }
    }
  }
  return trimmed;
}

/**
 * Build eval `expected` map from labels + current extraction.
 * Only includes fields the reviewer actually labeled.
 */
export function expectedFromLabels(
  labels: FieldLabels,
  extraction: SubmissionExtraction | null,
): Partial<Record<ExtractionFieldKey, { value: string | number | null }>> {
  const expected: Partial<
    Record<ExtractionFieldKey, { value: string | number | null }>
  > = {};

  for (const { key } of EXTRACTION_FIELD_META) {
    const label = labels[key];
    if (!label) {
      continue;
    }
    if (label.judgment === "correct") {
      expected[key] = {
        value: extraction?.[key]?.value ?? null,
      };
    } else {
      expected[key] = {
        value:
          label.correctedValue !== undefined ? label.correctedValue : null,
      };
    }
  }

  return expected;
}

/** Count how many fields have a human judgment. */
export function countLabeledFields(labels: FieldLabels | null | undefined): number {
  if (!labels) {
    return 0;
  }
  return EXTRACTION_FIELD_META.filter(({ key }) => labels[key] != null).length;
}
