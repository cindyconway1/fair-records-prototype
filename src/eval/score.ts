import type { RunRecord } from "../run.js";
import type { ClaimAssessment } from "../schema.js";
import type { AnswerKey, KeyResult } from "./answer-key.js";
import { type CostEstimate, estimateCost } from "./pricing.js";

/** A count with its denominator. `rate` is null when there was nothing to measure. */
export interface Ratio {
  count: number;
  total: number;
  rate: number | null;
}

export function ratio(count: number, total: number): Ratio {
  return { count, total, rate: total === 0 ? null : count / total };
}

export interface CitationCounts {
  true_positives: number;
  false_positives: number;
  false_negatives: number;
}

/** Compares record IDs as sets: order and duplicates do not matter. */
export function countCitations(
  expected: readonly string[],
  actual: readonly string[],
): CitationCounts {
  const expectedIds = new Set(expected);
  const actualIds = new Set(actual);
  const matched = [...actualIds].filter((id) => expectedIds.has(id)).length;
  return {
    true_positives: matched,
    false_positives: actualIds.size - matched,
    false_negatives: expectedIds.size - matched,
  };
}

type ClaimStatus = ClaimAssessment["claim_status"];

export interface EvaluatedCase {
  case_id: string;
  key: KeyResult;
  run: RunRecord;
}

export interface CaseValues {
  claim_status: ClaimStatus;
  material_conflict: boolean;
  human_review_required: boolean;
  supporting_record_ids: string[];
  contradicting_record_ids: string[];
}

export interface CaseScore {
  claim_status_correct: boolean;
  material_conflict_correct: boolean;
  human_review_correct: boolean;
  supporting_citations: CitationCounts;
  contradicting_citations: CitationCounts;
  /** Answered "supported" when the key says otherwise. */
  false_confirmation: boolean;
  missed_conflict: boolean;
  /** The key requires review, and a completed run did not. */
  missed_escalation: boolean;
  unnecessary_escalation: boolean;
}

/** The values a completed run produced, or null when the run failed. */
export function actualValues(run: RunRecord): CaseValues | null {
  if (run.status !== "succeeded" || run.result === null) return null;
  return {
    claim_status: run.result.claim_status,
    material_conflict: run.result.material_conflict,
    human_review_required: run.human_action_required,
    supporting_record_ids: run.result.supporting_record_ids,
    contradicting_record_ids: run.result.contradicting_record_ids,
  };
}

/**
 * Scores one case. A failed run (`actual` null) is incorrect on every
 * yes/no metric and misses every expected citation. It is never a missed
 * escalation, because the application sends every failed run to a person.
 */
export function scoreCase(key: AnswerKey, actual: CaseValues | null): CaseScore {
  return {
    claim_status_correct: actual?.claim_status === key.claim_status,
    material_conflict_correct: actual?.material_conflict === key.material_conflict,
    human_review_correct: actual?.human_review_required === key.human_review_required,
    supporting_citations: countCitations(
      key.supporting_record_ids,
      actual?.supporting_record_ids ?? [],
    ),
    contradicting_citations: countCitations(
      key.contradicting_record_ids,
      actual?.contradicting_record_ids ?? [],
    ),
    false_confirmation: actual?.claim_status === "supported" && key.claim_status !== "supported",
    missed_conflict: key.material_conflict && actual?.material_conflict === false,
    missed_escalation: key.human_review_required && actual?.human_review_required === false,
    unnecessary_escalation: !key.human_review_required && actual?.human_review_required === true,
  };
}

export interface CitationMetrics extends CitationCounts {
  precision: Ratio;
  recall: Ratio;
}

function sumCitations(counts: CitationCounts[]): CitationMetrics {
  const sum = (field: keyof CitationCounts) => counts.reduce((n, c) => n + c[field], 0);
  const tp = sum("true_positives");
  const fp = sum("false_positives");
  const fn = sum("false_negatives");
  return {
    true_positives: tp,
    false_positives: fp,
    false_negatives: fn,
    precision: ratio(tp, tp + fp),
    recall: ratio(tp, tp + fn),
  };
}

