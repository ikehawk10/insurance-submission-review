import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

/**
 * Lightweight structured tracing for the extract pipeline.
 * Emits JSON spans to console and optionally appends JSONL to a file.
 *
 * Env:
 * - TRACE_ENABLED=0|false → disable (default on)
 * - TRACE_FILE=path → append JSONL (default: <repo>/.traces/extract.jsonl when unset)
 * - TRACE_FILE=off → console only
 */

export type SpanStatus = "ok" | "error";

export type TraceSpan = {
  type: "span";
  traceId: string;
  spanId: string;
  parentSpanId?: string;
  name: string;
  status: SpanStatus;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  attributes?: Record<string, unknown>;
  error?: { code?: string; message: string };
};

export type TraceEvent = {
  type: "event";
  traceId: string;
  spanId?: string;
  name: string;
  at: string;
  attributes?: Record<string, unknown>;
};

export type TraceRecord = TraceSpan | TraceEvent;

function tracingEnabled(): boolean {
  const raw = process.env.TRACE_ENABLED?.trim().toLowerCase();
  if (raw === "0" || raw === "false" || raw === "off") {
    return false;
  }
  return true;
}

function resolveTraceFilePath(): string | null {
  const raw = process.env.TRACE_FILE?.trim();
  if (raw === "off" || raw === "0" || raw === "false") {
    return null;
  }
  if (raw) {
    return resolve(raw);
  }
  // Default: repo-root .traces/extract.jsonl (server cwd may be server/)
  return resolve(process.cwd(), process.cwd().endsWith("server") ? "../.traces/extract.jsonl" : ".traces/extract.jsonl");
}

function emit(record: TraceRecord): void {
  if (!tracingEnabled()) {
    return;
  }

  const line = JSON.stringify(record);
  console.log(`[trace] ${line}`);

  const filePath = resolveTraceFilePath();
  if (!filePath) {
    return;
  }

  try {
    mkdirSync(dirname(filePath), { recursive: true });
    appendFileSync(filePath, `${line}\n`, "utf8");
  } catch (err) {
    const detail = err instanceof Error ? err.message : "write failed";
    console.warn(`[trace] failed to write ${filePath}: ${detail}`);
  }
}

export type ActiveSpan = {
  readonly traceId: string;
  readonly spanId: string;
  readonly name: string;
  end(
    status?: SpanStatus,
    extras?: {
      attributes?: Record<string, unknown>;
      error?: { code?: string; message: string };
    },
  ): void;
  event(name: string, attributes?: Record<string, unknown>): void;
  child(name: string, attributes?: Record<string, unknown>): ActiveSpan;
};

/**
 * Start a root or child span. Prefer `withSpan` for try/finally timing.
 */
export function startSpan(
  name: string,
  opts: {
    traceId?: string;
    parentSpanId?: string;
    attributes?: Record<string, unknown>;
  } = {},
): ActiveSpan {
  const traceId = opts.traceId ?? randomUUID();
  const spanId = randomUUID();
  const startedAtMs = Date.now();
  const startedAt = new Date(startedAtMs).toISOString();
  let ended = false;

  const span: ActiveSpan = {
    traceId,
    spanId,
    name,
    end(status = "ok", extras = {}) {
      if (ended) {
        return;
      }
      ended = true;
      const endedAtMs = Date.now();
      emit({
        type: "span",
        traceId,
        spanId,
        parentSpanId: opts.parentSpanId,
        name,
        status,
        startedAt,
        endedAt: new Date(endedAtMs).toISOString(),
        durationMs: endedAtMs - startedAtMs,
        attributes: { ...opts.attributes, ...extras.attributes },
        error: extras.error,
      });
    },
    event(eventName, attributes) {
      emit({
        type: "event",
        traceId,
        spanId,
        name: eventName,
        at: new Date().toISOString(),
        attributes,
      });
    },
    child(childName, attributes) {
      return startSpan(childName, {
        traceId,
        parentSpanId: spanId,
        attributes,
      });
    },
  };

  return span;
}

/**
 * Run `fn` inside a timed span. Marks status=error on throw.
 */
export async function withSpan<T>(
  name: string,
  fn: (span: ActiveSpan) => Promise<T>,
  opts: {
    traceId?: string;
    parentSpanId?: string;
    attributes?: Record<string, unknown>;
  } = {},
): Promise<T> {
  const span = startSpan(name, opts);
  try {
    const result = await fn(span);
    span.end("ok");
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    const code =
      err && typeof err === "object" && "code" in err
        ? String((err as { code: unknown }).code)
        : undefined;
    span.end("error", { error: { code, message } });
    throw err;
  }
}
