import { useState, type FormEvent } from "react";
import {
  EXTRACTION_FIELD_META,
  submissionExtractionFixture,
  type ExtractedField,
} from "@insurance-submission-review/shared";

type PdfPageText = {
  pageNumber: number;
  text: string;
};

type ExtractSuccess = {
  pages: PdfPageText[];
  pageCount: number;
};

type ExtractErrorBody = {
  error?: string;
  message?: string;
};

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
  const [extractResult, setExtractResult] = useState<ExtractSuccess | null>(
    null,
  );
  const [extractError, setExtractError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) {
      setExtractError("Choose a PDF file first.");
      return;
    }

    setBusy(true);
    setExtractError(null);
    setExtractResult(null);

    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/extract-text", {
        method: "POST",
        body,
      });

      const payload = (await response.json()) as
        | ExtractSuccess
        | ExtractErrorBody;

      if (!response.ok) {
        const message =
          "message" in payload && payload.message
            ? payload.message
            : `Upload failed (${response.status}).`;
        setExtractError(message);
        return;
      }

      setExtractResult(payload as ExtractSuccess);
    } catch (err) {
      setExtractError(
        err instanceof Error ? err.message : "Network error during upload.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <header className="header">
        <p className="eyebrow">Increment 2 · PDF text extraction</p>
        <h1>Insurance Submission Review</h1>
        <p className="lede">
          Upload a short text-based PDF to extract per-page text. Field mapping
          with an LLM comes in a later increment — the review table below is
          still the static fixture.
        </p>
      </header>

      <section className="upload" aria-labelledby="upload-heading">
        <div className="upload-intro">
          <h2 id="upload-heading">PDF text smoke test</h2>
          <p>
            Posts to <code>POST /api/extract-text</code>. Scanned or empty PDFs
            return a clear error — no LLM involved.
          </p>
        </div>

        <form className="upload-form" onSubmit={onSubmit}>
          <label className="file-label">
            <span>PDF file</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setExtractError(null);
                setExtractResult(null);
              }}
            />
          </label>
          <button type="submit" disabled={busy || !file}>
            {busy ? "Extracting…" : "Extract text"}
          </button>
        </form>

        {extractError ? (
          <p className="upload-error" role="alert">
            {extractError}
          </p>
        ) : null}

        {extractResult ? (
          <div className="page-text-results">
            <p className="page-text-summary">
              Extracted {extractResult.pageCount} page
              {extractResult.pageCount === 1 ? "" : "s"}.
            </p>
            <ol className="page-text-list">
              {extractResult.pages.map((page) => (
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
          <h2 id="review-heading">Extraction review (fixture)</h2>
          <p>
            Static Increment 1 fixture — wired end-to-end extraction is
            Increment 4.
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
                  field={submissionExtractionFixture[key]}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
