import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PROMPTS_DIR } from "../src/config.js";
import { EXIT_CODES } from "../src/errors.js";
import type { MessagesClient } from "../src/model.js";
import { loadPrompts } from "../src/prompt.js";
import { parseCliArguments, type RunDependencies, runReview } from "../src/run.js";
import { assessment, fakeClient, message } from "./helpers.js";

const API_KEY = "sk-ant-test-key-never-log-me";

const testCase = {
  case_id: "T-01",
  draft_statement: "The parent failed to confirm the visit by the required deadline.",
  records: [
    { record_id: "R-1", type: "Visit agreement", datetime: "2026-09-03T09:00:00", source: "Caseworker", text: "Confirm by Wednesday 3 PM." },
    { record_id: "R-2", type: "Phone log", datetime: "2026-09-09T16:30:00", source: "Front desk", text: "No call received." },
  ],
};

let base: string;
let casesDir: string;
let resultsDir: string;
let caseFile: string;

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), "fair-records-run-"));
  casesDir = path.join(base, "synthetic-cases");
  resultsDir = path.join(base, "evaluation-results");
  await mkdir(casesDir);
  caseFile = path.join(casesDir, "T-01.json");
  await writeFile(caseFile, JSON.stringify(testCase));
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

function deps(client: MessagesClient, env: Record<string, string | undefined> = { ANTHROPIC_API_KEY: API_KEY }) {
  const created: string[] = [];
  const dependencies: RunDependencies = {
    env,
    createClient: (apiKey) => {
      created.push(apiKey);
      return client;
    },
    projectRoot: base,
    casesDir,
    resultsDir,
    promptsDir: PROMPTS_DIR,
  };
  return { dependencies, created };
}

async function savedRecords(): Promise<string[]> {
  const files = await readdir(resultsDir);
  return Promise.all(files.map((f) => readFile(path.join(resultsDir, f), "utf8")));
}

