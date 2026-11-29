# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** Upload history + PDF detail UI (Mantine). PDF text extraction via `POST /api/extract-text`. Structured field mapping still uses the Increment 1 fixture until LLM extraction lands.

## Stack

- **Client:** React + TypeScript (Vite), Mantine UI, React Router (PDF preview via browser iframe)
- **Server:** Node + Express + TypeScript
- **Shared:** Zod schema + fixture (`shared/`)
- **PDF text:** [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) (per-page text)
- **Monorepo:** npm workspaces (`client/`, `server/`, `shared/`)

## Prerequisites

- Node.js 20+

## Run locally

```bash
npm install
npm run dev          # API :3001 + Vite :5173 (proxies /api) — preferred
# or both processes:
npm run dev:server   # http://localhost:3001  (required for uploads)
npm run dev:client   # http://localhost:5173
```

Uploads call `POST /api/extract-text` through the Vite proxy. If only the client is running, the UI shows **API offline** and upload fails with a clear message — start the server too.

Open **http://localhost:5173**:

1. **Upload a new PDF** from the home page.
2. Browse **Recent uploads** (stored in this browser via IndexedDB).
3. Open a submission for the **Summary** (content overview + field review table) beside an in-browser **PDF** viewer.

## UI notes

- History and PDF bytes live in **browser IndexedDB** (last 20 uploads) so the UI can re-open files without a persistence API.
- Detail **Summary** content overview uses real extracted page text. The structured field table still shows the shared fixture until Increment 3 (LLM).

## API — `POST /api/extract-text`

Multipart upload, field name `file` (one PDF, max 5MB). Returns per-page text, or `422` for scanned/unsupported PDFs. PDF contents are treated as **untrusted data**, not instructions.

```bash
curl -sS -F "file=@./path/to/sample.pdf" http://localhost:3001/api/extract-text | jq .
```

## Extraction schema (Increment 1)

Each of the five fields (`businessName`, `location`, `businessOperations`, `annualRevenue`, `employeeCount`) is:

| Property | Type |
| --- | --- |
| `value` | `string \| number \| null` |
| `excerpt` | `string \| null` |
| `pageNumber` | `number \| null` |

Missing facts stay `null`.

## What’s deferred

LLM field extraction (real summary mapping), durable server-side upload storage, auth, vector DBs, multi-agent orchestration, and deployment.
