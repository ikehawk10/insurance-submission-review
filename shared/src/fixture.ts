import {
  submissionExtractionSchema,
  type SubmissionExtraction,
} from "./schema.js";

/**
 * Static mock extraction for Increment 1 (no PDF / LLM).
 * Intentionally leaves employeeCount null to show missing-info handling.
 */
const rawFixture = {
  businessName: {
    value: "Harborview Logistics LLC",
    excerpt:
      "Named Insured: Harborview Logistics LLC, a Delaware limited liability company.",
    pageNumber: 1,
  },
  location: {
    value: "1842 Pier Street, Suite 400, Oakland, CA 94607",
    excerpt:
      "Principal place of business: 1842 Pier Street, Suite 400, Oakland, CA 94607.",
    pageNumber: 1,
  },
  businessOperations: {
    value: "Regional freight brokerage and last-mile coordination",
    excerpt:
      "Operations consist of regional freight brokerage and last-mile coordination for mid-size retailers.",
    pageNumber: 2,
  },
  annualRevenue: {
    value: 12500000,
    excerpt: "Projected annual revenue for the current policy year: $12,500,000.",
    pageNumber: 2,
  },
  employeeCount: {
    value: null,
    excerpt: null,
    pageNumber: null,
  },
} as const;

/** Fixture validated at module load so the review UI always receives a legal shape. */
export const submissionExtractionFixture: SubmissionExtraction =
  submissionExtractionSchema.parse(rawFixture);
