import { config as loadEnv } from "dotenv";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import express from "express";
import multer from "multer";
import { extractFieldsWithLlm, LlmExtractError } from "./llmExtract.js";
import { extractPdfText, PdfExtractError } from "./pdfExtract.js";

// Load repo-root .env (npm workspaces run with cwd = server/)
const serverDir = fileURLToPath(new URL(".", import.meta.url));
loadEnv({ path: resolve(serverDir, "../../.env") });
loadEnv(); // also allow server/.env overrides

const PORT = Number(process.env.PORT) || 3001;
/** Short insurance PDFs only — keep uploads small. */
const MAX_PDF_BYTES = 5 * 1024 * 1024;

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

function handleMulterError(
  multerErr: unknown,
  res: express.Response,
): boolean {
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
    res.status(400).json({
      error: "upload_error",
      message: multerErr.message,
    });
    return true;
  }

  if (
    multerErr instanceof Error &&
    multerErr.message === "ONLY_PDF_ALLOWED"
  ) {
    res.status(400).json({
      error: "invalid_file_type",
      message: "Only PDF files are accepted. Please upload a .pdf file.",
    });
    return true;
  }

  res.status(400).json({
    error: "upload_error",
    message:
      multerErr instanceof Error ? multerErr.message : "Upload failed.",
  });
  return true;
}

function sendPdfExtractError(err: PdfExtractError, res: express.Response) {
  const status = err.code === "scanned_or_unsupported_pdf" ? 422 : 400;
  res.status(status).json({
    error: err.code,
    message: err.message,
  });
}

function sendLlmExtractError(err: LlmExtractError, res: express.Response) {
  const status =
    err.code === "missing_api_key"
      ? 503
      : err.code === "invalid_llm_output"
        ? 502
        : 502;
  res.status(status).json({
    error: err.code,
    message: err.message,
  });
}

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "insurance-submission-review-api",
    llmConfigured: Boolean(process.env.OPENAI_API_KEY?.trim()),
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
      const extracted = await extractPdfText(req.file.buffer);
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
      // Step 1: reuse Increment 2 text extraction (untrusted page text).
      const { pages, pageCount } = await extractPdfText(req.file.buffer);

      // Step 2: LLM maps page text → schema; Zod validates before respond.
      const extraction = await extractFieldsWithLlm(pages);

      res.json({
        pageCount,
        extraction,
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

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
  if (!process.env.OPENAI_API_KEY?.trim()) {
    console.warn(
      "OPENAI_API_KEY is not set — POST /api/extract will return 503 until configured.",
    );
  }
});
