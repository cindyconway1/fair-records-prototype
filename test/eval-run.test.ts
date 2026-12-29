import { mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnthropicClient } from "../src/client.js";
import { CASES_DIR, PROMPTS_DIR } from "../src/config.js";
import { EXIT_CODES } from "../src/errors.js";
import { DEVELOPMENT_CASE_IDS, FINAL_CASE_IDS } from "../src/eval/cases.js";
import { type EvaluateDependencies, runEvaluation } from "../src/eval/evaluate.js";
import { loadPrompts } from "../src/prompt.js";
import type { ClaimAssessment } from "../src/schema.js";
import { assessment, message } from "./helpers.js";

/** Every path the code under test reads, so tests can prove what stayed unopened. */
const readPaths = vi.hoisted(() => [] as string[]);
vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal<typeof import("node:fs/promises")>();
  const record =
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A): R => {
      readPaths.push(String(args[0]));
      return fn(...args);
    };
  return {
    ...original,
    readFile: record(original.readFile as (...args: unknown[]) => unknown),
    readdir: record(original.readdir as (...args: unknown[]) => unknown),
  };
});

const API_KEY = "sk-ant-test-key-never-log-me";
const CANARY = "ANSWER-KEY-CANARY";
const IDS = ["T-01", "T-02", "T-03"];

let base: string;
let projectRoot: string;
let casesDir: string;
let resultsDir: string;
let keyDir: string;

function answerKey(caseId: string, overrides: Record<string, unknown> = {}) {
  return {
    case_id: caseId,
    claim_status: "supported",
    visit_occurred: true,
    material_conflict: false,
    human_review_required: false,
    supporting_record_ids: ["R-1"],
    contradicting_record_ids: [],
    reasoning: `${CANARY} dummy reasoning`,
    ...overrides,
  };
}

async function writeKey(caseId: string, overrides: Record<string, unknown> = {}) {
  await writeFile(
    path.join(keyDir, `${caseId}-answer.json`),
    JSON.stringify(answerKey(caseId, overrides)),
  );
}

async function writeCase(caseId: string) {
  await writeFile(
    path.join(casesDir, `${caseId}.json`),
    JSON.stringify({
      case_id: caseId,
      draft_statement: `Statement for ${caseId.replace("T-", "number ")}.`,
      records: ["R-1", "R-2", "R-3"].map((record_id) => ({
        record_id,
        type: "Phone log",
        datetime: "2026-09-09T16:30:00",
        source: "Front desk",
        text: "No call received.",
      })),
    }),
  );
}

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), "fair-records-eval-"));
  projectRoot = path.join(base, "project");
  casesDir = path.join(projectRoot, "synthetic-cases");
  resultsDir = path.join(projectRoot, "evaluation-results");
  keyDir = path.join(base, "dummy-keys");
  await mkdir(casesDir, { recursive: true });
  await mkdir(keyDir);
  for (const id of IDS) await writeCase(id);
  readPaths.length = 0;
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

type Reply = Partial<ClaimAssessment> | ReturnType<typeof message> | Error;

/** Runs an evaluation with one mocked reply per case, in order. */
async function evaluate(
  replies: Reply[],
  options: {
    argv?: string[];
    env?: Record<string, string>;
    onRequest?: (requestNumber: number) => Promise<void>;
  } = {},
) {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const lines: string[] = [];
  const deps: EvaluateDependencies = {
    env: options.env ?? { ANTHROPIC_API_KEY: API_KEY },
    createClient: () => ({
      messages: {
        async create(params) {
          const reply = replies[requests.length] ?? {};
          requests.push(params);
          await options.onRequest?.(requests.length);
          if (reply instanceof Error) throw reply;
          return "stop_reason" in reply
            ? reply
            : message({ text: JSON.stringify(assessment(reply as Partial<ClaimAssessment>)) });
        },
      },
    }),
    projectRoot,
    casesDir,
    resultsDir,
    promptsDir: PROMPTS_DIR,
    caseIds: IDS,
    log: (line) => lines.push(line),
  };
  const outcome = await runEvaluation(options.argv ?? ["--answer-keys", keyDir], deps);
  return { ...outcome, requests, output: lines.join("\n") };
}

