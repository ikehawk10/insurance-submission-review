import {
  Badge,
  Box,
  Group,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import {
  EXTRACTION_FIELD_META,
  submissionExtractionFixture,
  type ExtractedField,
  type SubmissionExtraction,
} from "@insurance-submission-review/shared";
import type { SubmissionRecord } from "../types";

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

type SummaryReviewProps = {
  record: SubmissionRecord;
};

/**
 * Summary of PDF contents for human review.
 * Field table uses Zod-validated LLM extraction when present; otherwise fixture.
 */
export function SummaryReview({ record }: SummaryReviewProps) {
  const { data, fromLlm } = reviewDataFor(record);

  return (
    <Stack gap="lg" className="summary-panel">
      <div>
        <Group gap="sm" mb={6}>
          <Title order={2}>Summary</Title>
          <Badge
            color={record.status === "ready" ? "lagoon" : "red"}
            variant="light"
          >
            {record.status === "ready"
              ? fromLlm
                ? "LLM extracted"
                : "Text only"
              : "Extraction failed"}
          </Badge>
        </Group>
        <Text c="dimmed" size="sm">
          {fromLlm
            ? "Zod-validated LLM field mapping with page evidence. Verify values against excerpts before trusting them."
            : "No LLM extraction on this record — showing the shared fixture for field layout. Re-upload once Ollama or OpenAI is configured (see README) to fill real values."}
        </Text>
      </div>

      <Box className="summary-copy">
        <Text size="sm" lh={1.65}>
          {contentOverview(record)}
        </Text>
      </Box>

      <div>
        <Title order={3} mb="sm">
          Field review {fromLlm ? "(from PDF)" : "(fixture)"}
        </Title>
        <Table.ScrollContainer minWidth={480}>
          <Table striped highlightOnHover withTableBorder verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Field</Table.Th>
                <Table.Th>Value</Table.Th>
                <Table.Th>Evidence</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {EXTRACTION_FIELD_META.map(({ key, label }) => {
                const field = data[key];
                const missing = field.value === null;
                return (
                  <Table.Tr key={key} bg={missing ? "slate.0" : undefined}>
                    <Table.Td fw={600}>{label}</Table.Td>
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
