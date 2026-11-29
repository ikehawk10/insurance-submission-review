# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** Increment 1 — shared Zod extraction schema, static fixture, and client review table. No PDF upload or LLM yet.

## Stack

- **Client:** React + TypeScript (Vite)
- **Server:** Node + Express + TypeScript
- **Shared:** Zod schema + fixture (`shared/`)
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

Open **http://localhost:5173** to see the extraction review table (static fixture). The Vite client proxies `/api` to the server.

## Increment 1 contract

Each of the five fields (`businessName`, `location`, `businessOperations`, `annualRevenue`, `employeeCount`) is:

| Property | Type |
| --- | --- |
| `value` | `string \| number \| null` |
| `excerpt` | `string \| null` |
| `pageNumber` | `number \| null` |

Missing facts stay `null`. The fixture leaves `employeeCount` empty on purpose.

## What’s deferred

PDF upload, extraction endpoint, LLM mapping, auth, vector DBs, multi-agent orchestration, and deployment.