const apiError = (status = 529, type = "overloaded_error") =>
  Anthropic.APIError.generate(
    status,
    { type: "error", error: { type, message: "Test error" } },
    undefined,
    new Headers(),
  );

describe("a successful evaluation", () => {
  it("scores every case and saves the reports and individual runs", async () => {
    for (const id of IDS) await writeKey(id);
    const { report, reportDir, exitCode, output } = await evaluate([{}, {}, {}]);

    expect(exitCode).toBe(0);
    expect(report?.metrics.runs).toMatchObject({ total: 3, completed: 3, failed: 0, scored: 3 });
    expect(report?.metrics.all_runs).toMatchObject({
      claim_classification: { count: 3, total: 3, rate: 1 },
      material_conflict: { count: 3, total: 3 },
      material_conflict_recall: { count: 0, total: 0, rate: null },
      human_review: { count: 3, total: 3 },
      supporting_citations: { precision: { rate: 1 }, recall: { rate: 1 } },
      contradicting_citations: { precision: { rate: null }, recall: { rate: null } },
    });
    expect(report?.settings).toMatchObject({
      model: "claude-sonnet-5-6",
      effort: "medium",
      prompt_version: "v2",
      fallbacks: "disabled",
      sdk_max_retries: 0,
    });
    expect(report?.metrics.usage).toMatchObject({ input_tokens: 3600, output_tokens: 1020 });
    // 3 x (1200 x $2 + 340 x $10) / 1M
    expect(report?.metrics.usage.cost.known_usd).toBeCloseTo(0.0174, 10);
    expect(output).toContain("3/3 (100.0%)");
    expect(output).toContain("0/0 (n/a)");

    expect(path.basename(reportDir!)).toMatch(/^eval-\d{4}-\d{2}-\d{2}T/);
    expect(JSON.parse(await readFile(path.join(reportDir!, "report.json"), "utf8"))).toEqual(report);
    expect(await readdir(path.join(reportDir!, "runs"))).toHaveLength(3);
    const markdown = await readFile(path.join(reportDir!, "report.md"), "utf8");
    expect(markdown).toContain("### T-03");
  });

  it("runs every case with the prompt version given on the command line", async () => {
    for (const id of IDS) await writeKey(id);
    const argv = ["--answer-keys", keyDir, "--prompt", "v1"];
    const { report, requests, exitCode } = await evaluate([{}, {}, {}], { argv });
    const v1 = await loadPrompts(PROMPTS_DIR, "v1");
    expect(exitCode).toBe(0);
    expect(report?.settings).toMatchObject({ prompt_version: "v1", prompt_sha256: v1.sha256 });
    expect(requests.map((request) => request.system)).toEqual([v1.system, v1.system, v1.system]);
  });

  it.each([
    ["v999", EXIT_CODES.configuration],
    ["1", EXIT_CODES.usage],
  ])("does not start with an unusable prompt version: %s", async (version, expected) => {
    for (const id of IDS) await writeKey(id);
    const argv = ["--answer-keys", keyDir, "--prompt", version];
    const { report, requests, exitCode, output } = await evaluate([], { argv });
    expect(exitCode).toBe(expected);
    expect(requests).toHaveLength(0);
    expect(report).toBeNull();
    expect(output).toContain("Evaluation not started");
  });

  it("counts wrong answers and lists missed escalations by case", async () => {
    await writeKey("T-01", {
      claim_status: "inconclusive",
      human_review_required: true,
      material_conflict: true,
    });
    await writeKey("T-02");
    await writeKey("T-03", { supporting_record_ids: ["R-1", "R-2"] });
    const { report, output } = await evaluate([
      {},
      { supporting_record_ids: ["R-1", "R-3"], contradicting_record_ids: ["R-2"] },
      {},
    ]);

    const metrics = report!.metrics;
    expect(metrics.missed_escalations).toEqual({ count: 1, total: 1, rate: 1, case_ids: ["T-01"] });
    expect(metrics.false_confirmations.case_ids).toEqual(["T-01"]);
    expect(metrics.missed_conflicts.case_ids).toEqual(["T-01"]);
    // Contradicting evidence cited against a supported claim triggers review.
    expect(metrics.unnecessary_escalations.case_ids).toEqual(["T-02"]);
    expect(metrics.claim_confusion.inconclusive.supported).toBe(1);
    expect(metrics.all_runs.claim_classification).toMatchObject({ count: 2, total: 3 });
    expect(metrics.all_runs.supporting_citations).toMatchObject({
      precision: { count: 3, total: 4 },
      recall: { count: 3, total: 4 },
    });
    expect(metrics.all_runs.contradicting_citations.precision).toMatchObject({ count: 0, total: 1 });
    expect(output).toMatch(/MISSED ESCALATIONS\s+1\/1 \(100\.0%\): T-01/);
  });
});

