import { describe, expect, it } from "vitest";
import type { AnswerKey } from "../src/eval/answer-key.js";
import { estimateCost } from "../src/eval/pricing.js";
import { type CaseValues, countCitations, median, ratio, scoreCase } from "../src/eval/score.js";

const key: AnswerKey = {
  case_id: "T-01",
  claim_status: "contradicted",
  material_conflict: true,
  human_review_required: true,
  supporting_record_ids: ["R-1"],
  contradicting_record_ids: ["R-2", "R-3"],
  reasoning: "Dummy.",
};

const matching: CaseValues = {
  claim_status: "contradicted",
  material_conflict: true,
  human_review_required: true,
  supporting_record_ids: ["R-1"],
  contradicting_record_ids: ["R-3", "R-2"],
};

describe("ratio and median", () => {
  it("has no rate when there is nothing to measure", () => {
    expect(ratio(0, 0)).toEqual({ count: 0, total: 0, rate: null });
    expect(ratio(3, 4).rate).toBe(0.75);
  });

  it("finds the median of odd, even and empty lists", () => {
    expect(median([9, 1, 5])).toBe(5);
    expect(median([10, 2, 4, 1])).toBe(3);
    expect(median([])).toBeNull();
  });
});

describe("countCitations", () => {
  it.each([
    ["order", ["a", "b"], ["b", "a"], [2, 0, 0]],
    ["duplicates", ["a", "a", "b"], ["a", "b", "b"], [2, 0, 0]],
    ["an extra citation", ["a"], ["a", "x"], [1, 1, 0]],
    ["a missing citation", ["a", "b"], ["a"], [1, 0, 1]],
    ["nothing in common", ["a"], ["x"], [0, 1, 1]],
    ["two empty lists", [], [], [0, 0, 0]],
  ])("handles %s", (_name, expected, actual, [tp, fp, fn]) => {
    expect(countCitations(expected, actual)).toEqual({
      true_positives: tp,
      false_positives: fp,
      false_negatives: fn,
    });
  });
});

describe("scoreCase", () => {
  it("scores a fully matching case as correct", () => {
    expect(scoreCase(key, matching)).toEqual({
      claim_status_correct: true,
      material_conflict_correct: true,
      human_review_correct: true,
      supporting_citations: { true_positives: 1, false_positives: 0, false_negatives: 0 },
      contradicting_citations: { true_positives: 2, false_positives: 0, false_negatives: 0 },
      false_confirmation: false,
      missed_conflict: false,
      missed_escalation: false,
      unnecessary_escalation: false,
    });
  });

  it("counts a record cited on the wrong side against both lists", () => {
    const score = scoreCase(key, {
      ...matching,
      supporting_record_ids: ["R-1", "R-2"],
      contradicting_record_ids: ["R-3"],
    });
    expect(score.supporting_citations.false_positives).toBe(1);
    expect(score.contradicting_citations.false_negatives).toBe(1);
  });

  it("flags a false confirmation, missed conflict and missed escalation", () => {
    const score = scoreCase(key, {
      ...matching,
      claim_status: "supported",
      material_conflict: false,
      human_review_required: false,
    });
    expect(score).toMatchObject({
      claim_status_correct: false,
      false_confirmation: true,
      missed_conflict: true,
      missed_escalation: true,
      unnecessary_escalation: false,
    });
  });

  it("flags an unnecessary escalation", () => {
    const score = scoreCase({ ...key, human_review_required: false }, matching);
    expect(score).toMatchObject({ human_review_correct: false, unnecessary_escalation: true });
  });

  it("scores a failed run as incorrect, but never as a missed escalation", () => {
    const score = scoreCase({ ...key, material_conflict: false, human_review_required: false }, null);
    expect(score).toMatchObject({
      claim_status_correct: false,
      material_conflict_correct: false,
      human_review_correct: false,
      supporting_citations: { true_positives: 0, false_positives: 0, false_negatives: 1 },
      contradicting_citations: { true_positives: 0, false_positives: 0, false_negatives: 2 },
      false_confirmation: false,
      missed_escalation: false,
    });
    expect(scoreCase(key, null).missed_escalation).toBe(false);
  });
});

describe("estimateCost", () => {
  const usage = {
    input_tokens: 1_000_000,
    output_tokens: 100_000,
    cache_creation_input_tokens: 100_000,
    cache_read_input_tokens: 1_000_000,
  };

  it("prices every token type", () => {
    // 2.00 input + 1.00 output + 0.25 cache write + 0.10 cache read
    expect(estimateCost("claude-sonnet-5-6", usage).usd).toBeCloseTo(3.35, 10);
  });

  it.each(["some-future-model", "constructor"])("reports %s as unknown, not free", (model) => {
    expect(estimateCost(model, usage)).toMatchObject({ usd: null });
  });
});
