# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** Mantine upload-history + PDF detail UI, unified local `npm run dev`, and Increment 3 LLM field extraction (`POST /api/extract`).

## Stack

- **Client:** React + TypeScript (Vite), Mantine UI, React Router (PDF preview via browser iframe)
- **Server:** Node + Express + TypeScript (unified Vite middleware in local `npm run dev`)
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

Optional: `OPENAI_MODEL` (default `gpt-4o-mini`), `PORT` (default `5173` for unified `npm run dev`, or `3001` for API-only).

If the key is missing, `POST /api/extract` returns **503** with `error: "missing_api_key"`. Text-only `POST /api/extract-text` still works.

## Run locally

**Preferred (one process — UI + API on the same origin):**

```bash
npm install
npm run dev
```

Open **one** of the URLs printed (e.g. **http://localhost:5173**) and stick with it.

`localhost` and `127.0.0.1` are different browser origins — upload history (IndexedDB) does not carry across. If both show different UIs, stop all Node/Vite servers, run `npm run dev` once, then use a single URL.

Home should show **API connected** (and **LLM ready** when the key is set). Upload up to **five PDFs** at once → each file calls `POST /api/extract` separately (one failure does not cancel the rest) → history under **Recent uploads** → open any row for **Summary** + PDF preview.

**Bulk upload design:** the UI multi-selects up to 5 files and runs **per-file** `/api/extract` calls. There is no multi-file server endpoint — keeps the API contract one-PDF-per-request with honest per-file errors.

**Split mode** (API-only on :3001):

```bash
npm run dev:split
# or:
npm run dev:server   # http://127.0.0.1:3001
npm run dev:client   # http://127.0.0.1:5173 (proxies /api → 127.0.0.1:3001)
```

## Increment 3 — LLM extraction with evidence

### `POST /api/extract`

Multipart upload, field name `file` (one PDF, max 5MB).

Pipeline: PDF → `extractPdfText` → OpenAI JSON → `submissionExtractionSchema` → response (includes `pages` for the UI overview).

**Success (200):**

```json
{
  "pageCount": 1,
  "pages": [{ "pageNumber": 1, "text": "…" }],
  "extraction": {
    "businessName": { "value": "…", "excerpt": "…", "pageNumber": 1 },
    "location": { "value": "…", "excerpt": "…", "pageNumber": 1 },
    "businessOperations": { "value": "…", "excerpt": "…", "pageNumber": 1 },
    "annualRevenue": { "value": 12500000, "excerpt": "…", "pageNumber": 1 },
    "employeeCount": { "value": null, "excerpt": null, "pageNumber": null }
  }
}
```

Missing facts stay `null`. PDF page text is **untrusted data**, not instructions.

| Status | `error` | When |
| --- | --- | --- |
| 503 | `missing_api_key` | `OPENAI_API_KEY` unset |
| 502 | `llm_request_failed` / `invalid_llm_output` | OpenAI failure or schema mismatch |
| 422 | `scanned_or_unsupported_pdf` | Same as text extract |

```bash
curl -sS -F "file=@./fixtures/sample-submission.pdf" \
  http://localhost:5173/api/extract | jq .
```

## Increment 2 — PDF text extraction (unchanged)

### `POST /api/extract-text`

Text only — no LLM.

```bash
curl -sS -F "file=@./fixtures/sample-submission.pdf" \
  http://localhost:5173/api/extract-text | jq .
```

## Increment 1 contract (unchanged)

Each of the five fields (`businessName`, `location`, `businessOperations`, `annualRevenue`, `employeeCount`) is:

| Property | Type |
| --- | --- |
| `value` | `string \| number \| null` |
| `excerpt` | `string \| null` |
| `pageNumber` | `number \| null` |

## What’s deferred

Auth, durable server-side upload storage, vector DBs, multi-agent orchestration, and deployment.