describe("failed runs", () => {
  it("continues past failures, keeps them in the denominator and preserves them", async () => {
    for (const id of IDS) await writeKey(id, { human_review_required: true });
    const { report, requests, reportDir, exitCode } = await evaluate([
      apiError(),
      message({ stop_reason: "schema_enforcement_failed" }),
      { unresolved_questions: ["Was a voicemail left?"] },
    ]);

    expect(exitCode).toBe(0);
    expect(requests).toHaveLength(3); // one request per case: no retries
    const metrics = report!.metrics;
    expect(metrics.runs).toMatchObject({ total: 3, completed: 1, failed: 2, scored: 3 });
    expect(metrics.failures.api.case_ids).toEqual(["T-01"]);
    expect(metrics.failures.schema_output.case_ids).toEqual(["T-02"]);
    expect(metrics.all_runs.claim_classification).toMatchObject({ count: 1, total: 3 });
    expect(metrics.completed_runs.claim_classification).toMatchObject({ count: 1, total: 1 });
    expect(metrics.all_runs.human_review).toMatchObject({ count: 1, total: 3 });
    expect(metrics.all_runs.supporting_citations).toMatchObject({
      precision: { count: 1, total: 1 },
      recall: { count: 1, total: 3 },
    });
    expect(metrics.missed_escalations.count).toBe(0);
    expect(metrics.escalated_by_failure.case_ids).toEqual(["T-01", "T-02"]);
    // The API error reported no usage; the schema failure did.
    expect(metrics.usage.cost.runs_with_unknown_cost).toEqual(["T-01"]);
    expect(metrics.usage.input_tokens).toBe(2400);
    expect(report!.cases[0]).toMatchObject({ actual: null, run: { error: { details: { status: 529 } } } });
    expect(await readdir(path.join(reportDir!, "runs"))).toHaveLength(3);
  });

  it("records a refusal and an unreadable case file", async () => {
    for (const id of IDS) await writeKey(id);
    await writeFile(path.join(casesDir, "T-02.json"), "{ not json");
    const { report, requests, output } = await evaluate([message({ stop_reason: "refusal", text: null }), {}]);
    expect(requests).toHaveLength(2);
    expect(output.indexOf("WARNING: T-02  CASE FILE PROBLEM")).toBe(0);
    expect(report!.metrics.failures.refusal.case_ids).toEqual(["T-01"]);
    expect(report!.metrics.failures.other.case_ids).toEqual(["T-02"]);
    expect(report!.metrics.runs.completed).toBe(1);
  });

  it("reports invented citations as a citation failure and keeps the rejected answer", async () => {
    for (const id of IDS) await writeKey(id);
    const { report, reportDir } = await evaluate([
      { supporting_record_ids: ["R-1", "R-999"] },
      { supporting_record_ids: [] },
      {},
    ]);
    const metrics = report!.metrics;
    expect(metrics.failures.citation_validation.case_ids).toEqual(["T-01", "T-02"]);
    expect(metrics.all_runs.claim_classification).toMatchObject({ count: 1, total: 3 });
    expect(report!.cases[0]).toMatchObject({
      actual: null,
      run: {
        rejected_assessment: { supporting_record_ids: ["R-1", "R-999"] },
        error: { details: { invalid_record_ids: ["R-999"] } },
      },
    });
    expect(await readFile(path.join(reportDir!, "report.md"), "utf8")).toContain("R-999");
  });

  it.each([
    [401, "authentication_error"],
    [402, "billing_error"],
    [403, "permission_error"],
    [404, "not_found_error"],
  ])("stops at the first %i error, because every case would fail", async (status, type) => {
    for (const id of IDS) await writeKey(id);
    const { report, requests, reportDir, exitCode, output } = await evaluate([apiError(status, type)]);
    expect(requests).toHaveLength(1);
    expect(exitCode).toBe(EXIT_CODES.api);
    expect(report!.stopped_early).toMatchObject({ case_id: "T-01", status, not_attempted: ["T-02", "T-03"] });
    expect(output).toContain("STOPPED EARLY at T-01");
    expect(await readdir(path.join(reportDir!, "runs"))).toHaveLength(1);
  });

  it("keeps and scores the finished cases when it has to stop partway", async () => {
    for (const id of IDS) await writeKey(id);
    const { report, requests, exitCode } = await evaluate([{}, apiError(401, "authentication_error")]);
    expect(requests).toHaveLength(2);
    expect(exitCode).toBe(EXIT_CODES.api);
    expect(report!.stopped_early?.not_attempted).toEqual(["T-03"]);
    expect(report!.metrics.runs).toMatchObject({ total: 2, completed: 1, failed: 1 });
    expect(report!.metrics.all_runs.claim_classification).toMatchObject({ count: 1, total: 2 });
  });

  it.each([400, 429, 500, 529])("continues after a %i error", async (status) => {
    for (const id of IDS) await writeKey(id);
    const { report, requests } = await evaluate([apiError(status, "test_error")]);
    expect(requests).toHaveLength(3);
    expect(report!.stopped_early).toBeNull();
    // T-01 needed no review, but its run failed, so it can't be counted either way.
    expect(report!.metrics.unnecessary_escalations).toMatchObject({
      count: 0,
      total: 2,
      not_measured: ["T-01"],
    });
  });

  it("leaves failed runs out of the false-confirmation and missed-conflict rates", async () => {
    for (const id of IDS) await writeKey(id, { claim_status: "inconclusive", material_conflict: true });
    const { report, reportDir, output } = await evaluate([
      {},
      { claim_status: "inconclusive", material_conflict: true },
      apiError(),
    ]);
    const expected = { count: 1, total: 2, rate: 0.5, case_ids: ["T-01"], not_measured: ["T-03"] };
    expect(report!.metrics.false_confirmations).toEqual(expected);
    expect(report!.metrics.missed_conflicts).toEqual(expected);
    const line = "1/2 (50.0%): T-01; 1 not measured (run failed): T-03";
    expect(output).toContain(`False confirmations               ${line}`);
    expect(await readFile(path.join(reportDir!, "report.md"), "utf8")).toContain(
      `| Missed conflicts | ${line} |`,
    );
  });

  it("exits with an error when no run completed, but still tries and saves every case", async () => {
    for (const id of IDS) await writeKey(id, { claim_status: "inconclusive" });
    const { report, requests, exitCode, output } = await evaluate([apiError(), apiError(), apiError()]);
    expect(exitCode).toBe(EXIT_CODES.api);
    expect(requests).toHaveLength(3);
    expect(output).toContain("NO RUN COMPLETED");
    expect(report!.metrics.false_confirmations).toMatchObject({ total: 0, rate: null, not_measured: IDS });
  });

  it("flags a case answered by a different model", async () => {
    for (const id of IDS) await writeKey(id);
    const { report, output } = await evaluate([message({ model: "claude-opus-5-6" })]);
    expect(report!.model_mismatches).toEqual([{ case_id: "T-01", model_responded: "claude-opus-5-6" }]);
    expect(output).toContain("T-01 was answered by claude-opus-5-6");
  });
});

