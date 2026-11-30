import {
  extractFieldsWithLlm,
  type ExtractFieldsOptions,
} from "./llmExtract.js";
import { extractPdfText, type PdfPageText } from "./pdfExtract.js";
import { withSpan, type ActiveSpan } from "./tracing.js";
import {
  runExtractionQc,
  type ExtractionQc,
  type SubmissionExtraction,
} from "@insurance-submission-review/shared";

export type ExtractPipelineResult = {
  pageCount: number;
  pages: PdfPageText[];
  extraction: SubmissionExtraction;
  /** Deterministic post-Zod QC gates (pass / needs_review / fail). */
  qc: ExtractionQc;
  traceId: string;
};

export type ExtractPipelineOptions = {
  /** Optional LLM options (provider / injectable client). */
  llm?: ExtractFieldsOptions;
  /** Attach attributes on the root span (e.g. fixture id, filename). */
  attributes?: Record<string, unknown>;
  /** Existing parent span (evals / nested calls). */
  parent?: ActiveSpan;
};

/**
 * Shared PDF → text → LLM → Zod pipeline with structured tracing.
 * Used by POST /api/extract and the extraction eval runner.
 */
export async function runExtractPipeline(
  pdfBuffer: Buffer,
  options: ExtractPipelineOptions = {},
): Promise<ExtractPipelineResult> {
  const rootAttrs = {
    pdfBytes: pdfBuffer.byteLength,
    ...options.attributes,
  };

  return withSpan(
    "extract.pipeline",
    async (root) => {
      const { pages, pageCount } = await withSpan(
        "extract.pdf_text",
        async (pdfSpan) => {
          const extracted = await extractPdfText(pdfBuffer);
          pdfSpan.event("pdf_text.extracted", {
            pageCount: extracted.pageCount,
            meaningfulPages: extracted.pages.filter((p) => p.text.length > 0)
              .length,
          });
          return extracted;
        },
        { traceId: root.traceId, parentSpanId: root.spanId },
      );

      const extraction = await withSpan(
        "extract.llm_call",
        async (llmSpan) => {
          llmSpan.event("llm.request", { pageCount });
          const result = await extractFieldsWithLlm(pages, options.llm);
          llmSpan.event("llm.response_validated", {
            // Counts only — never log raw PDF/LLM content by default.
            nonNullFields: Object.values(result).filter((f) => f.value !== null)
              .length,
          });
          return result;
        },
        { traceId: root.traceId, parentSpanId: root.spanId },
      );

      // Validation is already inside extractFieldsWithLlm; emit an explicit
      // span so traces show the learning stages clearly.
      await withSpan(
        "extract.validation",
        async (valSpan) => {
          valSpan.event("schema.ok", {
            fieldCount: Object.keys(extraction).length,
          });
        },
        { traceId: root.traceId, parentSpanId: root.spanId },
      );

      // Deterministic QC after Zod — no extra LLM call.
      const qc = await withSpan(
        "extract.qc",
        async (qcSpan) => {
          const result = runExtractionQc(extraction, pages);
          qcSpan.event("qc.completed", {
            status: result.status,
            reasonCount: result.reasons.length,
            reasonCodes: result.reasons.map((r) => r.code),
          });
          return result;
        },
        { traceId: root.traceId, parentSpanId: root.spanId },
      );

      return {
        pageCount,
        pages,
        extraction,
        qc,
        traceId: root.traceId,
      };
    },
    {
      traceId: options.parent?.traceId,
      parentSpanId: options.parent?.spanId,
      attributes: rootAttrs,
    },
  );
}
