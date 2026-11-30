/**
 * Extraction eval runner — golden fixtures → PDF text → (optional) LLM → per-field pass/fail.
 *
 * Run from repo root:
 *   npm run eval:extract
 *
 * Ollama-friendly defaults (LLM_PROVIDER=ollama). When the LLM is unavailable,
 * cases with requiresLlm=true are SKIPPED (exit 0 unless --strict-llm).
 * PDF-only failure cases (e.g. scanned) always run.
 *
 * Flags:
 *   --strict-llm     Fail (exit 1) if LLM cases cannot run
 *   --skip-llm       Force-skip all requiresLlm cases (PDF cases still run)
 *   --json           Also print a machine-readable summary JSON blob at the end
 *
 * Env (same as the app): LLM_PROVIDER, OLLAMA_*, OPENAI_*, TRACE_*
 */
import { config as loadEnv } from "dotenv";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXTRACTION_FIELD_META,
  runExtractionQc,
  type ExtractionFieldKey,
  type ExtractionQc,
  type SubmissionExtraction,
} from "@insurance-submission-review/shared";
import { runExtractPipeline } from "../src/extractPipeline.js";
import { probeLlmHealth } from "../src/llmConfig.js";
import { LlmExtractError } from "../src/llmExtract.js";
import { PdfExtractError } from "../src/pdfExtract.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const fixturesDir = path.join(repoRoot, "fixtures");
const manifestPath = path.join(fixturesDir, "evals", "manifest.json");

loadEnv({ path: path.join(repoRoot, ".env") });
loadEnv();

type ExpectedField = { value: string | number | null };
type ExpectError = { stage: "pdf_text" | "llm"; code: string };

type EvalCase = {
  id: string;
  pdf: string;
  requiresLlm: boolean;
  notes?: string;
  expected?: Partial<Record<ExtractionFieldKey, ExpectedField>>;
  expectError?: ExpectError;
};

type Manifest = {
  version: number;
  description?: string;
  cases: EvalCase[];
};

type FieldResult = {
  field: ExtractionFieldKey;
  status: "pass" | "fail";
  expected: string | number | null;
  actual: string | number | null;
  match: "exact" | "normalized" | "none";
};

type CaseResult = {
  id: string;
  status: "pass" | "fail" | "skip";
  reason?: string;
  fields?: FieldResult[];
  qc?: ExtractionQc;
  traceId?: string;
};

const args = new Set(process.argv.slice(2));
const strictLlm = args.has("--strict-llm");
const skipLlmFlag = args.has("--skip-llm");
const printJson = args.has("--json");

