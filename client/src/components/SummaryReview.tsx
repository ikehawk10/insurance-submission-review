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
      "Text could not be extracted from this PDF, so no content review is available yet."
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

type SummaryReviewProps = {
  record: SubmissionRecord;
};

/**
 * Summary of PDF contents for human review.
 * Structured fields still use the Increment 1 fixture until Increment 3 (LLM).
 * Content overview uses real extracted page text from Increment 2.
 */
export function SummaryReview({ record }: SummaryReviewProps) {
  return (
    <Stack gap="lg" className="summary-panel">
      <div>
        <Group gap="sm" mb={6}>
          <Title order={2}>Summary</Title>
          <Badge color={record.status === "ready" ? "lagoon" : "red"} variant="light">
            {record.status === "ready" ? "Text extracted" : "Extraction failed"}
          </Badge>
        </Group>
        <Text c="dimmed" size="sm">
          Content overview from extracted PDF text. Structured business fields
          below are still the shared fixture until LLM mapping lands.
        </Text>
      </div>

      <Box className="summary-copy">
        <Text size="sm" lh={1.65}>
          {contentOverview(record)}
        </Text>
      </Box>

      <div>
        <Title order={3} mb="sm">
          Field review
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
                const field = submissionExtractionFixture[key];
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
