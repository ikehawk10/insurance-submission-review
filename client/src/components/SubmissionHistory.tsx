import {
  Badge,
  Group,
  Stack,
  Text,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { Link } from "react-router-dom";
import { RetryExtractButton } from "./RetryExtractButton";
import type { SubmissionRecord } from "../types";

function formatWhen(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type SubmissionHistoryProps = {
  items: SubmissionRecord[];
  loading?: boolean;
  onRetried?: (record: SubmissionRecord) => void;
};

export function SubmissionHistory({
  items,
  loading,
  onRetried,
}: SubmissionHistoryProps) {
  return (
    <Stack gap="md" className="history-section">
      <div>
        <Title order={2}>Recent uploads</Title>
        <Text c="dimmed" size="sm" mt={4}>
          Open a submission to view the PDF and its content summary. Failed
          rows can retry extraction using the saved file.
        </Text>
      </div>

      {loading ? (
        <Text c="dimmed" size="sm">
          Loading history…
        </Text>
      ) : items.length === 0 ? (
        <Text c="dimmed" className="history-empty">
          No uploads yet. Use the button above to add up to five PDFs.
        </Text>
      ) : (
        <ul className="history-list">
          {items.map((item) => (
            <li key={item.id}>
              <UnstyledButton
                component={Link}
                to={`/submissions/${item.id}`}
                className="history-row"
              >
                <Group justify="space-between" wrap="nowrap" gap="md">
                  <Stack gap={2} style={{ minWidth: 0 }}>
                    <Text fw={600} lineClamp={1}>
                      {item.fileName}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {formatWhen(item.uploadedAt)} ·{" "}
                      {formatBytes(item.fileSize)}
                      {item.pageCount
                        ? ` · ${item.pageCount} page${item.pageCount === 1 ? "" : "s"}`
                        : ""}
                    </Text>
                  </Stack>
                  <Group gap="sm" wrap="nowrap" style={{ flexShrink: 0 }}>
                    {item.status === "failed" ? (
                      <RetryExtractButton
                        record={item}
                        onRetried={onRetried}
                        size="xs"
                        compact
                      />
                    ) : null}
                    <Badge
                      color={item.status === "ready" ? "lagoon" : "red"}
                      variant="light"
                    >
                      {item.status === "ready" ? "Ready" : "Failed"}
                    </Badge>
                  </Group>
                </Group>
              </UnstyledButton>
            </li>
          ))}
        </ul>
      )}
    </Stack>
  );
}