export interface AccuracyMetrics {
  cases: number;
  claim_classification: Ratio;
  material_conflict: Ratio;
  /** Of the cases whose key has a material conflict, how many the run flagged. */
  material_conflict_recall: Ratio;
  human_review: Ratio;
  supporting_citations: CitationMetrics;
  contradicting_citations: CitationMetrics;
}

interface ScoredCase {
  case_id: string;
  key: AnswerKey;
  actual: CaseValues | null;
  score: CaseScore;
}

function accuracy(cases: ScoredCase[]): AccuracyMetrics {
  const correct = (test: (score: CaseScore) => boolean) =>
    ratio(cases.filter((c) => test(c.score)).length, cases.length);
  const conflicts = cases.filter((c) => c.key.material_conflict);
  return {
    cases: cases.length,
    claim_classification: correct((s) => s.claim_status_correct),
    material_conflict: correct((s) => s.material_conflict_correct),
    material_conflict_recall: ratio(
      conflicts.filter((c) => c.score.material_conflict_correct).length,
      conflicts.length,
    ),
    human_review: correct((s) => s.human_review_correct),
    supporting_citations: sumCitations(cases.map((c) => c.score.supporting_citations)),
    contradicting_citations: sumCitations(cases.map((c) => c.score.contradicting_citations)),
  };
}

/** A count of cases together with which cases they were. */
export interface CaseList extends Ratio {
  case_ids: string[];
}

/** Errors that only a completed run can make, so failed runs are left out of `total`. */
export interface MeasuredCaseList extends CaseList {
  /** Relevant cases whose run failed, so the error could not be measured. */
  not_measured: string[];
}

export type FailureCategory = "api" | "refusal" | "schema_output" | "citation_validation" | "other";

export function failureCategory(run: RunRecord): FailureCategory | null {
  if (run.error === null) return null;
  switch (run.error.kind) {
    case "api":
      return "api";
    case "refusal":
      return "refusal";
    case "model_output":
      return "schema_output";
    case "citation":
      return "citation_validation";
    default:
      return "other";
  }
}

const STATUSES: readonly ClaimStatus[] = ["supported", "contradicted", "inconclusive"];
type ConfusionRow = Record<ClaimStatus | "failed", number>;

export interface AggregateMetrics {
  runs: { total: number; completed: number; failed: number; scored: number; unscored: string[] };
  /** Scored cases, with failed runs counted as incorrect. The headline figures. */
  all_runs: AccuracyMetrics;
  /** Scored cases whose run completed. */
  completed_runs: AccuracyMetrics;
  /** Expected status, then actual status. */
  claim_confusion: Record<ClaimStatus, ConfusionRow>;
  false_confirmations: MeasuredCaseList;
  missed_conflicts: MeasuredCaseList;
  missed_escalations: CaseList;
  unnecessary_escalations: MeasuredCaseList;
  escalated_by_failure: CaseList;
  /** Counted over every run, including unscored cases. */
  failures: Record<FailureCategory, CaseList>;
  usage: UsageMetrics;
}

