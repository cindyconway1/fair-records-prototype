import { randomUUID } from "node:crypto";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { type Case, loadCase, resolveCasePath } from "../case.js";
import {
  DEFAULT_EFFORT,
  DEFAULT_MODEL,
  DEFAULT_PROMPT_VERSION,
  EFFORT_LEVELS,
} from "../config.js";
import { EXIT_CODES, ReviewError } from "../errors.js";
import { loadPrompts } from "../prompt.js";
import { type ModelSettings, parseModelSettings, type RunDependencies, type RunRecord, runReview } from "../run.js";
import {
  answerKeyFileName,
  findMissingKeyFiles,
  type KeyResult,
  loadAnswerKey,
  resolveAnswerKeyDir,
  resolveOutsideDirectory,
} from "./answer-key.js";
import { DEVELOPMENT_CASE_IDS, FINAL_CASE_IDS } from "./cases.js";
import { buildReport, type EvaluationReport, formatSummary, renderMarkdown } from "./report.js";
import type { EvaluatedCase } from "./score.js";

/**
 * Fixed by the final evaluation plan in docs/evaluation-log.md. Written out
 * instead of using the defaults, so a later default cannot change a final run.
 */
export const FINAL_SETTINGS: Readonly<ModelSettings> = {
  model: "claude-sonnet-5-6",
  effort: "medium",
  promptVersion: "v2",
};

