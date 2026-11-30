import { useEffect, useState } from "react";
import {
  Anchor,
  Container,
  Grid,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { Link, useParams } from "react-router-dom";
import { PdfViewer } from "../components/PdfViewer";
import { SummaryReview } from "../components/SummaryReview";
import { UploadPdfButton } from "../components/UploadPdfButton";
import { getSubmission } from "../lib/submissionsDb";
import type { SubmissionRecord } from "../types";

export function SubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [record, setRecord] = useState<SubmissionRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!id) {
        setMissing(true);
        setLoading(false);
        return;
      }

      setLoading(true);
      const next = await getSubmission(id);
      if (cancelled) {
        return;
      }
      if (!next) {
        setMissing(true);
        setRecord(null);
      } else {
        setMissing(false);
        setRecord(next);
      }
      setLoading(false);
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return (
    <Container size="xl" py={{ base: 28, sm: 40 }} className="detail-page">
      <Stack gap="xl">
        <Group justify="space-between" align="flex-start" wrap="wrap">
          <Stack gap={6}>
            <Anchor component={Link} to="/" size="sm" c="lagoon">
              ← All uploads
            </Anchor>
            <Text className="brand-mark" tt="uppercase">
              Insurance Submission Review
            </Text>
            {record ? (
              <>
                <Title order={1} maw={720}>
                  {record.fileName}
                </Title>
                <Text c="dimmed" size="sm">
                  Uploaded{" "}
                  {new Intl.DateTimeFormat(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(record.uploadedAt))}
                </Text>
              </>
            ) : (
              <Title order={1}>Submission</Title>
            )}
          </Stack>
          <UploadPdfButton size="sm" />
        </Group>

        {loading ? (
          <Group justify="center" py="xl">
            <Loader color="lagoon" />
          </Group>
        ) : missing || !record ? (
          <Text>
            This upload was not found in local history. It may have been cleared
            from this browser.{" "}
            <Anchor component={Link} to="/">
              Back to uploads
            </Anchor>
          </Text>
        ) : (
          <Grid gutter={{ base: "lg", md: "xl" }}>
            <Grid.Col span={{ base: 12, md: 6 }}>
              <SummaryReview
                record={record}
                onRecordChange={(next) => setRecord(next)}
                onRetried={(next) => setRecord(next)}
              />
            </Grid.Col>
            <Grid.Col span={{ base: 12, md: 6 }}>
              <Stack gap="sm" className="pdf-panel">
                <Title order={2}>PDF</Title>
                <Text c="dimmed" size="sm">
                  Original uploaded file, rendered in-browser from local history.
                </Text>
                <PdfViewer blob={record.pdfBlob} fileName={record.fileName} />
              </Stack>
            </Grid.Col>
          </Grid>
        )}
      </Stack>
    </Container>
  );
}
