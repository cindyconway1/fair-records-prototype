import { randomUUID } from "node:crypto";
import { mkdir, realpath, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { VERSION as SDK_VERSION } from "@anthropic-ai/sdk/version";
import { checkCitations } from "./citations.js";
import { loadCase, resolveCasePath } from "./case.js";
import {
  DEFAULT_EFFORT,
  DEFAULT_MODEL,
  DEFAULT_PROMPT_VERSION,
  EFFORT_LEVELS,
  type Effort,
  MAX_TOKENS,
  SCHEMA_VERSION,
  SDK_MAX_RETRIES,
} from "./config.js";
import { EXIT_CODES, ReviewError } from "./errors.js";
import { type ApiCallRecord, type MessagesClient, requestAssessment } from "./model.js";
import { buildUserMessage, loadPrompts } from "./prompt.js";
import { decideHumanReview, type ReviewTrigger } from "./review.js";
import type { ClaimAssessment, ReviewResult } from "./schema.js";

export const USAGE = `Usage: npm run review -- <case-file.json> [--model <id>] [--effort <${EFFORT_LEVELS.join("|")}>] [--prompt <version>]

  <case-file.json>   A development case inside synthetic-cases/
  --model            Model ID (default: ${DEFAULT_MODEL})
  --effort           Effort level (default: ${DEFAULT_EFFORT})
  --prompt           Prompt version in prompts/, such as v1 (default: ${DEFAULT_PROMPT_VERSION})

The API key is read only from the ANTHROPIC_API_KEY environment variable.`;

export interface RunDependencies {
  env: Readonly<Record<string, string | undefined>>;
  createClient: (apiKey: string) => MessagesClient;
  projectRoot: string;
  casesDir: string;
  resultsDir: string;
  promptsDir: string;
  now?: () => Date;
  clock?: () => number;
}

export interface RunRecord {
  run_id: string;
  status: "succeeded" | "failed";
  started_at: string;
  finished_at: string;
  total_duration_ms: number;
  input: {
    cli_arguments: string[];
    case_path_argument: string | null;
    case_file: string | null;
    case_id: string | null;
  };
  settings: {
    /** null when the arguments could not be parsed (no request was made). */
    model: string | null;
    effort: Effort | null;
    thinking: string;
    max_tokens: number;
    prompt_version: string | null;
    prompt_sha256: string | null;
    schema_version: string;
    fallbacks: "disabled";
    sdk_max_retries: number;
    sdk_version: string;
  };
  api: ApiCallRecord | null;
  result: ReviewResult | null;
  /** Rules that required review (successful runs only). */
  human_review_triggers: ReviewTrigger[] | null;
  /** Whether a person must act on this case, for any reason: the review rules on success, always true on failure. */
  human_action_required: boolean;
  /** The model's raw assessment when a later check rejected it. */
  rejected_assessment: ClaimAssessment | null;
  error: { kind: string; exit_code: number; message: string; details: Record<string, unknown> } | null;
}

export interface RunOutcome {
  exitCode: number;
  record: RunRecord;
  recordPath: string | null;
  recordWriteError: string | null;
}

export interface ModelSettings {
  model: string;
  effort: Effort;
  promptVersion: string;
}

interface CliOptions extends ModelSettings {
  caseArgument: string;
}

/**
 * Applies the defaults to --model, --effort and --prompt and validates them.
 * Whether the prompt files exist is checked when they are loaded.
 */
export function parseModelSettings(values: {
  model?: string;
  effort?: string;
  prompt?: string;
}): ModelSettings {
  const model = values.model ?? DEFAULT_MODEL;
  if (model.trim() === "") {
    throw new ReviewError("usage", "--model must not be empty.");
  }
  const effort = values.effort ?? DEFAULT_EFFORT;
  if (!(EFFORT_LEVELS as readonly string[]).includes(effort)) {
    throw new ReviewError("usage", `--effort must be one of: ${EFFORT_LEVELS.join(", ")}.`);
  }
  const promptVersion = values.prompt ?? DEFAULT_PROMPT_VERSION;
  if (!/^v\d+$/.test(promptVersion)) {
    throw new ReviewError("usage", "--prompt must be a version such as v1 or v2.");
  }
  return { model, effort: effort as Effort, promptVersion };
}

export function parseCliArguments(argv: string[]): CliOptions {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        model: { type: "string" },
        effort: { type: "string" },
        prompt: { type: "string" },
      },
    });
  } catch (error) {
    throw new ReviewError("usage", error instanceof Error ? error.message : String(error));
  }

  if (parsed.positionals.length !== 1) {
    throw new ReviewError("usage", "Provide exactly one case file.");
  }
  return { caseArgument: parsed.positionals[0]!, ...parseModelSettings(parsed.values) };
}