function normalizeString(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[$€£,]/g, "")
    .replace(/[^\p{L}\p{N}\s./#-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function valuesEqual(
  expected: string | number | null,
  actual: string | number | null,
): { ok: boolean; match: "exact" | "normalized" | "none" } {
  if (expected === actual) {
    return { ok: true, match: "exact" };
  }

  if (expected === null || actual === null) {
    return { ok: false, match: "none" };
  }

  // Numeric tolerance: 12500000 vs "12,500,000" / "$12500000"
  const expectedNum = coerceNumber(expected);
  const actualNum = coerceNumber(actual);
  if (expectedNum !== null && actualNum !== null) {
    if (expectedNum === actualNum) {
      return {
        ok: true,
        match: expected === actual ? "exact" : "normalized",
      };
    }
    return { ok: false, match: "none" };
  }

  const a = normalizeString(String(expected));
  const b = normalizeString(String(actual));
  if (a === b) {
    return { ok: true, match: "normalized" };
  }

  // Soft containment: model may return a slightly longer/shorter phrase.
  if (a.length >= 4 && b.length >= 4 && (a.includes(b) || b.includes(a))) {
    return { ok: true, match: "normalized" };
  }

  return { ok: false, match: "none" };
}

function coerceNumber(value: string | number): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  const cleaned = String(value).replace(/[$€£,\s]/g, "");
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function scoreFields(
  expected: NonNullable<EvalCase["expected"]>,
  extraction: SubmissionExtraction,
): FieldResult[] {
  const results: FieldResult[] = [];
  for (const { key } of EXTRACTION_FIELD_META) {
    const exp = expected[key];
    if (!exp) {
      continue;
    }
    const actual = extraction[key].value;
    const { ok, match } = valuesEqual(exp.value, actual);
    results.push({
      field: key,
      status: ok ? "pass" : "fail",
      expected: exp.value,
      actual,
      match: ok ? match : "none",
    });
  }
  return results;
}

function loadManifest(): Manifest {
  const raw = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
  if (!Array.isArray(raw.cases) || raw.cases.length === 0) {
    throw new Error(`No cases in ${manifestPath}`);
  }
  return raw;
}

async function runCase(
  evalCase: EvalCase,
  llmReady: boolean,
): Promise<CaseResult> {
  const pdfPath = path.join(fixturesDir, evalCase.pdf);
  let buffer: Buffer;
  try {
    buffer = readFileSync(pdfPath);
  } catch {
    return {
      id: evalCase.id,
      status: "fail",
      reason: `Missing PDF: ${pdfPath}`,
    };
  }

  if (evalCase.requiresLlm && (skipLlmFlag || !llmReady)) {
    return {
      id: evalCase.id,
      status: "skip",
      reason: skipLlmFlag
        ? "Skipped via --skip-llm"
        : "LLM unavailable (start Ollama or set OPENAI_API_KEY; use --strict-llm to fail)",
    };
  }

  try {
    const result = await runExtractPipeline(buffer, {
      attributes: { fixtureId: evalCase.id, pdf: evalCase.pdf },
    });

    if (evalCase.expectError) {
      return {
        id: evalCase.id,
        status: "fail",
        reason: `Expected error ${evalCase.expectError.code} but extraction succeeded`,
        traceId: result.traceId,
      };
    }

    if (!evalCase.expected) {
      return {
        id: evalCase.id,
        status: "fail",
        reason: "Manifest case has neither expected nor expectError",
        traceId: result.traceId,
      };
    }

    const fields = scoreFields(evalCase.expected, result.extraction);
    const failed = fields.filter((f) => f.status === "fail");
    return {
      id: evalCase.id,
      status: failed.length === 0 ? "pass" : "fail",
      reason:
        failed.length === 0
          ? undefined
          : `${failed.length} field(s) mismatched`,
      fields,
      qc: result.qc,
      traceId: result.traceId,
    };
  } catch (err) {
    if (evalCase.expectError) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code: unknown }).code)
          : undefined;
      const isPdf =
        err instanceof PdfExtractError &&
        evalCase.expectError.stage === "pdf_text";
      const isLlm =
        err instanceof LlmExtractError && evalCase.expectError.stage === "llm";
      const codeOk = code === evalCase.expectError.code;
      if ((isPdf || isLlm) && codeOk) {
        return {
          id: evalCase.id,
          status: "pass",
          reason: `Got expected ${evalCase.expectError.code} at ${evalCase.expectError.stage}`,
        };
      }
      return {
        id: evalCase.id,
        status: "fail",
        reason: `Expected ${evalCase.expectError.code} at ${evalCase.expectError.stage}, got ${code ?? "unknown"}: ${err instanceof Error ? err.message : String(err)}`,
      };
    }

    // LLM setup failures on requiresLlm cases → skip (unless --strict-llm).
    if (
      evalCase.requiresLlm &&
      err instanceof LlmExtractError &&
      (err.code === "ollama_unreachable" ||
        err.code === "ollama_model_missing" ||
        err.code === "missing_api_key")
    ) {
      if (strictLlm) {
        return {
          id: evalCase.id,
          status: "fail",
          reason: `LLM not ready (${err.code}): ${err.message}`,
        };
      }
      return {
        id: evalCase.id,
        status: "skip",
        reason: `LLM not ready (${err.code}) — marked skip`,
      };
    }

    return {
      id: evalCase.id,
      status: "fail",
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

function printCase(result: CaseResult): void {
  const icon =
    result.status === "pass" ? "PASS" : result.status === "skip" ? "SKIP" : "FAIL";
  console.log(`\n[${icon}] ${result.id}`);
  if (result.reason) {
    console.log(`  ${result.reason}`);
  }
  if (result.traceId) {
    console.log(`  traceId: ${result.traceId}`);
  }
  if (result.qc) {
    console.log(
      `  qc: ${result.qc.status} (${result.qc.reasons.length} reason(s))`,
    );
    for (const reason of result.qc.reasons) {
      console.log(
        `    - [${reason.severity}] ${reason.code}${reason.field ? `/${reason.field}` : ""}: ${reason.message}`,
      );
    }
  }
  if (result.fields) {
    for (const f of result.fields) {
      const tag = f.status === "pass" ? "ok" : "xx";
      console.log(
        `  [${tag}] ${f.field}: expected=${JSON.stringify(f.expected)} actual=${JSON.stringify(f.actual)} (${f.match})`,
      );
    }
  }
}

/**
 * Cheap deterministic QC unit checks (no PDF / LLM).
 * Keeps heuristic gates from regressing without burning model calls.
 */
function runQcUnitChecks(): CaseResult[] {
  const pages = [
    {
      pageNumber: 1,
      text: "Named Insured: Acme Widgets LLC. Principal place of business: 1 Main St, Austin, TX.",
    },
  ];

  const goodExtraction: SubmissionExtraction = {
    businessName: {
      value: "Acme Widgets LLC",
      excerpt: "Named Insured: Acme Widgets LLC.",
      pageNumber: 1,
    },
    location: {
      value: "1 Main St, Austin, TX",
      excerpt: "Principal place of business: 1 Main St, Austin, TX.",
      pageNumber: 1,
    },
    businessOperations: {
      value: "widget manufacturing",
      excerpt: "Named Insured: Acme Widgets LLC.",
      pageNumber: 1,
    },
    annualRevenue: {
      value: 1000000,
      excerpt: "Named Insured: Acme Widgets LLC.",
      pageNumber: 1,
    },
    employeeCount: {
      value: null,
      excerpt: null,
      pageNumber: null,
    },
  };

  const passQc = runExtractionQc(goodExtraction, pages);
  const passCase: CaseResult = {
    id: "qc-unit-pass-complete-evidence",
    status: passQc.status === "pass" ? "pass" : "fail",
    reason:
      passQc.status === "pass"
        ? "QC pass on complete evidence"
        : `Expected QC pass, got ${passQc.status}`,
    qc: passQc,
  };

  const weakExtraction: SubmissionExtraction = {
    ...goodExtraction,
    businessName: {
      value: "Acme Widgets LLC",
      excerpt: null,
      pageNumber: null,
    },
  };
  const failQc = runExtractionQc(weakExtraction, pages);
  const hasValueWithoutExcerpt = failQc.reasons.some(
    (r) => r.code === "value_without_excerpt",
  );
  const hasValueWithoutPage = failQc.reasons.some(
    (r) => r.code === "value_without_page",
  );
  const failCase: CaseResult = {
    id: "qc-unit-fail-missing-evidence",
    status:
      failQc.status === "fail" && hasValueWithoutExcerpt && hasValueWithoutPage
        ? "pass"
        : "fail",
    reason:
      failQc.status === "fail" && hasValueWithoutExcerpt && hasValueWithoutPage
        ? "QC correctly failed on value without excerpt/page"
        : `Expected fail with value_without_excerpt + value_without_page, got status=${failQc.status} codes=${failQc.reasons.map((r) => r.code).join(",")}`,
    qc: failQc,
  };

  return [passCase, failCase];
}

async function main(): Promise<void> {
  const manifest = loadManifest();
  console.log(
    `Extraction evals (${manifest.cases.length} fixture cases + QC unit checks)`,
  );
  console.log(`Manifest: ${path.relative(repoRoot, manifestPath)}`);

  const health = await probeLlmHealth();
  const llmReady = !skipLlmFlag && health.status === "ready";
  console.log(
    `LLM: ${health.provider} / ${health.status}${skipLlmFlag ? " (--skip-llm)" : ""}`,
  );
  if (skipLlmFlag) {
    console.log("  → --skip-llm set: PDF-only cases run; LLM cases marked SKIP.");
  } else if (!llmReady) {
    console.log(
      `  → LLM-dependent cases will be SKIPPED. ${health.message}`,
    );
    console.log(
      "  → Start Ollama (`ollama serve` + `ollama pull llama3.2`) or set OPENAI_API_KEY.",
    );
    console.log(
      "  → Re-run with --strict-llm to fail instead of skip when LLM is down.",
    );
  }

  const results: CaseResult[] = [];

  console.log("\n── QC unit checks (no LLM) ──");
  for (const qcCase of runQcUnitChecks()) {
    results.push(qcCase);
    printCase(qcCase);
  }

  console.log("\n── Fixture cases ──");
  for (const evalCase of manifest.cases) {
    const result = await runCase(evalCase, llmReady);
    results.push(result);
    printCase(result);
  }

  const passed = results.filter((r) => r.status === "pass").length;
  const failed = results.filter((r) => r.status === "fail").length;
  const skipped = results.filter((r) => r.status === "skip").length;

  console.log("\n── Summary ──");
  console.log(`pass=${passed} fail=${failed} skip=${skipped}`);

  if (printJson) {
    console.log(
      JSON.stringify(
        {
          passed,
          failed,
          skipped,
          llmReady,
          results,
        },
        null,
        2,
      ),
    );
  }

  if (failed > 0) {
    process.exitCode = 1;
  } else if (strictLlm && skipped > 0) {
    console.error("--strict-llm: refusing success while LLM cases were skipped");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Eval runner crashed:", err);
  process.exit(1);
});
