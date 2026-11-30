# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** Mantine upload-history + PDF detail UI, unified local `npm run dev`, Increment 3 LLM field extraction (`POST /api/extract`) with **OpenAI or local Ollama**, **deterministic QC gates**, **Level 2 completeness checklist + draft follow-ups**, **human field labels**, plus **extraction evals** and **lightweight tracing**.

## Stack

- **Client:** React + TypeScript (Vite), Mantine UI, React Router (PDF preview via browser iframe)
- **Server:** Node + Express + TypeScript (unified Vite middleware in local `npm run dev`)
- **Shared:** Zod schema + fixture (`shared/`)
- **PDF text:** [`pdf-parse`](https://www.npmjs.com/package/pdf-parse) (per-page text)
- **LLM:** OpenAI Chat Completions API **or** [Ollama](https://ollama.com) (OpenAI-compatible `/v1`), validated with Zod after the call
- **Monorepo:** npm workspaces (`client/`, `server/`, `shared/`)

## Prerequisites

- Node.js 20+
- An LLM backend for field extraction:
  - **Ollama (recommended when you have no API credits):** install Ollama and pull a model
  - **OpenAI:** an `OPENAI_API_KEY` with available credits

## Environment setup

```bash
cp .env.example .env
```

### Option A — Local Ollama (no OpenAI credits)

1. Install Ollama from [https://ollama.com](https://ollama.com) and ensure it is running.
2. Pull a model (default used by this app):

```bash
ollama pull llama3.2
```

3. In `.env`:

```bash
LLM_PROVIDER=ollama
# Optional overrides:
# OLLAMA_BASE_URL=http://127.0.0.1:11434
# OLLAMA_MODEL=llama3.2
```

4. Restart the app after changing env.

### Option B — OpenAI

```bash
LLM_PROVIDER=openai
OPENAI_API_KEY=sk-...
# Optional: OPENAI_MODEL=gpt-4o-mini
```

If `LLM_PROVIDER` is unset: OpenAI is used when `OPENAI_API_KEY` is set; otherwise Ollama.

The server loads `.env` via `dotenv` on startup. Optional: `PORT` (default `5173` for unified `npm run dev`, or `3001` for API-only).

### When the LLM is not ready

| Situation | `/api/health` + UI | `POST /api/extract` |
| --- | --- | --- |
| Ollama not running | `ollama_unreachable` / “Ollama offline” | **503** `ollama_unreachable` |
| Model not pulled | `ollama_model_missing` | **503** `ollama_model_missing` |
| OpenAI key missing | `missing_api_key` | **503** `missing_api_key` |

Text-only `POST /api/extract-text` still works without an LLM.

## Run locally

**Preferred (one process — UI + API on the same origin):**

```bash
npm install
npm run dev
```

Open **one** of the URLs printed (e.g. **http://localhost:5173**) and stick with it.

`localhost` and `127.0.0.1` are different browser origins — upload history (IndexedDB) does not carry across. If both show different UIs, stop all Node/Vite servers, run `npm run dev` once, then use a single URL.

Home should show **API connected** and **Ollama ready** / **OpenAI ready** when the backend is configured. Upload up to **five PDFs** at once → each file calls `POST /api/extract` separately (one failure does not cancel the rest) → history under **Recent uploads** → open any row for **Summary** + PDF preview. Failed rows offer **Retry extraction** (reuses the PDF already saved in local history — no file picker).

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

Pipeline: PDF → `extractPdfText` → LLM JSON (OpenAI or Ollama) → `submissionExtractionSchema` → **QC gates** → response (includes `pages` for the UI overview).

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
  },
  "qc": {
    "status": "pass",
    "reasons": []
  },
  "completeness": {
    "status": "complete",
    "items": [/* per-field present | missing | weak */],
    "followUps": [/* rules-drafted broker questions */],
    "counts": { "present": 5, "missing": 0, "weak": 0, "followUps": 0 }
  },
  "traceId": "…"
}
```

Missing facts stay `null`. PDF page text is **untrusted data**, not instructions.

### Level 2 — Completeness checklist + follow-ups (deterministic)

After QC, the server runs an **explicit completeness checklist** on the same single submission (multi-doc compare deferred):

| Rule | Checklist row | Follow-up |
| --- | --- | --- |
| Required-ish field value is null (`businessName`, `location`, `businessOperations`, `annualRevenue`) | `missing` (required) | Rules template asking the broker for that fact |
| Optional field null (`employeeCount`) | `missing` (optional) | Soft headcount question (does **not** block overall `complete` alone) |
| Value present but QC flagged weak evidence (no excerpt/page, excerpt not on page, bad page) | `weak` | Confirm-the-extracted-value question |

Overall `completeness.status` is `complete` only when every **required** field is `present` (not missing/weak). Questions are **rules-first** (`source: "rules"`) — no LLM polish in this slice. The Summary UI shows **Completeness** + **Follow-up questions** next to underwriter readiness.

**Design note:** Completeness is a separate layer from QC. QC answers “is the extraction evidence trustworthy?”; completeness answers “what business facts are still missing, and what should we ask the broker?”

### Confidence / QC gates (deterministic)

After Zod validation, the server runs **simple heuristic QC** (no extra LLM call, no ML confidence scores):

| Signal | Severity |
| --- | --- |
| Empty extraction (all values null) | `fail` |
| Value present but excerpt or page missing | `fail` |
| Excerpt not found on cited page (whitespace-normalized) | `fail` |
| Page number out of range | `fail` |
| Sparse extraction (< 2 values) | `needs_review` |
| Required-ish field null (`businessName`, `location`, `businessOperations`, `annualRevenue`) | `needs_review` |

Overall `qc.status` is `pass` / `needs_review` / `fail`. The Summary UI shows the badge + reasons so humans can see what is not “ready for underwriter.” `employeeCount` stays optional (often absent on short PDFs).

| Status | `error` | When |
| --- | --- | --- |
| 503 | `missing_api_key` | OpenAI provider and `OPENAI_API_KEY` unset |
| 503 | `ollama_unreachable` | Ollama provider and daemon not reachable |
| 503 | `ollama_model_missing` | Ollama running but model not pulled |
| 502 | `llm_request_failed` / `invalid_llm_output` | Provider failure or schema mismatch |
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

## Extraction evals (golden fixtures)

Small fixture set under `fixtures/` with expected field **values** in `fixtures/evals/manifest.json`:

| Case | PDF | What it checks |
| --- | --- | --- |
| `sample-submission` | `fixtures/sample-submission.pdf` | LLM field values (Harborview; `employeeCount` null) |
| `northwind-bakery` | `fixtures/northwind-bakery.pdf` | LLM field values (all five fields present) |
| `scanned-empty` | `fixtures/scanned-empty.pdf` | Fails at **PDF text** extract (`scanned_or_unsupported_pdf`) — no LLM |

### Run

```bash
npm run eval:extract
```

Ollama-friendly: uses the same `LLM_PROVIDER` / `.env` defaults as the app. Per-field scoring uses **exact** or **normalized** match on `value` only (excerpts / page numbers are not scored — local models paraphrase evidence). The runner also executes **cheap QC + completeness unit checks** (no LLM) and prints `qc` / `completeness` on fixture LLM cases when they run.

### When Ollama / the LLM is down

Cases with `"requiresLlm": true` are **SKIPPED** (exit 0) so PDF-only checks still run:

```bash
npm run eval:extract                 # skip LLM cases if provider not ready
npm run eval:extract -- --skip-llm   # force-skip LLM cases
npm run eval:extract -- --strict-llm # fail if any LLM case cannot run
npm run eval:extract -- --json       # machine-readable summary at the end
```

Interpret the console: `[PASS]` / `[FAIL]` / `[SKIP]` per case, then per-field `ok`/`xx` lines with expected vs actual. Summary line: `pass=N fail=N skip=N`. Exit code 1 only when at least one case **fails** (skips are not failures unless `--strict-llm`).

## Human field labels

**What they are:** on the submission detail **Summary** table, a reviewer marks each extracted field **Correct** or **Incorrect**. Incorrect fields accept an optional **corrected value** (leave empty for `null`). Labels teach the same AI eng loop as goldens — human judgment → persistent examples → eval growth — without a heavy annotation product.

**How to use**

1. Upload a PDF (LLM extraction required) → open the detail page.
2. For each field, click **Correct** or **Incorrect** (optionally type the gold value when incorrect). Labels save automatically.
3. Click **Export labels** to download a JSON file of labeled cases.
4. Ensure the PDF lives under `fixtures/` (same file name), then merge:

```bash
npm run eval:merge-labels -- ./path/to/export.json
npm run eval:merge-labels -- ./path/to/export.json --dry-run   # preview only
npm run eval:merge-labels -- ./path/to/export.json --force     # replace same id
npm run eval:merge-labels -- ./path/to/export.json --pdf-dir ./my-pdfs  # copy PDF into fixtures/
```

5. Re-run `npm run eval:extract` — merged cases are normal goldens (`expected` values only).

**Storage limitation:** labels live on the submission record in **browser IndexedDB** (same as upload history). They are local to that origin, capped with history (~20 uploads), and disappear if the browser clears site data. Export JSON (or merge into `fixtures/evals/manifest.json`) is the durable path for the repo.

## Lightweight tracing

Extract steps emit structured JSON spans/events (no LangSmith required):

| Span | Stage |
| --- | --- |
| `extract.pipeline` | Root `/api/extract` (or eval) run |
| `extract.pdf_text` | `pdf-parse` + scanned detection |
| `extract.llm_call` | OpenAI / Ollama chat completion |
| `extract.validation` | Zod schema already applied in LLM step (explicit span for learning) |
| `extract.qc` | Deterministic QC gates after Zod |
| `extract.completeness` | Level 2 completeness checklist + follow-ups |

- **Console:** lines prefixed `[trace] {…}`
- **JSONL file:** `.traces/extract.jsonl` by default (`TRACE_FILE=off` for console only; `TRACE_ENABLED=0` to disable)
- `POST /api/extract` responses include `traceId` so you can correlate a UI upload with the log file

## What’s deferred

Auth, durable server-side upload storage, vector DBs, multi-agent orchestration, full observability platforms (LangSmith, etc.), and deployment.
