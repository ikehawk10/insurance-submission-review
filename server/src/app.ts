import cors from "cors";
import express, { type Express } from "express";
import multer from "multer";
import { extractPdfText, PdfExtractError } from "./pdfExtract.js";

/** Short insurance PDFs only — keep uploads small. */
const MAX_PDF_BYTES = 5 * 1024 * 1024;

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

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      service: "insurance-submission-review-api",
    });
  });

  /**
   * POST /api/extract-text
   * Upload one PDF (multipart field "file"). Returns per-page text.
   * No LLM — text only. PDF contents are treated as untrusted data.
   */
  app.post("/api/extract-text", (req, res) => {
    upload.single("file")(req, res, async (multerErr) => {
      if (multerErr) {
        if (multerErr instanceof multer.MulterError) {
          if (multerErr.code === "LIMIT_FILE_SIZE") {
            res.status(400).json({
              error: "file_too_large",
              message: `PDF must be ${MAX_PDF_BYTES / (1024 * 1024)}MB or smaller.`,
            });
            return;
          }
          res.status(400).json({
            error: "upload_error",
            message: multerErr.message,
          });
          return;
        }

        if (
          multerErr instanceof Error &&
          multerErr.message === "ONLY_PDF_ALLOWED"
        ) {
          res.status(400).json({
            error: "invalid_file_type",
            message: "Only PDF files are accepted. Please upload a .pdf file.",
          });
          return;
        }

        res.status(400).json({
          error: "upload_error",
          message:
            multerErr instanceof Error ? multerErr.message : "Upload failed.",
        });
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
        const extracted = await extractPdfText(req.file.buffer);
        res.json(extracted);
      } catch (err) {
        if (err instanceof PdfExtractError) {
          const status =
            err.code === "scanned_or_unsupported_pdf" ? 422 : 400;
          res.status(status).json({
            error: err.code,
            message: err.message,
          });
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

  /** Keep /api/* responses JSON so the client never tries to parse HTML error pages. */
  app.use("/api", (req, res) => {
    res.status(404).json({
      error: "not_found",
      message: `No API route for ${req.method} ${req.originalUrl}.`,
    });
  });

  return app;
}
