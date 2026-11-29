import { useEffect, useMemo } from "react";
import { Anchor, Box, Group, Stack, Text } from "@mantine/core";

type PdfViewerProps = {
  blob: Blob;
  fileName: string;
};

/**
 * In-browser PDF view via object URL.
 * Uses iframe instead of react-pdf to stay compatible with React 19.
 */
export function PdfViewer({ blob, fileName }: PdfViewerProps) {
  const fileUrl = useMemo(() => URL.createObjectURL(blob), [blob]);

  useEffect(() => {
    return () => {
      URL.revokeObjectURL(fileUrl);
    };
  }, [fileUrl]);

  return (
    <Stack gap="sm" className="pdf-viewer">
      <Group justify="space-between" align="center" wrap="nowrap">
        <Text size="sm" c="dimmed" lineClamp={1} title={fileName}>
          Viewing {fileName}
        </Text>
        <Anchor href={fileUrl} download={fileName} size="sm">
          Download
        </Anchor>
      </Group>

      <Box className="pdf-frame">
        <iframe
          title={`PDF preview: ${fileName}`}
          src={fileUrl}
          className="pdf-iframe"
        />
      </Box>
    </Stack>
  );
}
