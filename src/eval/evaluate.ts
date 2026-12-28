import { randomUUID } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { type Case, loadCase, resolveCasePath } from "../case.js";
import { DEFAULT_EFFORT, DEFAULT_MODEL, EFFORT_LEVELS, type Effort } from "../config.js";
import { EXIT_CODES, ReviewError } from "../errors.js";
import { parseModelSettings, type RunDependencies, type RunRecord, runReview } from "../run.js";
import { answerKeyFileName, type KeyResult, loadAnswerKey, resolveAnswerKeyDir } from "./answer-key.js";
import { DEVELOPMENT_CASE_IDS } from "./cases.js";
import { buildReport, type EvaluationReport, formatSummary, renderMarkdown } from "./report.js";
import type { EvaluatedCase } from "./score.js";

export const EVALUATE_USAGE = `Usage: npm run evaluate -- --answer-keys <directory> [--model <id>] [--effort <${EFFORT_LEVELS.join("|")}>] [--check-keys]

  --answer-keys   Directory outside this repository holding <case_id>-answer.json files
  --model         Model ID (default: ${DEFAULT_MODEL})
  --effort        Effort level (default: ${DEFAULT_EFFORT})
  --check-keys    Only validate the answer keys; makes no API requests

The API key is read only from the ANTHROPIC_API_KEY environment variable.`;

export interface EvaluateDependencies extends RunDependencies {
  /** Progress and summary lines for the terminal. */
  log: (line: string) => void;
  /** The cases that must be present; tests pass a shorter list. */
  caseIds?: readonly string[];
}

export interface EvaluateOutcome {
  exitCode: number;
  report: EvaluationReport | null;
  reportDir: string | null;
}

interface EvaluateOptions {
  answerKeys: string;
  model: string;
  effort: Effort;
  checkKeys: boolean;
}

export function parseEvaluateArguments(argv: string[]): EvaluateOptions {
  let values;
  try {
    ({ values } = parseArgs({
      args: argv,
      allowPositionals: false,
      strict: true,
      options: {
        "answer-keys": { type: "string" },
        model: { type: "string" },
        effort: { type: "string" },
        "check-keys": { type: "boolean" },
      },
    }));
  } catch (error) {
    throw new ReviewError("usage", error instanceof Error ? error.message : String(error));
  }
  const answerKeys = values["answer-keys"];
  if (answerKeys === undefined || answerKeys.trim() === "") {
    throw new ReviewError("usage", "--answer-keys <directory> is required.");
  }
  return { answerKeys, ...parseModelSettings(values), checkKeys: values["check-keys"] ?? false };
}

/**
 * Checks that the case directory holds exactly the expected cases, and loads
 * each one. A case that cannot be loaded maps to null: it still runs, so that
 * its failure is recorded like any other.
 */
async function loadExpectedCases(
  casesDir: string,
  caseIds: readonly string[],
): Promise<Map<string, Case | null>> {
  const names = await readdir(casesDir).catch(() => {
    throw new ReviewError("configuration", "The synthetic-cases/ directory was not found.");
  });
  const found = names
    .filter((name) => path.extname(name).toLowerCase() === ".json")
    .map((name) => path.basename(name, path.extname(name)));
  const missing = caseIds.filter((id) => !found.includes(id));
  const unexpected = found.filter((id) => !caseIds.includes(id));
  if (missing.length > 0 || unexpected.length > 0) {
    throw new ReviewError(
      "configuration",
      "synthetic-cases/ does not hold exactly the development cases. " +
        `Missing: ${missing.join(", ") || "none"}. Unexpected: ${unexpected.join(", ") || "none"}.`,
    );
  }

  const cases = new Map<string, Case | null>();
  for (const id of caseIds) {
    // resolveCasePath refuses a symbolic link that leads outside the directory.
    const loaded = await resolveCasePath(path.join(casesDir, `${id}.json`), casesDir)
      .then(loadCase)
      .catch(() => null);
    if (loaded && loaded.case_id !== id) {
      throw new ReviewError("configuration", `The case_id inside ${id}.json does not match its file name.`);
    }
    cases.set(id, loaded);
  }
  return cases;
}

async function loadKeys(
  directory: string,
  cases: ReadonlyMap<string, Case | null>,
): Promise<Map<string, KeyResult>> {
  const keys = new Map<string, KeyResult>();
  for (const [id, loaded] of cases) {
    const recordIds = loaded && new Set(loaded.records.map((record) => record.record_id));
    keys.set(id, await loadAnswerKey(directory, id, recordIds));
  }
  return keys;
}

