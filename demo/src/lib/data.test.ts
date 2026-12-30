import { describe, expect, it } from "vitest";
import { buildRuns, cases, defaultRun, parseSituations, pickDefaultRun, runs, situationName } from "./data";
import { splitSentences } from "./format";
import type { EvaluationRun, SavedResult } from "./types";

function saved(caseId: string, startedAt: string, promptVersion = "v1"): SavedResult {
  return {
    started_at: startedAt,
    input: { case_id: caseId },
    settings: { model: "m", effort: "medium", prompt_version: promptVersion },
    result: {
      claim_status: "supported",
      material_conflict: false,
      supporting_record_ids: [],
      contradicting_record_ids: [],
      reasoning: "",
      unresolved_questions: [],
    },
    human_review_triggers: [],
    human_action_required: false,
  };
}

describe("buildRuns", () => {
  it("numbers runs by date and uses the earliest result as the start time", () => {
    const built = buildRuns({
      "x/eval-2026-02/sanitized results/a.json": saved("A", "2026-02-01T00:00:09Z", "v2"),
      "x/eval-2026-01/sanitized results/b.json": saved("B", "2026-01-01T00:00:05Z"),
      "x/eval-2026-01/sanitized results/a.json": saved("A", "2026-01-01T00:00:01Z"),
    });
    expect(built.map((run) => [run.number, run.promptVersion, run.startedAt])).toEqual([
      [1, "v1", "2026-01-01T00:00:01Z"],
      [2, "v2", "2026-02-01T00:00:09Z"],
    ]);
    expect([...built[0]!.resultsByCase.keys()].sort()).toEqual(["A", "B"]);
  });
});

describe("pickDefaultRun", () => {
  it("prefers the newest prompt version over a later run of an older one", () => {
    const run = (number: number, promptVersion: string): EvaluationRun => ({
      number,
      promptVersion,
      startedAt: "",
      resultsByCase: new Map(),
    });
    expect(pickDefaultRun([run(1, "v2"), run(2, "v10"), run(3, "v10"), run(4, "v2")]).number).toBe(3);
  });
});

describe("parseSituations", () => {
  it("reads IDs and names, and ignores later columns", () => {
    const parsed = parseSituations("ID,Situation,Draft\r\nS01,Late arrival,One, two\r\n");
    expect([...parsed]).toEqual([["S01", "Late arrival"]]);
  });
});

describe("the repository data", () => {
  it("has the 21 development cases, each with a named situation", () => {
    expect(cases).toHaveLength(21);
    for (const { case_id } of cases) expect(situationName(case_id)).not.toBe("Other");
  });

  it("has the six runs in the evaluation log, with Run 5 as the default", () => {
    expect(runs.map((run) => run.promptVersion)).toEqual(["v1", "v1", "v2", "v2", "v2", "v1"]);
    expect(runs.map((run) => run.resultsByCase.size)).toEqual([18, 21, 21, 21, 21, 21]);
    expect(defaultRun.number).toBe(5);
  });

  it("cites only records that exist in the case", () => {
    const recordIds = new Map(cases.map((c) => [c.case_id, new Set(c.records.map((r) => r.record_id))]));
    for (const run of runs) {
      for (const [caseId, { result }] of run.resultsByCase) {
        for (const id of [...result.supporting_record_ids, ...result.contradicting_record_ids]) {
          expect(recordIds.get(caseId)?.has(id), `Run ${run.number} ${caseId} ${id}`).toBe(true);
        }
      }
    }
  });

  it("keeps the AI's exact words when its reasoning is split into sentences", () => {
    const words = (text: string) => text.split(/\s+/).filter(Boolean);
    for (const run of runs) {
      for (const { result } of run.resultsByCase.values()) {
        expect(words(splitSentences(result.reasoning).join(" "))).toEqual(words(result.reasoning));
      }
    }
  });

  it("contains no answer keys, local paths or request IDs", () => {
    const everything = JSON.stringify(runs.map((run) => [...run.resultsByCase.values()]));
    expect(everything).not.toMatch(/"expected|answer_key|cli_arguments|request_id|\/Users\//);
  });
});