export const EVALUATE_USAGE = `Usage: npm run evaluate -- --answer-keys <directory> [--model <id>] [--effort <${EFFORT_LEVELS.join("|")}>] [--prompt <version>] [--check-keys]
       npm run evaluate -- --final --cases <directory> --answer-keys <directory> [--check-keys]

  --answer-keys   Directory outside this repository holding <case_id>-answer.json files
  --model         Model ID (default: ${DEFAULT_MODEL})
  --effort        Effort level (default: ${DEFAULT_EFFORT})
  --prompt        Prompt version in prompts/, such as v1 (default: ${DEFAULT_PROMPT_VERSION})
  --check-keys    Only validate the answer keys; makes no API requests
  --final         Run the reserved cases once, always with ${FINAL_SETTINGS.model}, effort ${FINAL_SETTINGS.effort}, prompt ${FINAL_SETTINGS.promptVersion}
  --cases         With --final only: directory outside this repository holding exactly the reserved cases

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

interface EvaluateOptions extends ModelSettings {
  answerKeys: string;
  checkKeys: boolean;
  /** The reserved-case directory for a final evaluation; null for a development run. */
  finalCases: string | null;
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
        prompt: { type: "string" },
        "check-keys": { type: "boolean" },
        final: { type: "boolean" },
        cases: { type: "string" },
      },
    }));
  } catch (error) {
    throw new ReviewError("usage", error instanceof Error ? error.message : String(error));
  }
  const answerKeys = values["answer-keys"];
  if (answerKeys === undefined || answerKeys.trim() === "") {
    throw new ReviewError("usage", "--answer-keys <directory> is required.");
  }
  const checkKeys = values["check-keys"] ?? false;
  if (!values.final) {
    if (values.cases !== undefined) {
      throw new ReviewError("usage", "--cases can only be used with --final.");
    }
    return { answerKeys, ...parseModelSettings(values), checkKeys, finalCases: null };
  }

  const refused = (["model", "effort", "prompt"] as const).filter((name) => values[name] !== undefined);
  if (refused.length > 0) {
    throw new ReviewError(
      "usage",
      `The final evaluation settings are fixed. Remove ${refused.map((name) => `--${name}`).join(", ")}.`,
    );
  }
  if (values.cases === undefined || values.cases.trim() === "") {
    throw new ReviewError("usage", "--final requires --cases <directory>.");
  }
  return { answerKeys, ...FINAL_SETTINGS, checkKeys, finalCases: values.cases };
}

type LoadedCase = { case: Case; problem: null } | { case: null; problem: string };

/**
 * Checks that the case directory holds exactly the expected cases, and loads
 * each one. A case that cannot be loaded keeps its problem, so the user is
 * told before any request. It still runs, so its failure is also recorded.
 */
async function loadExpectedCases(
  casesDir: string,
  caseIds: readonly string[],
  final: boolean,
): Promise<Map<string, LoadedCase>> {
  const directoryLabel = final ? "The --cases directory" : "synthetic-cases/";
  const names = await readdir(casesDir).catch(() => {
    throw new ReviewError(
      "configuration",
      final ? "The --cases directory could not be read." : "The synthetic-cases/ directory was not found.",
    );
  });
  const found = names
    .filter((name) => path.extname(name).toLowerCase() === ".json")
    .map((name) => path.basename(name, path.extname(name)));
  const missing = caseIds.filter((id) => !found.includes(id));
  const unexpected = found.filter((id) => !caseIds.includes(id));
  if (missing.length > 0 || unexpected.length > 0) {
    throw new ReviewError(
      "configuration",
      `${directoryLabel} does not hold exactly the ${final ? "reserved" : "development"} cases. ` +
        `Missing: ${missing.join(", ") || "none"}. Unexpected: ${unexpected.join(", ") || "none"}.`,
    );
  }

  const cases = new Map<string, LoadedCase>();
  for (const id of caseIds) {
    // resolveCasePath refuses a symbolic link that leads outside the directory.
    const loaded = await resolveCasePath(path.join(casesDir, `${id}.json`), casesDir)
      .then(loadCase)
      .then(
        (value): LoadedCase => ({ case: value, problem: null }),
        (error: unknown): LoadedCase => ({
          case: null,
          problem: error instanceof ReviewError ? error.message : "The case file could not be read.",
        }),
      );
    if (loaded.case && loaded.case.case_id !== id) {
      throw new ReviewError("configuration", `The case_id inside ${id}.json does not match its file name.`);
    }
    cases.set(id, loaded);
  }
  return cases;
}

async function loadKeys(
  directory: string,
  cases: ReadonlyMap<string, LoadedCase>,
): Promise<Map<string, KeyResult>> {
  const keys = new Map<string, KeyResult>();
  for (const [id, loaded] of cases) {
    const recordIds = loaded.case && new Set(loaded.case.records.map((record) => record.record_id));
    keys.set(id, await loadAnswerKey(directory, id, recordIds));
  }
  return keys;
}

function brokenCaseLines(cases: ReadonlyMap<string, LoadedCase>): string[] {
  return [...cases].flatMap(([id, { problem }]) =>
    problem === null ? [] : [`${id}  CASE FILE PROBLEM: ${problem}`],
  );
}

/** Prints which keys and case files are usable, never what the keys say. */
function reportKeyCheck(
  keys: ReadonlyMap<string, KeyResult>,
  cases: ReadonlyMap<string, LoadedCase>,
  log: (line: string) => void,
): number {
  let unusable = 0;
  for (const [id, key] of keys) {
    if (key.status === "valid") {
      const unchecked = cases.get(id)?.case === null;
      log(`${id}  valid${unchecked ? " (cited record IDs could not be checked)" : ""}`);
    } else {
      unusable += 1;
      log(`${id}  ${key.status.toUpperCase()}: ${key.reason}`);
    }
  }
  log(`\n${keys.size - unusable}/${keys.size} answer keys (${answerKeyFileName("<case_id>")}) are valid.`);
  const broken = brokenCaseLines(cases);
  if (broken.length > 0) log(`\n${broken.join("\n")}`);
  return unusable === 0 && broken.length === 0 ? 0 : EXIT_CODES.input;
}

/**
 * API errors that every later request would hit too: bad API key (401),
 * billing (402), no permission (403) and unknown model (404).
 */
const FATAL_API_STATUSES: readonly unknown[] = [401, 402, 403, 404];

/** Other failures, such as an overloaded API or a refusal, may affect only one case. */
function isFatalForAllCases({ error }: RunRecord): boolean {
  return error?.kind === "api" && FATAL_API_STATUSES.includes(error.details.status);
}

/** Some failed runs are a valid result. Stopping early, no completed runs, or unscored cases are a problem. */
function evaluationExitCode({ stopped_early, metrics: { runs, failures } }: EvaluationReport): number {
  if (stopped_early) return EXIT_CODES.api;
  if (runs.completed === 0) return failures.api.count > 0 ? EXIT_CODES.api : EXIT_CODES.internal;
  return runs.unscored.length > 0 ? EXIT_CODES.input : 0;
}

/**
 * Runs every case, then scores the runs. It stops early only on an API error
 * that every remaining case would hit too.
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
  let casesDir: string;
  let cases: Map<string, LoadedCase>;
  let reportDir: string;
  const startedAt = now();
  try {
    options = parseEvaluateArguments(argv);
    keyDir = await resolveAnswerKeyDir(options.answerKeys, deps.projectRoot);
    const final = options.finalCases !== null;
    casesDir =
      options.finalCases === null
        ? deps.casesDir
        : await resolveOutsideDirectory(options.finalCases, deps.projectRoot, "--cases", "reserved-case");
    if (casesDir === keyDir) {
      throw new ReviewError("usage", "--cases and --answer-keys must be different directories.");
    }
    cases = await loadExpectedCases(
      casesDir,
      deps.caseIds ?? (final ? FINAL_CASE_IDS : DEVELOPMENT_CASE_IDS),
      final,
    );
    if (options.checkKeys) {
      return stopped(reportKeyCheck(await loadKeys(keyDir, cases), cases, log));
    }

    if (!deps.env.ANTHROPIC_API_KEY?.trim()) {
      throw new ReviewError("configuration", "ANTHROPIC_API_KEY is not set.");
    }
    // Checked before the first request, so a missing prompt version costs nothing.
    await loadPrompts(deps.promptsDir, options.promptVersion);
    // Checked before the first request, so a wrong folder costs nothing.
    const missingKeys = await findMissingKeyFiles(keyDir, cases.keys());
    if (missingKeys.length === cases.size) {
      throw new ReviewError(
        "input",
        "None of the expected answer keys are in the --answer-keys directory. " +
          `It must directly contain files named ${answerKeyFileName("<case_id>")}.`,
      );
    }
    if (final) {
      // A development run only warns about these. A final run must be complete.
      const problems = [
        ...missingKeys.map((id) => `${id}  MISSING ANSWER KEY`),
        ...brokenCaseLines(cases),
      ];
      if (problems.length > 0) {
        throw new ReviewError("input", `The reserved files are not ready.\n${problems.join("\n")}`);
      }
    }
    if (missingKeys.length > 0) {
      log(`WARNING: no answer key for ${missingKeys.join(", ")}. These cases will run but not be scored.`);
    }
    for (const line of brokenCaseLines(cases)) {
      log(`WARNING: ${line} This run will fail and count as incorrect.`);
    }

    // Created before the first request, so an unwritable folder costs nothing.
    reportDir = path.join(
      deps.resultsDir,
      `${final ? "final-eval" : "eval"}-${startedAt.toISOString().replace(/[:.]/g, "-")}`,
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
  let stoppedEarly: EvaluationReport["stopped_early"] = null;
  for (const id of cases.keys()) {
    const casePath = path.join(casesDir, `${id}.json`);
    const reviewArgs = [
      casePath,
      `--model=${options.model}`,
      `--effort=${options.effort}`,
      `--prompt=${options.promptVersion}`,
    ];
    const outcome = await runReview(reviewArgs, {
      ...deps,
      casesDir,
      resultsDir: path.join(reportDir, "runs"),
    });
    runs.set(id, outcome.record);
    if (outcome.recordPath === null) unsavedRuns.push(id);
    const status = outcome.record.error ? `FAILED (${outcome.record.error.kind})` : "completed";
    const seconds = (outcome.record.total_duration_ms / 1000).toFixed(1);
    log(`[${runs.size}/${cases.size}] ${id}  ${status}  ${seconds}s`);
    if (isFatalForAllCases(outcome.record)) {
      stoppedEarly = {
        case_id: id,
        status: Number(outcome.record.error?.details.status),
        reason: String(outcome.record.error?.details.error_class ?? "API error"),
        not_attempted: [...cases.keys()].filter((other) => !runs.has(other)),
      };
      break;
    }
  }

  const keys = await loadKeys(keyDir, new Map([...cases].filter(([id]) => runs.has(id))));
  const evaluated: EvaluatedCase[] = [...runs].map(([id, run]) => ({
    case_id: id,
    key: keys.get(id)!,
    run,
  }));
  const report = buildReport(evaluated, stoppedEarly, {
    evaluation_id: randomUUID(),
    started_at: startedAt.toISOString(),
    finished_at: now().toISOString(),
    model: options.model,
    effort: options.effort,
    ...(options.finalCases !== null && { final: true as const }),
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

  return { exitCode: evaluationExitCode(report), report, reportDir };
}
