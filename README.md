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

**Preferred (one process — UI + API on the same origin):**

```bash
npm install
npm run dev
```

Open **one** of the URLs printed in the terminal (e.g. **http://localhost:5173**) and stick with it.

`localhost` and `127.0.0.1` are different browser origins — upload history (IndexedDB) does not carry across. If both show different UIs, you likely still have an older Vite process on one hostname: stop all Node/Vite servers, run `npm run dev` once, then use a single URL.

**Split mode** (only if you need API-only on :3001):

```bash
npm run dev:split
# or:
npm run dev:server   # http://127.0.0.1:3001
npm run dev:client   # http://127.0.0.1:5173 (proxies /api → 127.0.0.1:3001)
```

### In the UI

1. Confirm home shows **API connected**
2. Click **Upload a new PDF**
3. Open the detail page (**Summary** + PDF preview)
4. Return home — the file appears under **Recent uploads**

History and PDF bytes live in **browser IndexedDB** (last 20 uploads).

## API — `POST /api/extract-text`

Multipart upload, field name `file` (one PDF, max 5MB). Returns per-page text, or `422` for scanned/unsupported PDFs. PDF contents are treated as **untrusted data**, not instructions.

```bash
curl -sS -F "file=@./path/to/sample.pdf" http://127.0.0.1:3001/api/extract-text | jq .
# or against the unified dev server:
curl -sS -F "file=@./path/to/sample.pdf" http://127.0.0.1:5173/api/extract-text | jq .
```

## Extraction schema (Increment 1)

Each of the five fields (`businessName`, `location`, `businessOperations`, `annualRevenue`, `employeeCount`) is:

| Property | Type |
| --- | --- |
| `value` | `string \| number \| null` |
| `excerpt` | `string \| null` |
| `pageNumber` | `number \| null` |

Missing facts stay `null`. Detail **Summary** content overview uses real extracted page text; the structured field table still shows the shared fixture until Increment 3 (LLM).

## What’s deferred

LLM field extraction (real summary mapping), durable server-side upload storage, auth, vector DBs, multi-agent orchestration, and deployment.
