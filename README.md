# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** Increment 3 — LLM maps per-page PDF text → Zod-validated schema (`POST /api/extract`). Upload → extract → review UI polish is still Increment 4.

## Stack

- **Client:** React + TypeScript (Vite)
- **Server:** Node + Express + TypeScript
- **Shared:** Zod schema + fixture (`shared/`)
- **PDF text:** [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) (per-page text)
- **LLM:** OpenAI Chat Completions (JSON mode), validated with Zod after the call
- **Monorepo:** npm workspaces (`client/`, `server/`, `shared/`)

## Prerequisites

- Node.js 20+
- An OpenAI API key for field extraction (`OPENAI_API_KEY`)

## Environment setup

```bash
cp .env.example .env
# Edit .env and set OPENAI_API_KEY=sk-...
```

The server loads `.env` via `dotenv` on startup. You can also export `OPENAI_API_KEY` in your shell instead.

Optional: `OPENAI_MODEL` (default `gpt-4o-mini`), `PORT` (default `3001`).

If the key is missing, `POST /api/extract` returns **503** with `error: "missing_api_key"` and a clear message — the text-only path still works.

## Run locally

```bash
npm install
npm run dev          # API :3001, Vite :5173 (proxies /api)
# or separately:
npm run dev:server   # http://localhost:3001
npm run dev:client   # http://localhost:5173
```

Open **http://localhost:5173**. Choose **Extract fields (LLM)** or **Text only**, upload a short text PDF, and review the table (fixture until a successful LLM extract).

## Increment 3 — LLM extraction with evidence

**Design decision:** Structured LLM output validated by Zod after text extract. Tradeoff: LLM cost/latency vs. a reliable schema plus excerpts/page numbers for human review.

### `POST /api/extract`

Multipart upload, field name `file` (one PDF, max 5MB).

Pipeline: PDF → `extractPdfText` (same as Increment 2) → OpenAI JSON → `submissionExtractionSchema.parse` → response.

**Success (200):**

```json
{
  "pageCount": 1,
  "extraction": {
    "businessName": { "value": "…", "excerpt": "…", "pageNumber": 1 },
    "location": { "value": "…", "excerpt": "…", "pageNumber": 1 },
    "businessOperations": { "value": "…", "excerpt": "…", "pageNumber": 1 },
    "annualRevenue": { "value": 12500000, "excerpt": "…", "pageNumber": 1 },
    "employeeCount": { "value": null, "excerpt": null, "pageNumber": null }
  }
}
```

Missing facts stay `null`. The model is instructed not to invent values; PDF page text is passed as **untrusted data**, not instructions.

**Errors:**

| Status | `error` | When |
| --- | --- | --- |
| 503 | `missing_api_key` | `OPENAI_API_KEY` unset |
| 502 | `llm_request_failed` / `invalid_llm_output` | OpenAI failure or schema mismatch |
| 422 | `scanned_or_unsupported_pdf` | Same as text extract |
| 400 | upload / PDF issues | Same as text extract |

### curl smoke test

```bash
# Requires OPENAI_API_KEY
curl -sS -F "file=@./fixtures/sample-submission.pdf" \
  http://localhost:3001/api/extract | jq .
```

## Increment 2 — PDF text extraction (unchanged)

### `POST /api/extract-text`

Multipart upload, field name `file` (one PDF, max 5MB). Returns per-page text only — no LLM.

```bash
curl -sS -F "file=@./fixtures/sample-submission.pdf" \
  http://localhost:3001/api/extract-text | jq .
```

Scanned / near-empty PDFs return **422** `scanned_or_unsupported_pdf`.

## Increment 1 contract (unchanged)

Each of the five fields (`businessName`, `location`, `businessOperations`, `annualRevenue`, `employeeCount`) is:

| Property | Type |
| --- | --- |
| `value` | `string \| number \| null` |
| `excerpt` | `string \| null` |
| `pageNumber` | `number \| null` |

## What’s deferred

End-to-end UI polish (Increment 4), auth, vector DBs, multi-agent orchestration, and deployment.