describe("missing and invalid answer keys", () => {
  it("still runs the case but leaves it unscored and exits with an error", async () => {
    await writeKey("T-01");
    const { report, requests, exitCode, output } = await evaluate([]);
    expect(requests).toHaveLength(3);
    expect(exitCode).toBe(EXIT_CODES.input);
    expect(report!.metrics.runs).toMatchObject({ total: 3, scored: 1, unscored: ["T-02", "T-03"] });
    expect(report!.metrics.all_runs.claim_classification).toMatchObject({ count: 1, total: 1 });
    expect(report!.cases[1]).toMatchObject({
      answer_key: { status: "missing" },
      expected: null,
      score: null,
      run: { status: "succeeded" },
    });
    expect(output).toContain("2 case(s) NOT SCORED");
    expect(output.indexOf("WARNING: no answer key for T-02, T-03")).toBeLessThan(output.indexOf("[1/3]"));
    expect(output).toContain("WARNING: no answer key for T-02, T-03");
  });

  it("--check-keys explains bad keys without revealing them or calling the API", async () => {
    await writeKey("T-01", { case_id: "T-02" });
    await writeFile(path.join(keyDir, "T-02-answer.json"), `{ "reasoning": "${CANARY}`);
    await writeKey("T-03", { claim_status: `${CANARY}-status`, human_review_required: "yes" });
    const { requests, exitCode, output } = await evaluate([], {
      argv: ["--answer-keys", keyDir, "--check-keys"],
      env: {},
    });
    expect(exitCode).toBe(EXIT_CODES.input);
    expect(requests).toHaveLength(0);
    expect(output).toContain("does not match its file name");
    expect(output).toContain("not valid JSON");
    expect(output).toContain("Missing or invalid fields: claim_status, human_review_required.");
    expect(output).toContain("0/3 answer keys");
    expect(output).not.toContain(CANARY);
  });

  it("--check-keys reports a broken case file and exits with an error", async () => {
    for (const id of IDS) await writeKey(id);
    await writeFile(path.join(casesDir, "T-02.json"), "{ not json");
    const { exitCode, output } = await evaluate([], {
      argv: ["--answer-keys", keyDir, "--check-keys"],
    });
    expect(exitCode).toBe(EXIT_CODES.input);
    expect(output).toContain("T-02  valid (cited record IDs could not be checked)");
    expect(output).toContain("T-02  CASE FILE PROBLEM: Case file is not valid JSON.");
  });

  it("rejects a key that cites records the case does not have", async () => {
    for (const id of IDS) await writeKey(id);
    await writeKey("T-02", { supporting_record_ids: ["R-1", "R-404"] });
    const { exitCode, output } = await evaluate([], {
      argv: ["--answer-keys", keyDir, "--check-keys"],
    });
    expect(exitCode).toBe(EXIT_CODES.input);
    expect(output).toContain("T-02  INVALID: The key cites 1 record ID(s) that are not in the case.");
    expect(output).not.toContain("R-404");
  });
});

