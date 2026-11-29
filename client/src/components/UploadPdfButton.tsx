import { useRef, useState } from "react";
import { Button, FileButton, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useNavigate } from "react-router-dom";
import {
  isPdfFile,
  MAX_BULK_PDF_UPLOADS,
} from "../lib/uploadLimits";
import {
  uploadOneSubmission,
  type UploadFileResult,
} from "../lib/uploadSubmission";
import type { SubmissionRecord } from "../types";

type UploadPdfButtonProps = {
  onUploaded?: (records: SubmissionRecord[]) => void;
  size?: "sm" | "md" | "lg";
  fullWidth?: boolean;
};

function summarizeBatch(results: UploadFileResult[]): {
  title: string;
  message: string;
  color: string;
} {
  const ok = results.filter((r) => r.ok);
  const failed = results.filter((r) => !r.ok);

  if (failed.length === 0) {
    return {
      color: "lagoon",
      title:
        ok.length === 1 ? "PDF uploaded" : `${ok.length} PDFs uploaded`,
      message:
        ok.length === 1
          ? `${ok[0].fileName} is ready for review.`
          : `All ${ok.length} files are ready for review.`,
    };
  }

  if (ok.length === 0) {
    const firstError = failed[0]?.record.errorMessage;
    return {
      color: "red",
      title:
        failed.length === 1
          ? "Could not extract submission"
          : `All ${failed.length} uploads failed`,
      message:
        failed.length === 1
          ? (firstError ?? "Upload failed.")
          : failed
              .map((r) => `${r.fileName}: ${r.record.errorMessage ?? "failed"}`)
              .join(" · "),
    };
  }

  return {
    color: "yellow",
    title: `${ok.length} succeeded, ${failed.length} failed`,
    message: failed
      .map((r) => `${r.fileName}: ${r.record.errorMessage ?? "failed"}`)
      .join(" · "),
  };
}

export function UploadPdfButton({
  onUploaded,
  size = "md",
  fullWidth,
}: UploadPdfButtonProps) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [progressLabel, setProgressLabel] = useState<string | null>(null);
  const resetRef = useRef<() => void>(null);

  async function handleFiles(files: File[] | null) {
    if (!files || files.length === 0) {
      return;
    }

    if (files.length > MAX_BULK_PDF_UPLOADS) {
      notifications.show({
        color: "red",
        title: "Too many files",
        message: `You can upload at most ${MAX_BULK_PDF_UPLOADS} PDFs at a time. You selected ${files.length}.`,
      });
      resetRef.current?.();
      return;
    }

    const nonPdf = files.filter((f) => !isPdfFile(f));
    if (nonPdf.length > 0) {
      notifications.show({
        color: "red",
        title: "Only PDF files are accepted",
        message: `Not a PDF: ${nonPdf.map((f) => f.name).join(", ")}`,
      });
      resetRef.current?.();
      return;
    }

    setBusy(true);
    const results: UploadFileResult[] = [];

    try {
      // Sequential: one /api/extract call per file so a failure cannot abort others,
      // and we avoid slamming the LLM with parallel requests.
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        setProgressLabel(
          files.length === 1
            ? "Extracting…"
            : `Extracting ${i + 1} of ${files.length}…`,
        );
        results.push(await uploadOneSubmission(file));
      }

      const records = results.map((r) => r.record);
      onUploaded?.(records);

      const summary = summarizeBatch(results);
      notifications.show({
        color: summary.color,
        title: summary.title,
        message: summary.message,
      });

      // Single file → detail (existing UX). Batch → stay on home so history shows all.
      if (files.length === 1 && results[0]) {
        navigate(`/submissions/${results[0].record.id}`);
      }
    } finally {
      setBusy(false);
      setProgressLabel(null);
      resetRef.current?.();
    }
  }

  return (
    <FileButton
      resetRef={resetRef}
      onChange={handleFiles}
      accept="application/pdf,.pdf"
      multiple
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
          {busy
            ? (progressLabel ?? "Extracting…")
            : "Upload PDFs"}
        </Button>
      )}
    </FileButton>
  );
}

export function UploadHint() {
  return (
    <Text size="sm" c="dimmed">
      Select up to {MAX_BULK_PDF_UPLOADS} text-based PDFs (5MB each). Field
      extraction uses <code>LLM_PROVIDER</code> (local Ollama or OpenAI — see
      README). Each file is processed separately — one failure does not cancel
      the rest. Scanned or empty files stay in history with an error
      explanation.
    </Text>
  );
}