export async function runReview(argv: string[], deps: RunDependencies): Promise<RunOutcome> {
  const now = deps.now ?? (() => new Date());
  const clock = deps.clock ?? (() => performance.now());
  const startedAt = now();
  const startedClock = clock();

  const record: RunRecord = {
    run_id: randomUUID(),
    status: "failed",
    started_at: startedAt.toISOString(),
    finished_at: "",
    total_duration_ms: 0,
    input: { cli_arguments: [...argv], case_path_argument: null, case_file: null, case_id: null },
    settings: {
      model: null,
      effort: null,
      thinking: "not set (model default: adaptive)",
      max_tokens: MAX_TOKENS,
      prompt_version: null,
      prompt_sha256: null,
      schema_version: SCHEMA_VERSION,
      fallbacks: "disabled",
      sdk_max_retries: SDK_MAX_RETRIES,
      sdk_version: SDK_VERSION,
    },
    api: null,
    result: null,
    human_review_triggers: null,
    // Fails closed: stays true unless the run succeeds and the rules clear it.
    human_action_required: true,
    rejected_assessment: null,
    error: null,
  };

  try {
    const options = parseCliArguments(argv);
    record.input.case_path_argument = options.caseArgument;
    record.settings.model = options.model;
    record.settings.effort = options.effort;
    record.settings.prompt_version = options.promptVersion;

    const casePath = await resolveCasePath(options.caseArgument, deps.casesDir);
    // casePath is symlink-resolved, so resolve the root the same way before comparing.
    record.input.case_file = path.relative(await realpath(deps.projectRoot), casePath);
    const reviewCase = await loadCase(casePath);
    record.input.case_id = reviewCase.case_id;

    const prompts = await loadPrompts(deps.promptsDir, options.promptVersion);
    record.settings.prompt_sha256 = prompts.sha256;

    const apiKey = deps.env.ANTHROPIC_API_KEY;
    if (apiKey === undefined || apiKey.trim() === "") {
      throw new ReviewError("configuration", "ANTHROPIC_API_KEY is not set.");
    }

    const outcome = await requestAssessment(
      deps.createClient(apiKey),
      {
        model: options.model,
        effort: options.effort,
        maxTokens: MAX_TOKENS,
        system: prompts.system,
        userMessage: buildUserMessage(prompts.userTemplate, reviewCase),
      },
      clock,
    );
    record.api = outcome.api;
    if (!outcome.ok) throw outcome.error;

    const citations = checkCitations(
      outcome.assessment,
      new Set(reviewCase.records.map((r) => r.record_id)),
    );
    if (!citations.valid) {
      record.rejected_assessment = outcome.assessment;
      throw new ReviewError("citation", "Citation check failed.", {
        invalid_record_ids: citations.invalid_record_ids,
        problems: citations.problems,
      });
    }

    const decision = decideHumanReview(outcome.assessment);
    record.result = {
      case_id: reviewCase.case_id,
      ...outcome.assessment,
      review_rules_triggered: decision.required,
    };
    record.human_review_triggers = decision.triggers;
    record.human_action_required = decision.required;
    record.status = "succeeded";
  } catch (error) {
    const reviewError =
      error instanceof ReviewError
        ? error
        : new ReviewError("internal", "Unexpected error.", {
            error_class: error instanceof Error ? error.constructor.name : typeof error,
          });
    record.human_action_required = true;
    record.error = {
      kind: reviewError.kind,
      exit_code: EXIT_CODES[reviewError.kind],
      message: reviewError.message,
      details: reviewError.details,
    };
  }

  record.finished_at = now().toISOString();
  record.total_duration_ms = Math.round(clock() - startedClock);

  const { recordPath, recordWriteError } = await saveRecord(record, deps.resultsDir);
  return {
    exitCode: record.error ? record.error.exit_code : 0,
    record,
    recordPath,
    recordWriteError,
  };
}

async function saveRecord(
  record: RunRecord,
  resultsDir: string,
): Promise<{ recordPath: string | null; recordWriteError: string | null }> {
  const stamp = record.started_at.replace(/[:.]/g, "-");
  const caseLabel = (record.input.case_id ?? "unknown-case").replace(/[^A-Za-z0-9_-]/g, "_");
  const recordPath = path.join(resultsDir, `${stamp}_${caseLabel}_${record.run_id.slice(0, 8)}.json`);
  try {
    await mkdir(resultsDir, { recursive: true });
    await writeFile(recordPath, `${JSON.stringify(record, null, 2)}\n`, { flag: "wx" });
    return { recordPath, recordWriteError: null };
  } catch (error) {
    return {
      recordPath: null,
      recordWriteError: error instanceof Error ? error.message : String(error),
    };
  }
}
