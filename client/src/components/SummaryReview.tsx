import { useState } from "react";
import {
  Badge,
  Box,
  Button,
  Group,
  List,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  EXTRACTION_FIELD_META,
  countLabeledFields,
  runCompletenessCheck,
  runExtractionQc,
  submissionExtractionFixture,
  type CompletenessItemStatus,
  type CompletenessReport,
  type CompletenessStatus,
  type ExtractedField,
  type ExtractionFieldKey,
  type ExtractionQc,
  type FieldLabel,
  type FieldLabels,
  type QcStatus,
  type SubmissionExtraction,
} from "@insurance-submission-review/shared";
import { downloadLabelExport } from "../lib/exportFieldLabels";
import { saveSubmission } from "../lib/submissionsDb";
import type { SubmissionRecord } from "../types";
import { FieldLabelControls } from "./FieldLabelControls";
import { RetryExtractButton } from "./RetryExtractButton";

function formatValue(field: ExtractedField): string {
  if (field.value === null) {
    return "—";
  }
  if (typeof field.value === "number") {
    return field.value.toLocaleString("en-US");
  }
  return field.value;
}

function contentOverview(record: SubmissionRecord): string {
  if (record.status === "failed") {
    return (
      record.errorMessage ??
      "Extraction failed for this PDF, so no content review is available yet."
    );
  }

  const joined = record.pages
    .map((page) => page.text.trim())
    .filter(Boolean)
    .join(" ");

  if (!joined) {
    return "No extractable text was found in this PDF.";
  }

  const words = joined.split(/\s+/).filter(Boolean).length;
  const preview = joined.slice(0, 420).trim();
  const ellipsis = joined.length > 420 ? "…" : "";

  return `Extracted text across ${record.pageCount ?? record.pages.length} page${
    (record.pageCount ?? record.pages.length) === 1 ? "" : "s"
  } (~${words.toLocaleString("en-US")} words). Preview: “${preview}${ellipsis}”`;
}

function reviewDataFor(record: SubmissionRecord): {
  data: SubmissionExtraction;
  fromLlm: boolean;
} {
  if (record.extraction) {
    return { data: record.extraction, fromLlm: true };
  }
  return { data: submissionExtractionFixture, fromLlm: false };
}

function resolveQc(record: SubmissionRecord): ExtractionQc | null {
  if (record.status === "failed" || !record.extraction) {
    return null;
  }
  if (record.qc) {
    return record.qc;
  }
  // Older IndexedDB rows may lack qc — recompute locally when pages exist.
  return runExtractionQc(record.extraction, record.pages);
}

function resolveCompleteness(
  record: SubmissionRecord,
  qc: ExtractionQc | null,
): CompletenessReport | null {
  if (record.status === "failed" || !record.extraction) {
    return null;
  }
  if (record.completeness) {
    return record.completeness;
  }
  // Older IndexedDB rows may lack completeness — recompute from extraction + QC.
  return runCompletenessCheck(record.extraction, qc);
}

function qcBadgeColor(status: QcStatus): string {
  if (status === "pass") {
    return "teal";
  }
  if (status === "needs_review") {
    return "yellow";
  }
  return "red";
}

function qcStatusLabel(status: QcStatus): string {
  if (status === "pass") {
    return "QC pass";
  }
  if (status === "needs_review") {
    return "QC needs review";
  }
  return "QC fail";
}

function completenessBadgeColor(status: CompletenessStatus): string {
  return status === "complete" ? "teal" : "orange";
}

function completenessStatusLabel(status: CompletenessStatus): string {
  return status === "complete" ? "Complete" : "Incomplete";
}

function itemStatusColor(status: CompletenessItemStatus): string {
  if (status === "present") {
    return "teal";
  }
  if (status === "weak") {
    return "yellow";
  }
  return "orange";
}

type SummaryReviewProps = {
  record: SubmissionRecord;
  onRecordChange?: (record: SubmissionRecord) => void;
  onRetried?: (record: SubmissionRecord) => void;
};

/**
 * Summary of PDF contents for human review.
 * Field table uses Zod-validated LLM extraction when present; otherwise fixture.
 * Reviewers can mark each field correct/incorrect (optional corrected value).
 */
