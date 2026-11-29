# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** Increment 2 — PDF text extraction endpoint (`POST /api/extract-text`). No LLM or schema mapping yet.

## Stack

- **Client:** React + TypeScript (Vite)
- **Server:** Node + Express + TypeScript
- **Shared:** Zod schema + fixture (`shared/`)
- **PDF text:** [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) (per-page text)
- **Monorepo:** npm workspaces (`client/`, `server/`, `shared/`)

## Prerequisites

- Node.js 20+

## Run locally

```bash
npm install
npm run dev          # API :3001, Vite :5173 (proxies /api)
# or separately:
npm run dev:server   # http://localhost:3001
npm run dev:client   # http://localhost:5173
```

Open **http://localhost:5173** for a minimal PDF upload smoke test plus the Increment 1 review fixture. The Vite client proxies `/api` to the server.

## Increment 2 — PDF text extraction

**Design decision:** Extract text first, separately from LLM field extraction. Tradeoff: an extra step before end-to-end extraction, but we can validate PDF handling and scanned detection without LLM cost or noise.

### `POST /api/extract-text`

Multipart upload, field name `file` (one PDF, max 5MB).

**Success (200):**

```json
{
  "pageCount": 1,
  "pages": [{ "pageNumber": 1, "text": "…" }]
}
```

**Scanned / unsupported (422):**

```json
{
  "error": "scanned_or_unsupported_pdf",
  "message": "This PDF appears to be scanned or image-based: …"
}
```

Empty or near-empty pages (under ~20 non-whitespace characters across the document) are treated as scanned/unsupported. PDF contents are treated as **untrusted data**, not instructions.

### curl smoke test

```bash
curl -sS -F "file=@./path/to/sample.pdf" http://localhost:3001/api/extract-text | jq .
```

## Increment 1 contract (unchanged)

Each of the five fields (`businessName`, `location`, `businessOperations`, `annualRevenue`, `employeeCount`) is:

| Property | Type |
| --- | --- |
| `value` | `string \| number \| null` |
| `excerpt` | `string \| null` |
| `pageNumber` | `number \| null` |

Missing facts stay `null`. The fixture leaves `employeeCount` empty on purpose.

## What’s deferred

LLM field extraction, wiring upload → extract → review UI, auth, vector DBs, multi-agent orchestration, and deployment.
