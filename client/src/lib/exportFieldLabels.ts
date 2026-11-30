import {
  EXTRACTION_FIELD_META,
  countLabeledFields,
  expectedFromLabels,
  type FieldLabels,
  type HumanLabelExport,
  type HumanLabelExportCase,
} from "@insurance-submission-review/shared";
import type { SubmissionRecord } from "../types";

function slugFromFileName(fileName: string): string {
  const base = fileName.replace(/\.pdf$/i, "");
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return slug || "labeled";
}

/** Build one export case from a labeled submission (skips if no labels). */
export function buildExportCase(
  record: SubmissionRecord,
): HumanLabelExportCase | null {
  const labels: FieldLabels = record.fieldLabels ?? {};
  if (countLabeledFields(labels) === 0) {
    return null;
  }

  const extracted: HumanLabelExportCase["extracted"] = {};
  if (record.extraction) {
    for (const { key } of EXTRACTION_FIELD_META) {
      if (labels[key]) {
        extracted[key] = { value: record.extraction[key].value };
      }
    }
  }

  const shortId = record.id.replace(/-/g, "").slice(0, 8);
  return {
    id: `human-${slugFromFileName(record.fileName)}-${shortId}`,
    sourceSubmissionId: record.id,
    fileName: record.fileName,
    notes:
      "Human-labeled in the browser. Copy the PDF into fixtures/ (same fileName) before merging, or pass --pdf-dir.",
    requiresLlm: true,
    extracted,
    labels,
    expected: expectedFromLabels(labels, record.extraction),
  };
}

/** Wrap one or more cases into the export document. */
export function buildLabelExport(
  records: SubmissionRecord[],
): HumanLabelExport {
  const cases = records
    .map(buildExportCase)
    .filter((c): c is HumanLabelExportCase => c != null);

  return {
    version: 1,
    description:
      "Human field labels exported from browser IndexedDB history. Merge into fixtures/evals with npm run eval:merge-labels.",
    exportedAt: new Date().toISOString(),
    cases,
  };
}

/** Trigger a browser download of the label export JSON. */
export function downloadLabelExport(record: SubmissionRecord): boolean {
  const doc = buildLabelExport([record]);
  if (doc.cases.length === 0) {
    return false;
  }

  const blob = new Blob([JSON.stringify(doc, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${doc.cases[0].id}-labels.json`;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
