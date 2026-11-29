import { useRef, useState } from "react";
import { Button, FileButton, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "react-router-dom";
import { extractSubmissionFields } from "../lib/extractApi";
import {
  createSubmissionId,
  saveSubmission,
} from "../lib/submissionsDb";
import type { SubmissionRecord } from "../types";

type UploadPdfButtonProps = {
  onUploaded?: (record: SubmissionRecord) => void;
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
};

export function UploadPdfButton({
  onUploaded,
  size = "md",
  fullWidth,
}: UploadPdfButtonProps) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const resetRef = useRef<() => void>(null);

  async function handleFile(file: File | null) {
    if (!file) {
      return;
    }

    setBusy(true);
    const id = createSubmissionId();
    const uploadedAt = new Date().toISOString();

    try {
      const extracted = await extractSubmissionFields(file);
      const record: SubmissionRecord = {
        id,
        fileName: file.name,
        uploadedAt,
        fileSize: file.size,
        mimeType: file.type || "application/pdf",
        pdfBlob: file,
        status: "ready",
        pageCount: extracted.pageCount,
        pages: extracted.pages,
        extraction: extracted.extraction,
        errorMessage: null,
      };
      await saveSubmission(record);
      onUploaded?.(record);
      notifications.show({
        color: "lagoon",
        title: "PDF uploaded",
        message: `${file.name} is ready for review.`,
      });
      navigate(`/submissions/${id}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Upload failed unexpectedly.";
      const record: SubmissionRecord = {
        id,
        fileName: file.name,
        uploadedAt,
        fileSize: file.size,
        mimeType: file.type || "application/pdf",
        pdfBlob: file,
        status: "failed",
        pageCount: null,
        pages: [],
        extraction: null,
        errorMessage: message,
      };
      await saveSubmission(record);
      onUploaded?.(record);
      notifications.show({
        color: "red",
        title: "Could not extract submission",
        message,
      });
      navigate(`/submissions/${id}`);
    } finally {
      setBusy(false);
      resetRef.current?.();
    }
  }

  return (
    <FileButton
      resetRef={resetRef}
      onChange={handleFile}
      accept="application/pdf,.pdf"
      disabled={busy}
    >
      {(props) => (
        <Button
          {...props}
          size={size}
          fullWidth={fullWidth}
          loading={busy}
          loaderProps={{ type: "dots" }}
          className="upload-cta"
        >
          {busy ? "Extracting…" : "Upload a new PDF"}
        </Button>
      )}
    </FileButton>
  );
}

export function UploadHint() {
  return (
    <Text size="sm" c="dimmed">
      Text-based PDFs up to 5MB. Field extraction uses{" "}
      <code>LLM_PROVIDER</code> (local Ollama or OpenAI — see README). Scanned
      or empty files stay in history with an error explanation.
    </Text>
  );
}
