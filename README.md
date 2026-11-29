# Insurance Submission Review Assistant

Hands-on learning project: upload a short text-based insurance PDF, extract a few business fields with page-level evidence, and display them for human review.

**Status:** empty app skeleton only — no upload or extraction yet.

## Stack

- **Client:** React + TypeScript (Vite)
- **Server:** Node + Express + TypeScript
- **Monorepo:** npm workspaces (`client/`, `server/`)

## Prerequisites

- Node.js 20+

## Run locally

```bash
npm install
npm run dev:server   # http://localhost:3001
npm run dev:client   # http://localhost:5173
```

Or from two terminals, or use `npm run dev` (starts both; logs interleave).

The Vite client proxies `/api` to the server.

## What’s deferred

Auth, vector DBs, multi-agent orchestration, and deployment.
