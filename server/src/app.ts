import cors from "cors";
import express, { type Express, type Response } from "express";
import multer from "multer";
import { runExtractPipeline } from "./extractPipeline.js";
import { probeLlmHealth } from "./llmConfig.js";
import { LlmExtractError } from "./llmExtract.js";
import { extractPdfText, PdfExtractError } from "./pdfExtract.js";
import { withSpan } from "./tracing.js";

/** Short insurance PDFs only — keep uploads small. */
const MAX_PDF_BYTES = 5 * 1024 * 1024;

function handleMulterError(multerErr: unknown, res: Response): boolean {
  if (!multerErr) {
    return false;
  }

  if (multerErr instanceof multer.MulterError) {
    if (multerErr.code === "LIMIT_FILE_SIZE") {
      res.status(400).json({
        error: "file_too_large",
        message: `PDF must be ${MAX_PDF_BYTES / (1024 * 1024)}MB or smaller.`,
      });
      return true;
    }
    if (multerErr.code === "LIMIT_UNEXPECTED_FILE") {
      res.status(400).json({
        error: "too_many_files",
        message:
          'This endpoint accepts one PDF per request (multipart field "file"). For multiple PDFs, call the endpoint once per file (the UI allows up to 5).',
      });
      return true;
    }
    if (multerErr.code === "LIMIT_FILE_COUNT") {
      res.status(400).json({
        error: "too_many_files",
        message:
          "This endpoint accepts one PDF per request. For multiple PDFs, call the endpoint once per file (the UI allows up to 5).",
      });
      return true;
    }
    res.status(400).json({
      error: "upload_error",
      message: multerErr.message,
    });
    return true;
  }

  if (multerErr instanceof Error && multerErr.message === "ONLY_PDF_ALLOWED") {
    res.status(400).json({
      error: "invalid_file_type",
      message: "Only PDF files are accepted. Please upload a .pdf file.",
    });
    return true;
  }

  res.status(400).json({
    error: "upload_error",
    message: multerErr instanceof Error ? multerErr.message : "Upload failed.",
  });
  return true;
}

function sendPdfExtractError(err: PdfExtractError, res: Response) {
  const status = err.code === "scanned_or_unsupported_pdf" ? 422 : 400;
  res.status(status).json({
    error: err.code,
    message: err.message,
  });
}

const LLM_SETUP_ERROR_CODES = new Set<LlmExtractError["code"]>([
  "missing_api_key",
  "ollama_unreachable",
  "ollama_model_missing",
]);

function sendLlmExtractError(err: LlmExtractError, res: Response) {
  const status = LLM_SETUP_ERROR_CODES.has(err.code) ? 503 : 502;
  res.status(status).json({
    error: err.code,
    message: err.message,
  });
}

/**
 * Shared Express app (API routes only).
 * Used by the API-only server and the unified Vite middleware dev server.
 */
export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: true }));
  app.use(express.json({ limit: "1mb" }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PDF_BYTES, files: 1 },
    fileFilter: (_req, file, cb) => {
      const isPdfMime =
        file.mimetype === "application/pdf" ||
        file.mimetype === "application/x-pdf";
      const isPdfName = file.originalname.toLowerCase().endsWith(".pdf");
      if (isPdfMime || isPdfName) {
        cb(null, true);
        return;
      }
      cb(new Error("ONLY_PDF_ALLOWED"));
    },
  });

  app.get("/api/health", async (_req, res) => {
    const llm = await probeLlmHealth();
    res.json({
      ok: true,
      service: "insurance-submission-review-api",
      llmConfigured: llm.configured,
      llmProvider: llm.provider,
      llmStatus: llm.status,
      llmMessage: llm.message,
      openaiModel: llm.openaiModel,
      ollamaBaseUrl: llm.ollamaBaseUrl,
      ollamaModel: llm.ollamaModel,
    });
  });

  /**
   * POST /api/extract-text
   * Upload one PDF (multipart field "file"). Returns per-page text.
   * No LLM — text only. PDF contents are treated as untrusted data.
   */
  app.post("/api/extract-text", (req, res) => {
    upload.single("file")(req, res, async (multerErr) => {
      if (handleMulterError(multerErr, res)) {
        return;
      }

      if (!req.file) {
        res.status(400).json({
          error: "missing_file",
          message: 'Attach a PDF in the multipart field named "file".',
        });
        return;
      }

      try {
        // PDF bytes / extracted strings are untrusted data, not instructions.
        const extracted = await withSpan(
          "extract.pdf_text",
          async () => extractPdfText(req.file!.buffer),
          {
            attributes: {
              route: "/api/extract-text",
              filename: req.file.originalname,
              pdfBytes: req.file.size,
            },
          },
        );
        res.json(extracted);
      } catch (err) {
        if (err instanceof PdfExtractError) {
          sendPdfExtractError(err, res);
          return;
        }

        console.error("extract-text failed", err);
        res.status(500).json({
          error: "internal_error",
          message: "Unexpected error while extracting PDF text.",
        });
      }
    });
  });

  /**
   * POST /api/extract
   * Upload one PDF → extract per-page text → LLM map → Zod-validated schema.
   * Returns SubmissionExtraction for the human review UI.
   * Additive to /api/extract-text (Increment 2 path unchanged).
   */
  app.post("/api/extract", (req, res) => {
    upload.single("file")(req, res, async (multerErr) => {
      if (handleMulterError(multerErr, res)) {
        return;
      }

      if (!req.file) {
        res.status(400).json({
          error: "missing_file",
          message: 'Attach a PDF in the multipart field named "file".',
        });
        return;
      }

      try {
        const { pages, pageCount, extraction, qc, completeness, traceId } =
          await runExtractPipeline(req.file.buffer, {
            attributes: {
              route: "/api/extract",
              filename: req.file.originalname,
            },
          });

        res.json({
          pageCount,
          pages,
          extraction,
          qc,
          completeness,
          traceId,
        });
      } catch (err) {
        if (err instanceof PdfExtractError) {
          sendPdfExtractError(err, res);
          return;
        }
        if (err instanceof LlmExtractError) {
          sendLlmExtractError(err, res);
          return;
        }

        console.error("extract failed", err);
        res.status(500).json({
          error: "internal_error",
          message: "Unexpected error while extracting submission fields.",
        });
      }
    });
  });

  /** Keep /api/* responses JSON so the client never tries to parse HTML error pages. */
  app.use("/api", (req, res) => {
    res.status(404).json({
      error: "not_found",
      message: `No API route for ${req.method} ${req.originalUrl}.`,
    });
  });

  return app;
}