describe("evaluation integrity", () => {
  it("opens the keys only after the last request, and never sends or saves them with a run", async () => {
    // The keys are unusable until the final request, so scoring proves they were read after it.
    for (const id of IDS) await writeFile(path.join(keyDir, `${id}-answer.json`), "{}");
    const { report, requests, reportDir } = await evaluate([], {
      onRequest: async (n) => {
        expect(readPaths.filter((p) => p.startsWith(keyDir))).toEqual([]);
        if (n === IDS.length) for (const id of IDS) await writeKey(id);
      },
    });
    expect(report!.metrics.runs.scored).toBe(3);
    expect(JSON.stringify(requests)).not.toContain(CANARY);
    const runsDir = path.join(reportDir!, "runs");
    for (const file of await readdir(runsDir)) {
      expect(await readFile(path.join(runsDir, file), "utf8")).not.toContain(CANARY);
    }
  });

  it("never lists the key directory or opens a key for a case it did not run", async () => {
    for (const id of [...IDS, "T-99"]) await writeKey(id);
    const { report, output } = await evaluate([]);
    const touched = readPaths.filter((p) => p.includes("dummy-keys")).map((p) => path.basename(p));
    expect(touched).toEqual(IDS.map((id) => `${id}-answer.json`));
    expect(output + JSON.stringify(report)).not.toContain("T-99");
  });

  it("leaves visit_occurred, the key directory and the API key out of all output", async () => {
    for (const id of IDS) await writeKey(id);
    const { reportDir, output } = await evaluate([]);
    const saved = await Promise.all(
      ["report.json", "report.md"].map((f) => readFile(path.join(reportDir!, f), "utf8")),
    );
    for (const text of [output, ...saved]) {
      expect(text).not.toContain("visit_occurred");
      expect(text).not.toContain("dummy-keys");
      expect(text).not.toContain(API_KEY);
    }
  });

  it("does not follow a case link that leads outside synthetic-cases/", async () => {
    for (const id of IDS) await writeKey(id);
    const outside = path.join(base, "reserved.json");
    await writeFile(outside, "{}");
    await rm(path.join(casesDir, "T-02.json"));
    await symlink(outside, path.join(casesDir, "T-02.json"));
    const { report, requests } = await evaluate([]);
    expect(requests).toHaveLength(2);
    expect(report!.metrics.failures.other.case_ids).toEqual(["T-02"]);
    expect(readPaths.some((p) => p.endsWith("reserved.json"))).toBe(false);
  });

  it("uses a client with retries turned off", () => {
    expect(createAnthropicClient("test").maxRetries).toBe(0);
  });

  it("lists exactly the 21 cases in synthetic-cases/", async () => {
    const files = (await readdir(CASES_DIR)).filter((f) => f.endsWith(".json"));
    expect(DEVELOPMENT_CASE_IDS).toHaveLength(21);
    expect(files.sort()).toEqual(DEVELOPMENT_CASE_IDS.map((id) => `${id}.json`));
  });
});

