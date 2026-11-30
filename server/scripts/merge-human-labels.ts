/**
 * Merge a browser-exported human-label JSON into fixtures/evals/manifest.json.
 *
 * Run from repo root:
 *   npm run eval:merge-labels -- path/to/export.json
 *   npm run eval:merge-labels -- path/to/export.json --dry-run
 *   npm run eval:merge-labels -- path/to/export.json --force
 *   npm run eval:merge-labels -- path/to/export.json --pdf-dir ./my-pdfs
 *
 * For each case:
 *   - Builds an eval golden from labeled fields (correct → extracted; incorrect → correctedValue)
 *   - Requires the PDF under fixtures/ (same fileName) or --pdf-dir (copies into fixtures/)
 *   - Skips cases that already exist in the manifest unless --force
 *
 * Does not touch Ollama / QC / eval runner behavior — only grows the fixture set.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  EXTRACTION_FIELD_META,
  type ExtractionFieldKey,
  type HumanLabelExport,
  type HumanLabelExportCase,
} from "@insurance-submission-review/shared";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../..");
const fixturesDir = path.join(repoRoot, "fixtures");
const manifestPath = path.join(fixturesDir, "evals", "manifest.json");

type ExpectedField = { value: string | number | null };
type ManifestCase = {
  id: string;
  pdf: string;
  requiresLlm: boolean;
  notes?: string;
  expected?: Partial<Record<ExtractionFieldKey, ExpectedField>>;
  expectError?: { stage: string; code: string };
  source?: string;
};

type Manifest = {
  version: number;
  description?: string;
  cases: ManifestCase[];
};

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  let dryRun = false;
  let force = false;
  let pdfDir: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--force") {
      force = true;
    } else if (arg === "--pdf-dir") {
      pdfDir = argv[++i] ?? null;
      if (!pdfDir) {
        throw new Error("--pdf-dir requires a path");
      }
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (positional.length !== 1) {
    throw new Error(
      "Usage: npm run eval:merge-labels -- <export.json> [--dry-run] [--force] [--pdf-dir <dir>]",
    );
  }

  // npm workspaces run with cwd=server/; prefer repo-root-relative paths.
  const exportPath = resolveUserPath(positional[0]);
  const resolvedPdfDir = pdfDir ? resolveUserPath(pdfDir) : null;

  return {
    exportPath,
    dryRun,
    force,
    pdfDir: resolvedPdfDir,
  };
}

function resolveUserPath(input: string): string {
  if (path.isAbsolute(input)) {
    return input;
  }
  const fromCwd = path.resolve(input);
  if (existsSync(fromCwd)) {
    return fromCwd;
  }
  const fromRepo = path.resolve(repoRoot, input);
  if (existsSync(fromRepo)) {
    return fromRepo;
  }
  // Fall back to cwd resolution (error message will show that path).
  return fromCwd;
}

function loadExport(exportPath: string): HumanLabelExport {
  const raw = JSON.parse(readFileSync(exportPath, "utf8")) as HumanLabelExport;
  if (raw.version !== 1 || !Array.isArray(raw.cases)) {
    throw new Error(
      `Invalid export (expected version:1 with cases[]): ${exportPath}`,
    );
  }
  return raw;
}

function loadManifest(): Manifest {
  return JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
}

function expectedFromCase(
  caseItem: HumanLabelExportCase,
): Partial<Record<ExtractionFieldKey, ExpectedField>> {
  // Prefer precomputed expected; fall back to labels + extracted.
  if (caseItem.expected && Object.keys(caseItem.expected).length > 0) {
    return caseItem.expected;
  }

  const expected: Partial<Record<ExtractionFieldKey, ExpectedField>> = {};
  for (const { key } of EXTRACTION_FIELD_META) {
    const label = caseItem.labels[key];
    if (!label) {
      continue;
    }
    if (label.judgment === "correct") {
      expected[key] = {
        value: caseItem.extracted[key]?.value ?? null,
      };
    } else {
      expected[key] = {
        value:
          label.correctedValue !== undefined ? label.correctedValue : null,
      };
    }
  }
  return expected;
}

function ensurePdf(
  caseItem: HumanLabelExportCase,
  pdfDir: string | null,
  dryRun: boolean,
): { pdf: string; copied: boolean } | { error: string } {
  const destName = caseItem.fileName;
  if (!destName.toLowerCase().endsWith(".pdf")) {
    return { error: `fileName must end with .pdf (got ${destName})` };
  }

  const destPath = path.join(fixturesDir, destName);
  if (existsSync(destPath)) {
    return { pdf: destName, copied: false };
  }

  if (!pdfDir) {
    return {
      error: `PDF not in fixtures/${destName}. Copy it there, or pass --pdf-dir <folder-with-that-pdf>.`,
    };
  }

  const srcPath = path.join(pdfDir, destName);
  if (!existsSync(srcPath)) {
    return { error: `PDF not found at ${srcPath}` };
  }

  if (!dryRun) {
    copyFileSync(srcPath, destPath);
  }
  return { pdf: destName, copied: true };
}

function toManifestCase(
  caseItem: HumanLabelExportCase,
  pdf: string,
): ManifestCase {
  const expected = expectedFromCase(caseItem);
  const labeledKeys = Object.keys(expected);
  if (labeledKeys.length === 0) {
    throw new Error(`Case ${caseItem.id} has no labeled expected fields`);
  }

  return {
    id: caseItem.id,
    pdf,
    requiresLlm: true,
    notes:
      caseItem.notes ??
      `Merged from human labels (source submission ${caseItem.sourceSubmissionId}).`,
    expected,
    source: "human-labels",
  };
}

function main(): void {
  const { exportPath, dryRun, force, pdfDir } = parseArgs(process.argv.slice(2));
  const exported = loadExport(exportPath);
  const manifest = loadManifest();

  console.log(`Merge human labels → ${path.relative(repoRoot, manifestPath)}`);
  console.log(`Export: ${path.relative(repoRoot, exportPath)} (${exported.cases.length} case(s))`);
  if (dryRun) {
    console.log("Mode: dry-run (no writes)");
  }
  if (force) {
    console.log("Mode: force (replace existing ids)");
  }

  let added = 0;
  let replaced = 0;
  let skipped = 0;
  let failed = 0;

  for (const caseItem of exported.cases) {
    const pdfResult = ensurePdf(caseItem, pdfDir, dryRun);
    if ("error" in pdfResult) {
      console.error(`[FAIL] ${caseItem.id}: ${pdfResult.error}`);
      failed += 1;
      continue;
    }

    let nextCase: ManifestCase;
    try {
      nextCase = toManifestCase(caseItem, pdfResult.pdf);
    } catch (err) {
      console.error(
        `[FAIL] ${caseItem.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
      failed += 1;
      continue;
    }

    const existingIndex = manifest.cases.findIndex((c) => c.id === caseItem.id);
    if (existingIndex >= 0) {
      if (!force) {
        console.log(
          `[SKIP] ${caseItem.id}: already in manifest (use --force to replace)`,
        );
        skipped += 1;
        continue;
      }
      manifest.cases[existingIndex] = nextCase;
      replaced += 1;
      console.log(
        `[REPLACE] ${caseItem.id} → pdf=${pdfResult.pdf} fields=${Object.keys(nextCase.expected ?? {}).length}${pdfResult.copied ? " (copied PDF)" : ""}`,
      );
    } else {
      manifest.cases.push(nextCase);
      added += 1;
      console.log(
        `[ADD] ${caseItem.id} → pdf=${pdfResult.pdf} fields=${Object.keys(nextCase.expected ?? {}).length}${pdfResult.copied ? " (copied PDF)" : ""}`,
      );
    }
  }

  if (!dryRun && (added > 0 || replaced > 0)) {
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    console.log(`Wrote ${path.relative(repoRoot, manifestPath)}`);
  }

  console.log("\n── Summary ──");
  console.log(
    `added=${added} replaced=${replaced} skipped=${skipped} failed=${failed}`,
  );

  if (failed > 0) {
    process.exitCode = 1;
  }
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
