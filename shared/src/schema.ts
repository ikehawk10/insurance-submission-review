import { z } from "zod";

/**
 * One extracted field with optional evidence.
 * Missing facts stay null — never invent values, excerpts, or page numbers.
 */
export const extractedFieldSchema = z.object({
  value: z.union([z.string(), z.number()]).nullable(),
  excerpt: z.string().nullable(),
  pageNumber: z.number().int().positive().nullable(),
});

export type ExtractedField = z.infer<typeof extractedFieldSchema>;

/** Validated extraction contract for an insurance submission review. */
export const submissionExtractionSchema = z.object({
  businessName: extractedFieldSchema,
  location: extractedFieldSchema,
  businessOperations: extractedFieldSchema,
  annualRevenue: extractedFieldSchema,
  employeeCount: extractedFieldSchema,
});

export type SubmissionExtraction = z.infer<typeof submissionExtractionSchema>;

/** Stable display order and labels for the review UI. */
export const EXTRACTION_FIELD_META = [
  { key: "businessName", label: "Business name" },
  { key: "location", label: "Location" },
  { key: "businessOperations", label: "Business operations" },
  { key: "annualRevenue", label: "Annual revenue" },
  { key: "employeeCount", label: "Employee count" },
] as const satisfies ReadonlyArray<{
  key: keyof SubmissionExtraction;
  label: string;
}>;

export type ExtractionFieldKey = (typeof EXTRACTION_FIELD_META)[number]["key"];