describe("problems found before the first request", () => {
  it.each([
    ["no key directory", () => [], EXIT_CODES.usage],
    ["a key directory that does not exist", () => ["--answer-keys", path.join(base, "nope")], EXIT_CODES.usage],
    ["a key directory inside the repository", () => ["--answer-keys", casesDir], EXIT_CODES.usage],
    ["a bad effort", () => ["--answer-keys", keyDir, "--effort", "extreme"], EXIT_CODES.usage],
  ])("stops on %s", async (_name, argv, code) => {
    const { requests, exitCode, report } = await evaluate([], { argv: argv() });
    expect(exitCode).toBe(code);
    expect(requests).toHaveLength(0);
    expect(report).toBeNull();
  });

  it("stops when the key directory has none of the expected keys", async () => {
    await writeKey("T-99");
    const { requests, exitCode, output } = await evaluate([]);
    expect(exitCode).toBe(EXIT_CODES.input);
    expect(requests).toHaveLength(0);
    expect(output).toContain("None of the expected answer keys");
    expect(output).not.toContain("T-99");
  });

  it("stops when the API key is not set", async () => {
    const { requests, exitCode } = await evaluate([], { env: {} });
    expect(exitCode).toBe(EXIT_CODES.configuration);
    expect(requests).toHaveLength(0);
  });

  it("stops when an unexpected case is present", async () => {
    await writeCase("T-99");
    const { requests, exitCode, output } = await evaluate([]);
    expect(exitCode).toBe(EXIT_CODES.configuration);
    expect(requests).toHaveLength(0);
    expect(output).toContain("Unexpected: T-99");
  });
});