export function SummaryReview({
  record,
  onRecordChange,
  onRetried,
}: SummaryReviewProps) {
  const { data, fromLlm } = reviewDataFor(record);
  const failed = record.status === "failed";
  const qc = resolveQc(record);
  const completeness = resolveCompleteness(record, qc);
  const labels = record.fieldLabels ?? {};
  const labeledCount = countLabeledFields(labels);
  const canLabel = !failed && fromLlm;
  const [saving, setSaving] = useState(false);

  async function persistLabels(nextLabels: FieldLabels) {
    setSaving(true);
    try {
      const next: SubmissionRecord = {
        ...record,
        fieldLabels: nextLabels,
      };
      await saveSubmission(next);
      onRecordChange?.(next);
    } catch (err) {
      notifications.show({
        color: "red",
        title: "Could not save label",
        message: err instanceof Error ? err.message : "IndexedDB write failed.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleLabelChange(
    key: ExtractionFieldKey,
    next: FieldLabel | undefined,
  ) {
    const nextLabels: FieldLabels = { ...labels };
    if (next === undefined) {
      delete nextLabels[key];
    } else {
      nextLabels[key] = next;
    }
    await persistLabels(nextLabels);
  }

  function handleExport() {
    const ok = downloadLabelExport(record);
    if (!ok) {
      notifications.show({
        color: "yellow",
        title: "Nothing to export",
        message: "Mark at least one field correct or incorrect first.",
      });
      return;
    }
    notifications.show({
      color: "lagoon",
      title: "Labels exported",
      message:
        "JSON downloaded. Copy the PDF into fixtures/ then run npm run eval:merge-labels.",
    });
  }

  return (
    <Stack gap="lg" className="summary-panel">
      <div>
        <Group gap="sm" mb={6} justify="space-between" align="flex-start">
          <Group gap="sm">
            <Title order={2}>Summary</Title>
            <Badge color={failed ? "red" : "lagoon"} variant="light">
              {failed
                ? "Extraction failed"
                : fromLlm
                  ? "LLM extracted"
                  : "Text only"}
            </Badge>
            {qc ? (
              <Badge color={qcBadgeColor(qc.status)} variant="filled">
                {qcStatusLabel(qc.status)}
              </Badge>
            ) : null}
            {completeness ? (
              <Badge
                color={completenessBadgeColor(completeness.status)}
                variant="filled"
              >
                {completenessStatusLabel(completeness.status)}
              </Badge>
            ) : null}
            {labeledCount > 0 ? (
              <Badge color="teal" variant="outline">
                {labeledCount} labeled
              </Badge>
            ) : null}
          </Group>
          {failed ? (
            <RetryExtractButton record={record} onRetried={onRetried} />
          ) : null}
        </Group>
        <Text c="dimmed" size="sm">
          {failed
            ? "The PDF is still saved locally — retry extraction without picking the file again (after fixing Ollama/OpenAI if needed)."
            : fromLlm
              ? "Zod-validated LLM fields with evidence, QC gates, and a rules-based completeness checklist with draft follow-ups. Mark fields correct/incorrect to grow evals."
              : "No LLM extraction on this record — showing the shared fixture for field layout. Configure Ollama or OpenAI (see README), then retry or re-upload."}
        </Text>
      </div>

      {qc ? (
        <Box className="summary-qc">
          <Title order={3} mb="xs">
            Underwriter readiness
          </Title>
          <Text size="sm" mb={qc.reasons.length > 0 ? "sm" : 0}>
            {qc.status === "pass"
              ? "QC gates passed — evidence looks complete enough for human underwriter review."
              : qc.status === "needs_review"
                ? "QC flagged gaps — a human should fill or verify missing fields before treating this as ready."
                : "QC failed — low-evidence or schema-weak results; do not treat as ready for underwriter."}
          </Text>
          {qc.reasons.length > 0 ? (
            <List size="sm" spacing={4}>
              {qc.reasons.map((reason, index) => (
                <List.Item key={`${reason.code}-${reason.field ?? "all"}-${index}`}>
                  <Text size="sm">
                    <Text span fw={600} tt="uppercase" size="xs" c="dimmed">
                      {reason.severity}
                    </Text>{" "}
                    {reason.message}
                  </Text>
                </List.Item>
              ))}
            </List>
          ) : null}
        </Box>
      ) : null}

      {completeness ? (
        <Box className="summary-completeness">
          <Group gap="sm" mb="xs" align="center">
            <Title order={3}>Completeness</Title>
            <Badge
              color={completenessBadgeColor(completeness.status)}
              variant="light"
            >
              {completenessStatusLabel(completeness.status)}
            </Badge>
            <Text size="xs" c="dimmed">
              {completeness.counts.present} present ·{" "}
              {completeness.counts.missing} missing ·{" "}
              {completeness.counts.weak} weak
            </Text>
          </Group>
          <Text size="sm" mb="sm">
            Explicit checklist against extracted fields
            {qc ? " and QC status" : ""}. Required gaps or weak evidence mark
            the submission incomplete; optional gaps (employee count) are listed
            but do not block complete alone.
          </Text>
          <List size="sm" spacing={6}>
            {completeness.items.map((item) => (
              <List.Item key={item.id}>
                <Group gap="xs" wrap="wrap" align="flex-start">
                  <Badge
                    size="xs"
                    color={itemStatusColor(item.status)}
                    variant="filled"
                    tt="uppercase"
                  >
                    {item.status}
                  </Badge>
                  <Badge size="xs" color="gray" variant="outline">
                    {item.severity}
                  </Badge>
                  <Text size="sm" component="span">
                    <Text span fw={600}>
                      {item.label}:
                    </Text>{" "}
                    {item.detail}
                  </Text>
                </Group>
              </List.Item>
            ))}
          </List>
        </Box>
      ) : null}

      {completeness && completeness.followUps.length > 0 ? (
        <Box className="summary-followups">
          <Title order={3} mb="xs">
            Follow-up questions
          </Title>
          <Text size="sm" mb="sm" c="dimmed">
            Rules-drafted questions for the broker or submitter. Copy into an
            email as needed — no LLM polish in this slice.
          </Text>
          <List type="ordered" size="sm" spacing="sm">
            {completeness.followUps.map((q) => (
              <List.Item key={q.id}>
                <Stack gap={2}>
                  <Text size="sm">{q.question}</Text>
                  <Text size="xs" c="dimmed">
                    {q.reason} · source: {q.source}
                  </Text>
                </Stack>
              </List.Item>
            ))}
          </List>
        </Box>
      ) : completeness ? (
        <Box className="summary-followups">
          <Title order={3} mb="xs">
            Follow-up questions
          </Title>
          <Text size="sm" c="dimmed">
            No follow-ups — required fields look present with usable evidence.
          </Text>
        </Box>
      ) : null}

      <Box className="summary-copy">
        <Text size="sm" lh={1.65}>
          {contentOverview(record)}
        </Text>
      </Box>

      <div>
        <Group justify="space-between" align="flex-end" mb="sm" wrap="wrap">
          <div>
            <Title order={3}>
              Field review {fromLlm ? "(from PDF)" : "(fixture)"}
            </Title>
            {canLabel ? (
              <Text size="xs" c="dimmed" mt={4}>
                Labels save to local IndexedDB with this upload (browser-only;
                not synced). Export JSON to fold into eval goldens.
              </Text>
            ) : null}
          </div>
          {canLabel ? (
            <Button
              size="xs"
              variant="light"
              color="lagoon"
              disabled={labeledCount === 0 || saving}
              onClick={handleExport}
            >
              Export labels
            </Button>
          ) : null}
        </Group>
        <Table.ScrollContainer minWidth={canLabel ? 640 : 480}>
          <Table striped highlightOnHover withTableBorder verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Field</Table.Th>
                <Table.Th>Value</Table.Th>
                <Table.Th>Evidence</Table.Th>
                {canLabel ? <Table.Th>Label</Table.Th> : null}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {EXTRACTION_FIELD_META.map(({ key, label }) => {
                const field = data[key];
                const missing = field.value === null;
                const fieldReasons =
                  qc?.reasons.filter((r) => r.field === key) ?? [];
                return (
                  <Table.Tr key={key} bg={missing ? "slate.0" : undefined}>
                    <Table.Td fw={600}>
                      <Stack gap={4}>
                        <span>{label}</span>
                        {fieldReasons.map((reason) => (
                          <Badge
                            key={`${reason.code}-${reason.severity}`}
                            size="xs"
                            color={
                              reason.severity === "fail" ? "red" : "yellow"
                            }
                            variant="light"
                            w="fit-content"
                          >
                            {reason.code.replaceAll("_", " ")}
                          </Badge>
                        ))}
                      </Stack>
                    </Table.Td>
                    <Table.Td>{formatValue(field)}</Table.Td>
                    <Table.Td>
                      {field.excerpt ? (
                        <Stack gap={4}>
                          <Text size="sm">{field.excerpt}</Text>
                          {field.pageNumber !== null ? (
                            <Text size="xs" c="lagoon" tt="uppercase" fw={600}>
                              Page {field.pageNumber}
                            </Text>
                          ) : null}
                        </Stack>
                      ) : (
                        <Text size="sm" fs="italic" c="dimmed">
                          No evidence (field missing)
                        </Text>
                      )}
                    </Table.Td>
                    {canLabel ? (
                      <Table.Td>
                        <FieldLabelControls
                          fieldKey={key}
                          label={labels[key]}
                          disabled={saving}
                          onChange={(next) => void handleLabelChange(key, next)}
                        />
                      </Table.Td>
                    ) : null}
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </div>
    </Stack>
  );
}
