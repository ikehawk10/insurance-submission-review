import {
  EXTRACTION_FIELD_META,
  type ExtractionFieldKey,
  type SubmissionExtraction,
} from "./schema.js";
import {
  QC_REQUIRED_ISH_FIELDS,
  type ExtractionQc,
  type QcReason,
} from "./qc.js";

/** Overall submission completeness for a single PDF (Level 2). */
export type CompletenessStatus = "complete" | "incomplete";

/** Per-checklist-row state. */
export type CompletenessItemStatus = "present" | "missing" | "weak";

/** Whether the field is required-ish for underwriting vs nice-to-have. */
export type CompletenessSeverity = "required" | "optional";

export type CompletenessItem = {
  /** Stable id, e.g. `field:businessName`. */
  id: string;
  field: ExtractionFieldKey;
  label: string;
  status: CompletenessItemStatus;
  severity: CompletenessSeverity;
  /** Short human explanation for the checklist row. */
  detail: string;
};

/**
 * Draft broker / submitter follow-up.
 * `source: "rules"` — templates only (no LLM). Optional polish can be gated later.
 */
export type FollowUpQuestion = {
  id: string;
  field: ExtractionFieldKey;
  question: string;
  /** Why this question was drafted (inspectable). */
  reason: string;
  source: "rules";
};

export type CompletenessReport = {
  status: CompletenessStatus;
  items: CompletenessItem[];
  followUps: FollowUpQuestion[];
  /** Counts for badges / summaries. */
  counts: {
    present: number;
    missing: number;
    weak: number;
    followUps: number;
  };
};

const REQUIRED_SET = new Set<ExtractionFieldKey>(QC_REQUIRED_ISH_FIELDS);

/** QC reason codes that mean the extracted value is too weak to trust. */
const WEAK_EVIDENCE_CODES = new Set([
  "value_without_excerpt",
  "value_without_page",
  "excerpt_not_on_page",
  "page_out_of_range",
]);

const MISSING_QUESTIONS: Record<ExtractionFieldKey, string> = {
  businessName: "What is the legal / named insured business name?",
  location:
    "What is the primary business location (full address or city and state)?",
  businessOperations:
    "Please describe the insured’s primary business operations and activities.",
  annualRevenue:
    "What is the insured’s annual revenue (or projected revenue for the policy period)?",
  employeeCount: "How many employees does the insured currently have?",
};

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

function formatValueBrief(value: string | number): string {
  if (typeof value === "number") {
    return value.toLocaleString("en-US");
  }
  const trimmed = value.trim();
  return trimmed.length > 80 ? `${trimmed.slice(0, 77)}…` : trimmed;
}

function weakReasonsForField(
  qc: ExtractionQc | null | undefined,
  field: ExtractionFieldKey,
): QcReason[] {
  if (!qc) {
    return [];
  }
  return qc.reasons.filter(
    (r) =>
      r.field === field &&
      WEAK_EVIDENCE_CODES.has(r.code) &&
      r.severity === "fail",
  );
}

function weakConfirmationQuestion(
  key: ExtractionFieldKey,
  value: string | number,
): string {
  const shown = formatValueBrief(value);
  switch (key) {
    case "businessName":
      return `Please confirm the named insured. We extracted “${shown}” but supporting evidence looks weak — is this correct?`;
    case "location":
      return `Please confirm the primary business location. We extracted “${shown}” but evidence looks weak — what is the correct address?`;
    case "businessOperations":
      return `Please confirm the business operations. We extracted “${shown}” but evidence looks weak — is this an accurate description?`;
    case "annualRevenue":
      return `Please confirm annual revenue. We extracted “${shown}” but evidence looks weak — what is the correct figure?`;
    case "employeeCount":
      return `Please confirm employee count. We extracted “${shown}” but evidence looks weak — what is the correct headcount?`;
  }
}

/**
 * Explicit completeness checklist + draft follow-ups (deterministic, no LLM).
 *
 * Layered next to QC:
 * - QC = evidence integrity of the extraction
 * - Completeness = business checklist + broker questions for gaps / weak items
 *
 * Single-submission only (multi-doc compare deferred).
 */
export function runCompletenessCheck(
  extraction: SubmissionExtraction,
  qc: ExtractionQc | null | undefined = null,
): CompletenessReport {
  const items: CompletenessItem[] = [];
  const followUps: FollowUpQuestion[] = [];

  for (const { key, label } of EXTRACTION_FIELD_META) {
    const severity: CompletenessSeverity = REQUIRED_SET.has(key)
      ? "required"
      : "optional";
    const field = extraction[key];
    const id = `field:${key}`;

    if (!hasNonEmptyValue(field.value)) {
      items.push({
        id,
        field: key,
        label,
        status: "missing",
        severity,
        detail:
          severity === "required"
            ? `${label} is missing — required for underwriting completeness.`
            : `${label} is missing — optional but useful for underwriting.`,
      });
      followUps.push({
        id: `followup:missing:${key}`,
        field: key,
        question: MISSING_QUESTIONS[key],
        reason: `${label} value is null.`,
        source: "rules",
      });
      continue;
    }

    const weak = weakReasonsForField(qc, key);
    if (weak.length > 0) {
      const codes = weak.map((r) => r.code).join(", ");
      items.push({
        id,
        field: key,
        label,
        status: "weak",
        severity,
        detail: `${label} has a value but QC flagged weak evidence (${codes}).`,
      });
      followUps.push({
        id: `followup:weak:${key}`,
        field: key,
        question: weakConfirmationQuestion(key, field.value),
        reason: `QC weak evidence: ${codes}.`,
        source: "rules",
      });
      continue;
    }

    items.push({
      id,
      field: key,
      label,
      status: "present",
      severity,
      detail: `${label} is present.`,
    });
  }

  const counts = {
    present: items.filter((i) => i.status === "present").length,
    missing: items.filter((i) => i.status === "missing").length,
    weak: items.filter((i) => i.status === "weak").length,
    followUps: followUps.length,
  };

  // Required missing or any weak evidence → incomplete.
  // Optional-only gaps (e.g. employeeCount) do not block "complete".
  const requiredGap = items.some(
    (i) =>
      i.severity === "required" &&
      (i.status === "missing" || i.status === "weak"),
  );
  const status: CompletenessStatus = requiredGap ? "incomplete" : "complete";

  return { status, items, followUps, counts };
}
