import { useState, type FormEvent } from "react";
import {
  EXTRACTION_FIELD_META,
  submissionExtractionFixture,
  type ExtractedField,
  type SubmissionExtraction,
} from "@insurance-submission-review/shared";

type PdfPageText = {
  pageNumber: number;
  text: string;
};

type ExtractTextSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

type ExtractFieldsSuccess = {
  pageCount: number;
  extraction: SubmissionExtraction;
};

type ApiErrorBody = {
  error?: string;
  message?: string;
};

type Mode = "text" | "fields";

function formatValue(field: ExtractedField): string {
  if (field.value === null) {
    return "—";
  }
  if (typeof field.value === "number") {
    return field.value.toLocaleString("en-US");
  }
  return field.value;
}

function ReviewRow({
  label,
  field,
}: {
  label: string;
  field: ExtractedField;
}) {
  const missing = field.value === null;

  return (
    <tr className={missing ? "missing" : undefined}>
      <th scope="row">{label}</th>
      <td className="value">{formatValue(field)}</td>
      <td className="evidence">
        {field.excerpt ? (
          <blockquote>
            <p>{field.excerpt}</p>
            {field.pageNumber !== null ? (
              <footer>Page {field.pageNumber}</footer>
            ) : null}
          </blockquote>
        ) : (
          <span className="no-evidence">No evidence (field missing)</span>
        )}
      </td>
    </tr>
  );
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>("fields");
  const [textResult, setTextResult] = useState<ExtractTextSuccess | null>(
    null,
  );
  const [extraction, setExtraction] = useState<SubmissionExtraction | null>(
    null,
  );
  const [usingFixture, setUsingFixture] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setError("Choose a PDF file first.");
      return;
    }

    setBusy(true);
    setError(null);
    setTextResult(null);

    const endpoint = mode === "text" ? "/api/extract-text" : "/api/extract";

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch(endpoint, {
        method: "POST",
        body,
      });

      const payload = (await response.json()) as
        | ExtractTextSuccess
        | ExtractFieldsSuccess
        | ApiErrorBody;

      if (!response.ok) {
        const message =
          "message" in payload && payload.message
            ? payload.message
            : `Request failed (${response.status}).`;
        setError(message);
        return;
      }

      if (mode === "text") {
        setTextResult(payload as ExtractTextSuccess);
        return;
      }

      const fieldsPayload = payload as ExtractFieldsSuccess;
      setExtraction(fieldsPayload.extraction);
      setUsingFixture(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Network error during upload.",
      );
    } finally {
      setBusy(false);
    }
  }

  const reviewData = extraction ?? submissionExtractionFixture;

  return (
    <main className="page">
      <header className="header">
        <p className="eyebrow">Increment 3 · LLM field extraction</p>
        <h1>Insurance Submission Review</h1>
        <p className="lede">
          Upload a short text-based PDF. Extract per-page text, or map page text
          through an LLM into the validated review schema (with excerpts and
          page numbers). Missing facts stay null.
        </p>
      </header>

      <section className="upload" aria-labelledby="upload-heading">
        <div className="upload-intro">
          <h2 id="upload-heading">PDF upload</h2>
          <p>
            <code>POST /api/extract</code> runs text extract then LLM → Zod.
            <code> POST /api/extract-text</code> stays text-only (Increment 2).
          </p>
        </div>

        <form className="upload-form" onSubmit={onSubmit}>
          <fieldset className="mode-fieldset">
            <legend>Mode</legend>
            <label>
              <input
                type="radio"
                name="mode"
                value="fields"
                checked={mode === "fields"}
                onChange={() => setMode("fields")}
              />
              Extract fields (LLM)
            </label>
            <label>
              <input
                type="radio"
                name="mode"
                value="text"
                checked={mode === "text"}
                onChange={() => setMode("text")}
              />
              Text only
            </label>
          </fieldset>

          <label className="file-label">
            <span>PDF file</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setError(null);
                setTextResult(null);
              }}
            />
          </label>
          <button type="submit" disabled={busy || !file}>
            {busy
              ? mode === "fields"
                ? "Extracting fields…"
                : "Extracting text…"
              : mode === "fields"
                ? "Extract fields"
                : "Extract text"}
          </button>
        </form>

        {error ? (
          <p className="upload-error" role="alert">
            {error}
          </p>
        ) : null}

        {textResult ? (
          <div className="page-text-results">
            <p className="page-text-summary">
              Extracted {textResult.pageCount} page
              {textResult.pageCount === 1 ? "" : "s"}.
            </p>
            <ol className="page-text-list">
              {textResult.pages.map((page) => (
                <li key={page.pageNumber}>
                  <h3>Page {page.pageNumber}</h3>
                  <pre>{page.text || "(empty)"}</pre>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </section>

      <section className="review" aria-labelledby="review-heading">
        <div className="review-intro">
          <h2 id="review-heading">
            Extraction review
            {usingFixture ? " (fixture)" : " (from PDF)"}
          </h2>
          <p>
            {usingFixture
              ? "Static Increment 1 fixture until you run Extract fields."
              : "Zod-validated LLM extraction — verify values against excerpts before trusting them."}
          </p>
        </div>

        <div className="table-wrap">
          <table className="review-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Value</th>
                <th scope="col">Evidence</th>
              </tr>
            </thead>
            <tbody>
              {EXTRACTION_FIELD_META.map(({ key, label }) => (
                <ReviewRow
                  key={key}
                  label={label}
                  field={reviewData[key]}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