export interface UsageMetrics {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  /** Runs that sent a request but got no usage data back. */
  runs_with_unknown_usage: string[];
  total_duration_ms: number;
  median_case_duration_ms: number | null;
  max_case_duration_ms: number | null;
  cost: {
    /** Sum of the known costs. */
    known_usd: number;
    runs_with_unknown_cost: string[];
  };
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** True when a request may have been sent but no usage came back. */
function usageUnknown(run: RunRecord): boolean {
  return run.api === null && (run.error?.kind === "api" || run.error?.kind === "internal");
}

export function runCost(run: RunRecord): CostEstimate {
  if (run.api) return estimateCost(run.api.model_responded, run.api.usage);
  return usageUnknown(run)
    ? { usd: null, unknown_reason: "The request returned no usage data." }
    : { usd: 0, unknown_reason: null };
}

function summarizeUsage(cases: readonly EvaluatedCase[]): UsageMetrics {
  const tokens = (field: keyof NonNullable<RunRecord["api"]>["usage"]) =>
    cases.reduce((n, c) => n + (c.run.api?.usage[field] ?? 0), 0);
  const durations = cases.map((c) => c.run.total_duration_ms);
  const costs = cases.map((c) => ({ case_id: c.case_id, usd: runCost(c.run).usd }));
  return {
    input_tokens: tokens("input_tokens"),
    output_tokens: tokens("output_tokens"),
    cache_creation_input_tokens: tokens("cache_creation_input_tokens"),
    cache_read_input_tokens: tokens("cache_read_input_tokens"),
    runs_with_unknown_usage: cases.filter((c) => usageUnknown(c.run)).map((c) => c.case_id),
    total_duration_ms: durations.reduce((a, b) => a + b, 0),
    median_case_duration_ms: median(durations),
    max_case_duration_ms: durations.length === 0 ? null : Math.max(...durations),
    cost: {
      known_usd: costs.reduce((n, c) => n + (c.usd ?? 0), 0),
      runs_with_unknown_cost: costs.filter((c) => c.usd === null).map((c) => c.case_id),
    },
  };
}

export function aggregate(cases: readonly EvaluatedCase[]): AggregateMetrics {
  const scored: ScoredCase[] = cases.flatMap(({ case_id, key, run }) => {
    if (key.status !== "valid") return [];
    const actual = actualValues(run);
    return [{ case_id, key: key.key, actual, score: scoreCase(key.key, actual) }];
  });
  const completed = scored.filter((c) => c.actual !== null);

  const list = (matching: { case_id: string }[], total: number): CaseList => ({
    ...ratio(matching.length, total),
    case_ids: matching.map((c) => c.case_id),
  });
  const measuredList = (relevant: ScoredCase[], isError: (score: CaseScore) => boolean) => {
    const measured = relevant.filter((c) => c.actual !== null);
    return {
      ...list(measured.filter((c) => isError(c.score)), measured.length),
      not_measured: relevant.filter((c) => c.actual === null).map((c) => c.case_id),
    };
  };
  const failuresOf = (category: FailureCategory) =>
    list(cases.filter((c) => failureCategory(c.run) === category), cases.length);

  const confusion = Object.fromEntries(
    STATUSES.map((s) => [s, { supported: 0, contradicted: 0, inconclusive: 0, failed: 0 }]),
  ) as Record<ClaimStatus, ConfusionRow>;
  for (const c of scored) confusion[c.key.claim_status][c.actual?.claim_status ?? "failed"] += 1;

  const reviewExpected = scored.filter((c) => c.key.human_review_required).length;
  const failedCount = cases.filter((c) => c.run.status === "failed").length;

  return {
    runs: {
      total: cases.length,
      completed: cases.length - failedCount,
      failed: failedCount,
      scored: scored.length,
      unscored: cases.filter((c) => c.key.status !== "valid").map((c) => c.case_id),
    },
    all_runs: accuracy(scored),
    completed_runs: accuracy(completed),
    claim_confusion: confusion,
    false_confirmations: measuredList(
      scored.filter((c) => c.key.claim_status !== "supported"),
      (score) => score.false_confirmation,
    ),
    missed_conflicts: measuredList(
      scored.filter((c) => c.key.material_conflict),
      (score) => score.missed_conflict,
    ),
    missed_escalations: list(scored.filter((c) => c.score.missed_escalation), reviewExpected),
    unnecessary_escalations: measuredList(
      scored.filter((c) => !c.key.human_review_required),
      (score) => score.unnecessary_escalation,
    ),
    escalated_by_failure: list(scored.filter((c) => c.actual === null), scored.length),
    failures: {
      api: failuresOf("api"),
      refusal: failuresOf("refusal"),
      schema_output: failuresOf("schema_output"),
      citation_validation: failuresOf("citation_validation"),
      other: failuresOf("other"),
    },
    usage: summarizeUsage(cases),
  };
}