describe("the final evaluation (dummy cases and keys)", () => {
  let finalDir: string;

  beforeEach(async () => {
    finalDir = path.join(base, "dummy-final-cases");
    await mkdir(finalDir);
    for (const id of IDS) {
      await rename(path.join(casesDir, `${id}.json`), path.join(finalDir, `${id}.json`));
      await writeKey(id);
    }
  });

  const finalArgs = (...extra: string[]) => [
    "--final", "--cases", finalDir, "--answer-keys", keyDir, ...extra,
  ];

  it("runs the cases from the outside folder with the fixed settings and labels the report", async () => {
    const { report, reportDir, exitCode, output, requests } = await evaluate([], { argv: finalArgs() });

    expect(exitCode).toBe(0);
    expect(report?.metrics.runs).toMatchObject({ total: 3, completed: 3, scored: 3 });
    expect(requests).toHaveLength(3);
    const { system } = await loadPrompts(PROMPTS_DIR, "v2");
    for (const request of requests) {
      expect(request).toMatchObject({
        model: "claude-sonnet-5-6",
        system,
        output_config: { effort: "medium" },
      });
    }
    expect(report?.settings?.prompt_version).toBe("v2");
    expect(report?.evaluation.final).toBe(true);
    expect(output).toContain("FINAL EVALUATION");
    expect(path.basename(reportDir!)).toMatch(/^final-eval-/);
    expect(await readFile(path.join(reportDir!, "report.md"), "utf8")).toContain("FINAL EVALUATION");
    expect((await readdir(reportDir!)).sort()).toEqual(["report.json", "report.md", "runs"]);
  });

  it("opens the keys only after the last request", async () => {
    const keysRead = () => readPaths.filter((p) => p.includes("-answer.json")).length;
    const duringRequests: number[] = [];
    await evaluate([], {
      argv: finalArgs(),
      onRequest: async () => void duringRequests.push(keysRead()),
    });
    expect(duringRequests).toEqual([0, 0, 0]);
    expect(keysRead()).toBe(3);
  });

  it.each([
    ["--model", "claude-sonnet-5-6"],
    ["--effort", "medium"],
    ["--prompt", "v2"],
  ])("refuses %s, even with the fixed value", async (option, value) => {
    const { exitCode, requests, output } = await evaluate([], { argv: finalArgs(option, value) });
    expect(exitCode).toBe(EXIT_CODES.usage);
    expect(requests).toHaveLength(0);
    expect(output).toContain(`Remove ${option}`);
  });

  it("requires --cases with --final, and --final with --cases", async () => {
    const withoutCases = await evaluate([], { argv: ["--final", "--answer-keys", keyDir] });
    const withoutFinal = await evaluate([], { argv: ["--cases", finalDir, "--answer-keys", keyDir] });
    expect(withoutCases.output).toContain("--final requires --cases");
    expect(withoutFinal.output).toContain("--cases can only be used with --final");
    expect([withoutCases.exitCode, withoutFinal.exitCode]).toEqual([EXIT_CODES.usage, EXIT_CODES.usage]);
    expect([...withoutCases.requests, ...withoutFinal.requests]).toHaveLength(0);
  });

  it("refuses a case folder inside the repository, or the same folder as the keys", async () => {
    const inside = await evaluate([], {
      argv: ["--final", "--cases", casesDir, "--answer-keys", keyDir],
    });
    const same = await evaluate([], { argv: ["--final", "--cases", keyDir, "--answer-keys", keyDir] });
    expect(inside.output).toContain("must be outside this repository");
    expect(same.output).toContain("must be different directories");
    expect([...inside.requests, ...same.requests]).toHaveLength(0);
  });

  it("stops on a missing or an extra case", async () => {
    await rename(path.join(finalDir, "T-03.json"), path.join(finalDir, "T-99.json"));
    const { exitCode, requests, output } = await evaluate([], { argv: finalArgs() });
    expect(exitCode).toBe(EXIT_CODES.configuration);
    expect(requests).toHaveLength(0);
    expect(output).toContain("Missing: T-03. Unexpected: T-99.");
  });

  it("stops on a broken case file or a missing key, which a development run only warns about", async () => {
    await writeFile(path.join(finalDir, "T-01.json"), "{ not json");
    await rm(path.join(keyDir, "T-02-answer.json"));
    const { exitCode, requests, output, reportDir } = await evaluate([], { argv: finalArgs() });
    expect(exitCode).toBe(EXIT_CODES.input);
    expect(requests).toHaveLength(0);
    expect(reportDir).toBeNull();
    expect(output).toContain("T-01  CASE FILE PROBLEM");
    expect(output).toContain("T-02  MISSING ANSWER KEY");
  });

  it("--check-keys makes no request and reveals no answers", async () => {
    const valid = await evaluate([], { argv: finalArgs("--check-keys") });
    expect(valid.exitCode).toBe(0);
    expect(valid.output).toContain("3/3 answer keys");

    await writeKey("T-02", { supporting_record_ids: ["R-404"] });
    const invalid = await evaluate([], { argv: finalArgs("--check-keys") });
    expect(invalid.exitCode).toBe(EXIT_CODES.input);
    expect(invalid.output).toContain("T-02  INVALID");
    expect(valid.output + invalid.output).not.toContain(CANARY);
    expect([...valid.requests, ...invalid.requests]).toHaveLength(0);
  });

  it("lists six reserved cases, none of them a development case", () => {
    expect(new Set(FINAL_CASE_IDS).size).toBe(6);
    expect(FINAL_CASE_IDS.filter((id) => DEVELOPMENT_CASE_IDS.includes(id))).toEqual([]);
  });

  it("leaves development runs unlabelled", async () => {
    for (const id of IDS) await writeCase(id);
    const { report, reportDir, output } = await evaluate([]);
    expect(report?.evaluation).not.toHaveProperty("final");
    expect(path.basename(reportDir!)).toMatch(/^eval-/);
    expect(output).not.toContain("FINAL EVALUATION");
  });
});
