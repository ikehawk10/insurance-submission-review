export {
  extractedFieldSchema,
  submissionExtractionSchema,
  EXTRACTION_FIELD_META,
  type ExtractedField,
  type ExtractionFieldKey,
  type SubmissionExtraction,
} from "./schema.js";

export { submissionExtractionFixture } from "./fixture.js";

export {
  runExtractionQc,
  normalizeForExcerptMatch,
  QC_REQUIRED_ISH_FIELDS,
  type QcStatus,
  type QcReasonCode,
  type QcReason,
  type ExtractionQc,
  type QcPageText,
} from "./qc.js";

export {
  runCompletenessCheck,
  type CompletenessStatus,
  type CompletenessItemStatus,
  type CompletenessSeverity,
  type CompletenessItem,
  type FollowUpQuestion,
  type CompletenessReport,
} from "./completeness.js";

export {
  parseCorrectedValue,
  expectedFromLabels,
  countLabeledFields,
  type FieldJudgment,
  type FieldLabel,
  type FieldLabels,
  type HumanLabelExportCase,
  type HumanLabelExport,
} from "./labels.js";