describe("runReview", () => {
  it("produces a ReviewResult, records the settings and saves the run", async () => {
    const { client, requests } = fakeClient(message());
    const { dependencies, created } = deps(client);
    const outcome = await runReview([caseFile], dependencies);

    expect(outcome.exitCode).toBe(0);
    expect(created).toEqual([API_KEY]);
    expect(outcome.record).toMatchObject({
      status: "succeeded",
      input: { case_file: path.join("synthetic-cases", "T-01.json"), case_id: "T-01" },
      settings: {
        model: "claude-sonnet-5-6",
        effort: "medium",
        prompt_version: "v2",
        schema_version: "v1",
        fallbacks: "disabled",
        sdk_max_retries: 0,
      },
      api: { model_responded: "claude-sonnet-5-6", usage: { input_tokens: 1200, output_tokens: 340 } },
      result: { case_id: "T-01", ...assessment(), review_rules_triggered: false },
      human_action_required: false,
      human_review_triggers: [],
      error: null,
    });
    expect(outcome.record.settings.prompt_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(typeof outcome.record.total_duration_ms).toBe("number");

    // The request carries only the draft statement and records.
    const userContent = requests[0]?.messages[0]?.content as string;
    expect(userContent).toContain("R-2");
    expect(userContent).not.toContain("T-01");

    const saved = await savedRecords();
    expect(saved).toHaveLength(1);
    expect(JSON.parse(saved[0]!)).toEqual(outcome.record);
  });

  it("uses the model and effort given on the command line", async () => {
    const { client, requests } = fakeClient(message({ model: "claude-opus-5-6" }));
    const outcome = await runReview(
      [caseFile, "--model", "claude-opus-5-6", "--effort", "high"],
      deps(client).dependencies,
    );
    expect(outcome.record.settings).toMatchObject({ model: "claude-opus-5-6", effort: "high" });
    expect(requests[0]).toMatchObject({ model: "claude-opus-5-6", output_config: { effort: "high" } });
  });

  it("uses the prompt version given on the command line", async () => {
    const { client, requests } = fakeClient(message());
    const outcome = await runReview([caseFile, "--prompt", "v1"], deps(client).dependencies);
    const v1 = await loadPrompts(PROMPTS_DIR, "v1");
    expect(outcome.record.settings).toMatchObject({ prompt_version: "v1", prompt_sha256: v1.sha256 });
    expect(requests[0]?.system).toBe(v1.system);
  });

  it("makes no request when the prompt version does not exist", async () => {
    const { client, requests } = fakeClient(message());
    const outcome = await runReview([caseFile, "--prompt", "v999"], deps(client).dependencies);
    expect(outcome.exitCode).toBe(EXIT_CODES.configuration);
    expect(requests).toHaveLength(0);
  });

  it("sets review_rules_triggered and human_action_required from the deterministic rules", async () => {
    const reply = message({
      text: JSON.stringify(assessment({ unresolved_questions: ["Was a voicemail left?"] })),
    });
    const outcome = await runReview([caseFile], deps(fakeClient(reply).client).dependencies);
    expect(outcome.record.result?.review_rules_triggered).toBe(true);
    expect(outcome.record.human_action_required).toBe(true);
    expect(outcome.record.human_review_triggers).toEqual(["unresolved_questions"]);
  });

  it("fails on nonexistent cited records, records them and requires review", async () => {
    const reply = message({
      text: JSON.stringify(assessment({ supporting_record_ids: ["R-1", "R-999"] })),
    });
    const outcome = await runReview([caseFile], deps(fakeClient(reply).client).dependencies);

    expect(outcome.exitCode).toBe(EXIT_CODES.citation);
    expect(outcome.record).toMatchObject({
      status: "failed",
      result: null,
      human_action_required: true,
      rejected_assessment: { supporting_record_ids: ["R-1", "R-999"] },
      error: { kind: "citation", details: { invalid_record_ids: ["R-999"] } },
      api: { usage: { output_tokens: 340 } },
    });
    expect(await savedRecords()).toHaveLength(1);
  });

  it("fails without calling the API when ANTHROPIC_API_KEY is missing", async () => {
    const { client, requests } = fakeClient(message());
    const { dependencies, created } = deps(client, {});
    const outcome = await runReview([caseFile], dependencies);
    expect(outcome.exitCode).toBe(EXIT_CODES.configuration);
    expect(created).toHaveLength(0);
    expect(requests).toHaveLength(0);
    expect(outcome.record.human_action_required).toBe(true);
    expect(await savedRecords()).toHaveLength(1);
  });

  it("rejects a case file outside synthetic-cases/ before reading it", async () => {
    const outside = path.join(base, "held-out.json");
    await writeFile(outside, JSON.stringify(testCase));
    const { client, requests } = fakeClient(message());
    const outcome = await runReview([outside], deps(client).dependencies);
    expect(outcome.exitCode).toBe(EXIT_CODES.input);
    expect(outcome.record.input.case_id).toBeNull();
    expect(requests).toHaveLength(0);
  });

  it("records an API error as a failed run with no retry", async () => {
    const apiError = Anthropic.APIError.generate(
      529,
      { type: "error", error: { type: "overloaded_error", message: "Overloaded" } },
      undefined,
      new Headers(),
    );
    const { client, requests } = fakeClient(apiError);
    const outcome = await runReview([caseFile], deps(client).dependencies);
    expect(outcome.exitCode).toBe(EXIT_CODES.api);
    expect(outcome.record.error).toMatchObject({ kind: "api", details: { status: 529 } });
    expect(outcome.record.human_action_required).toBe(true);
    expect(requests).toHaveLength(1);
  });

  it("records a refusal as a failed run", async () => {
    const reply = message({ stop_reason: "refusal", text: null });
    const outcome = await runReview([caseFile], deps(fakeClient(reply).client).dependencies);
    expect(outcome.exitCode).toBe(EXIT_CODES.refusal);
    expect(outcome.record).toMatchObject({
      status: "failed",
      api: { stop_reason: "refusal" },
      human_action_required: true,
    });
  });

  it("never writes the API key to stdout or the saved record", async () => {
    const runs = [
      await runReview([caseFile], deps(fakeClient(message()).client).dependencies),
      await runReview(
        [caseFile],
        deps(fakeClient(new Anthropic.APIConnectionError({ message: "offline" })).client).dependencies,
      ),
    ];
    for (const run of runs) expect(JSON.stringify(run.record)).not.toContain(API_KEY);
    for (const saved of await savedRecords()) expect(saved).not.toContain(API_KEY);
  });

  it("still returns the record if it cannot be saved", async () => {
    await writeFile(resultsDir, "a file where the folder should be");
    const outcome = await runReview([caseFile], deps(fakeClient(message()).client).dependencies);
    expect(outcome.record.status).toBe("succeeded");
    expect(outcome.recordPath).toBeNull();
    expect(outcome.recordWriteError).toBeTruthy();
  });
});

describe("runReview with bad arguments", () => {
  it("records the raw arguments and no settings, and makes no request", async () => {
    const { client, requests } = fakeClient(message());
    const outcome = await runReview([caseFile, "--effort", "extreme"], deps(client).dependencies);
    expect(outcome.exitCode).toBe(EXIT_CODES.usage);
    expect(outcome.record.input.cli_arguments).toEqual([caseFile, "--effort", "extreme"]);
    expect(outcome.record.settings).toMatchObject({ model: null, effort: null, prompt_version: null });
    expect(outcome.record.human_action_required).toBe(true);
    expect(requests).toHaveLength(0);
  });
});

describe("parseCliArguments", () => {
  it("applies defaults", () => {
    expect(parseCliArguments(["case.json"])).toEqual({
      caseArgument: "case.json",
      model: "claude-sonnet-5-6",
      effort: "medium",
      promptVersion: "v2",
    });
  });

  it.each([
    [[]],
    [["a.json", "b.json"]],
    [["a.json", "--effort", "extreme"]],
    [["a.json", "--model", ""]],
    [["a.json", "--prompt", ""]],
    [["a.json", "--prompt", "../v1"]],
    [["a.json", "--unknown"]],
  ])("rejects bad arguments: %j", (argv) => {
    expect(() => parseCliArguments(argv)).toThrow(expect.objectContaining({ kind: "usage" }));
  });
});
