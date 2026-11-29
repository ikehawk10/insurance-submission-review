import { useCallback, useEffect, useState } from "react";
import { Container, Stack, Text, Title } from "@mantine/core";
import { ApiStatus } from "../components/ApiStatus";
import { SubmissionHistory } from "../components/SubmissionHistory";
import { UploadHint, UploadPdfButton } from "../components/UploadPdfButton";
import { listSubmissions } from "../lib/submissionsDb";
import type { SubmissionRecord } from "../types";

export function HomePage() {
  const [items, setItems] = useState<SubmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await listSubmissions());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Container size="md" py={{ base: 40, sm: 64 }} className="home-page">
      <Stack gap={48}>
        <header className="hero">
          <Text className="brand-mark" tt="uppercase">
            Insurance Submission Review
          </Text>
          <Title order={1} className="hero-title">
            Review submissions with evidence, not guesswork.
          </Title>
          <Text className="hero-lede" maw={520}>
            Upload up to five short text PDFs at once, keep a local history of
            recent files, and open any submission to read the document beside
            its content summary.
          </Text>
          <Stack gap="sm" mt="xl" align="flex-start">
            <ApiStatus />
            <UploadPdfButton size="lg" onUploaded={() => void refresh()} />
            <UploadHint />
          </Stack>
        </header>

        <SubmissionHistory
          items={items}
          loading={loading}
          onRetried={(next) =>
            setItems((prev) =>
              prev.map((item) => (item.id === next.id ? next : item)),
            )
          }
        />
      </Stack>
    </Container>
  );
}
