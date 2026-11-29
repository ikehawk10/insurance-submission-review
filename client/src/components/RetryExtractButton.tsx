import { useState, type MouseEvent } from "react";
import { Button } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { retrySubmission } from "../lib/uploadSubmission";
import type { SubmissionRecord } from "../types";

type RetryExtractButtonProps = {
  record: SubmissionRecord;
  onRetried?: (record: SubmissionRecord) => void;
  size?: "xs" | "sm" | "md" | "lg";
  compact?: boolean;
};

/** Re-extract using the PDF already stored in local history. */
export function RetryExtractButton({
  record,
  onRetried,
  size = "sm",
  compact = false,
}: RetryExtractButtonProps) {
  const [busy, setBusy] = useState(false);

  async function handleRetry(event?: MouseEvent<HTMLButtonElement>) {
    // History rows are links — don't navigate when Retry is clicked.
    event?.preventDefault();
    event?.stopPropagation();

    setBusy(true);
    try {
      const result = await retrySubmission(record);
      onRetried?.(result.record);
      if (result.ok) {
        notifications.show({
          color: "lagoon",
          title: "Extraction succeeded",
          message: `${result.fileName} is ready for review.`,
        });
      } else {
        notifications.show({
          color: "red",
          title: "Retry failed",
          message:
            result.record.errorMessage ?? "Could not extract submission.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      size={size}
      variant={compact ? "light" : "filled"}
      color="lagoon"
      loading={busy}
      loaderProps={{ type: "dots" }}
      onClick={(event) => void handleRetry(event)}
      className="retry-extract-cta"
    >
      {busy ? "Retrying…" : "Retry extraction"}
    </Button>
  );
}
