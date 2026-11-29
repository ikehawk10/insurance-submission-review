import {
  EXTRACTION_FIELD_META,
  submissionExtractionFixture,
  type ExtractedField,
} from "@insurance-submission-review/shared";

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
  return (
    <main className="page">
      <header className="header">
        <p className="eyebrow">Increment 1 · Static fixture</p>
        <h1>Insurance Submission Review</h1>
        <p className="lede">
          Review extracted business fields and their page-level evidence. Missing
          facts stay empty — nothing is invented.
        </p>
      </header>

      <section className="review" aria-labelledby="review-heading">
        <div className="review-intro">
          <h2 id="review-heading">Extraction review</h2>
          <p>
            Showing a validated static fixture. PDF upload and LLM extraction
            land in later increments.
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