/** Prints which keys are usable, never what they say. */
function reportKeyCheck(keys: ReadonlyMap<string, KeyResult>, log: (line: string) => void): number {
  let unusable = 0;
  for (const [id, key] of keys) {
    if (key.status === "valid") {
      log(`${id}  valid`);
    } else {
      unusable += 1;
      log(`${id}  ${key.status.toUpperCase()}: ${key.reason}`);
    }
  }
  log(`\n${keys.size - unusable}/${keys.size} answer keys (${answerKeyFileName("<case_id>")}) are valid.`);
  return unusable === 0 ? 0 : EXIT_CODES.input;
}

/**
 * Runs every case, then scores the runs.
 *
 * The answer keys are opened only after the last API request has finished,
 * and runReview is given only a case path and model settings, so no answer
 * value exists in the process while requests are being built.
 */
export async function runEvaluation(
  argv: string[],
  deps: EvaluateDependencies,
): Promise<EvaluateOutcome> {
  const { log } = deps;
  const now = deps.now ?? (() => new Date());
  const stopped = (exitCode: number): EvaluateOutcome => ({ exitCode, report: null, reportDir: null });

  let options: EvaluateOptions;
  let keyDir: string;
  let cases: Map<string, Case | null>;
  let reportDir: string;
  const startedAt = now();
  try {
    options = parseEvaluateArguments(argv);
    keyDir = await resolveAnswerKeyDir(options.answerKeys, deps.projectRoot);
    cases = await loadExpectedCases(deps.casesDir, deps.caseIds ?? DEVELOPMENT_CASE_IDS);
    if (options.checkKeys) return stopped(reportKeyCheck(await loadKeys(keyDir, cases), log));

    if (!deps.env.ANTHROPIC_API_KEY?.trim()) {
      throw new ReviewError("configuration", "ANTHROPIC_API_KEY is not set.");
    }
    // Created before the first request, so an unwritable folder costs nothing.
    reportDir = path.join(
      deps.resultsDir,
      `eval-${startedAt.toISOString().replace(/[:.]/g, "-")}`,
    );
    await mkdir(deps.resultsDir, { recursive: true });
    await mkdir(reportDir).catch((error: NodeJS.ErrnoException) => {
      throw new ReviewError("configuration", `Could not create the report folder (${error.code}).`);
    });
  } catch (error) {
    const known = error instanceof ReviewError;
    log(`Evaluation not started: ${known ? error.message : String(error)}`);
    if (known && error.kind === "usage") log(`\n${EVALUATE_USAGE}`);
    return stopped(EXIT_CODES[known ? error.kind : "internal"]);
  }

  const runs = new Map<string, RunRecord>();
  const unsavedRuns: string[] = [];
  for (const id of cases.keys()) {
    const casePath = path.join(deps.casesDir, `${id}.json`);
    const reviewArgs = [casePath, `--model=${options.model}`, `--effort=${options.effort}`];
    const outcome = await runReview(reviewArgs, { ...deps, resultsDir: path.join(reportDir, "runs") });
    runs.set(id, outcome.record);
    if (outcome.recordPath === null) unsavedRuns.push(id);
    const status = outcome.record.error ? `FAILED (${outcome.record.error.kind})` : "completed";
    const seconds = (outcome.record.total_duration_ms / 1000).toFixed(1);
    log(`[${runs.size}/${cases.size}] ${id}  ${status}  ${seconds}s`);
  }

  const keys = await loadKeys(keyDir, cases);
  const evaluated: EvaluatedCase[] = [...runs].map(([id, run]) => ({
    case_id: id,
    key: keys.get(id)!,
    run,
  }));
  const report = buildReport(evaluated, {
    evaluation_id: randomUUID(),
    started_at: startedAt.toISOString(),
    finished_at: now().toISOString(),
    model: options.model,
    effort: options.effort,
  });

  log(`\n${formatSummary(report)}`);
  if (unsavedRuns.length > 0) {
    log(`Individual run records could not be saved for: ${unsavedRuns.join(", ")} (they are still in report.json).`);
  }

  try {
    await writeFile(path.join(reportDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`, { flag: "wx" });
    await writeFile(path.join(reportDir, "report.md"), renderMarkdown(report), { flag: "wx" });
  } catch (error) {
    log(`Could not save the report: ${error instanceof Error ? error.message : String(error)}`);
    return { exitCode: EXIT_CODES.internal, report, reportDir };
  }
  log(`\nReport saved: ${path.join(reportDir, "report.md")}`);

  // Failed runs are results, not harness errors. Unscored cases are not.
  const exitCode = report.metrics.runs.unscored.length > 0 ? EXIT_CODES.input : 0;
  return { exitCode, report, reportDir };
}
