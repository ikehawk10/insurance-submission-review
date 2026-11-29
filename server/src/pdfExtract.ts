import { PDFParse } from "pdf-parse";

/** Minimum non-whitespace characters for a page to count as having extractable text. */
const MIN_MEANINGFUL_CHARS = 20;

export type PdfPageText = {
  pageNumber: number;
  text: string;
};

export type PdfExtractSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

export class PdfExtractError extends Error {
  readonly code: "scanned_or_unsupported_pdf" | "invalid_pdf";

  constructor(
    code: "scanned_or_unsupported_pdf" | "invalid_pdf",
    message: string,
  ) {
    super(message);
    this.name = "PdfExtractError";
    this.code = code;
  }
}

/**
 * Normalize page text for emptiness checks.
 * PDF contents are untrusted data — we only measure length, never interpret as instructions.
 */
function meaningfulCharCount(text: string): number {
  return text.replace(/\s+/g, "").length;
}

function isNearEmpty(text: string): boolean {
  return meaningfulCharCount(text) < MIN_MEANINGFUL_CHARS;
}

/**
 * Extract per-page text from a PDF buffer using pdf-parse.
 * Throws PdfExtractError when the file is invalid or appears scanned/image-based.
 */
export async function extractPdfText(
  buffer: Buffer,
): Promise<PdfExtractSuccess> {
  const parser = new PDFParse({ data: buffer });

  try {
    const result = await parser.getText();
    const pages: PdfPageText[] = result.pages.map((page) => ({
      pageNumber: page.num,
      // Keep raw extracted text as opaque data for later increments.
      text: page.text.trim(),
    }));

    if (pages.length === 0) {
      throw new PdfExtractError(
        "scanned_or_unsupported_pdf",
        "This PDF has no pages with extractable text. It may be scanned, image-based, or otherwise unsupported. Please upload a text-based PDF.",
      );
    }

    const allNearEmpty = pages.every((page) => isNearEmpty(page.text));
    if (allNearEmpty) {
      throw new PdfExtractError(
        "scanned_or_unsupported_pdf",
        "This PDF appears to be scanned or image-based: little or no extractable text was found on its pages. Please upload a text-based PDF (not a scan).",
      );
    }

    return {
      pages,
      pageCount: pages.length,
    };
  } catch (err) {
    if (err instanceof PdfExtractError) {
      throw err;
    }

    const detail =
      err instanceof Error ? err.message : "Unknown parse failure";
    throw new PdfExtractError(
      "invalid_pdf",
      `Unable to read this file as a PDF (${detail}). Please upload a valid text-based PDF.`,
    );
  } finally {
    await parser.destroy();
  }
}
