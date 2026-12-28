import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAnthropicClient } from "../src/client.js";
import { CASES_DIR, PROMPTS_DIR } from "../src/config.js";
import { EXIT_CODES } from "../src/errors.js";
import { DEVELOPMENT_CASE_IDS } from "../src/eval/cases.js";
import { type EvaluateDependencies, runEvaluation } from "../src/eval/evaluate.js";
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

const apiError = () =>
  Anthropic.APIError.generate(
    529,
    { type: "error", error: { type: "overloaded_error", message: "Overloaded" } },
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
      prompt_version: "v1",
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
    const { report, requests } = await evaluate([message({ stop_reason: "refusal", text: null }), {}]);
    expect(requests).toHaveLength(2);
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
    // The keys don't exist until the final request, so scoring proves they were read after it.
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

  it("lists exactly the 18 cases in synthetic-cases/", async () => {
    const files = (await readdir(CASES_DIR)).filter((f) => f.endsWith(".json"));
    expect(DEVELOPMENT_CASE_IDS).toHaveLength(18);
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
