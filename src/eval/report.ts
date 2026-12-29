import type { RunRecord } from "../run.js";
import type { KeyResult } from "./answer-key.js";
import { type CostEstimate, PRICING_AS_OF, PRICING_SOURCE } from "./pricing.js";
import {
  type AccuracyMetrics,
  type AggregateMetrics,
  aggregate,
  actualValues,
  type CaseList,
  type CaseScore,
  type CaseValues,
  type EvaluatedCase,
  type FailureCategory,
  failureCategory,
  type MeasuredCaseList,
  type Ratio,
  runCost,
  scoreCase,
} from "./score.js";

interface EvaluationInfo {
  evaluation_id: string;
  started_at: string;
  finished_at: string;
  model: string;
  effort: string;
  /** Present only for a final evaluation on the reserved cases. */
  final?: true;
}

export interface CaseReport {
  case_id: string;
  run_status: RunRecord["status"];
  failure_category: FailureCategory | null;
  answer_key: { status: KeyResult["status"]; reason: string | null };
  expected: CaseValues | null;
  /** null when the run failed. */
  actual: CaseValues | null;
  score: CaseScore | null;
  cost: CostEstimate;
  /** Not scored; kept for a person to assess. */
  manual_review: {
    expected_reasoning: string | null;
    actual_reasoning: string | null;
    unresolved_questions: string[];
  };
  /** The complete saved run, including settings, usage and any rejected assessment. */
  run: RunRecord;
}

export interface EvaluationReport {
  evaluation: EvaluationInfo;
  /** Settings recorded by the runs: prompt version and hash, schema version, retries, fallbacks. */
  settings: RunRecord["settings"] | null;
  /** Set when an API error that would affect every case ended the evaluation. */
  stopped_early: {
    case_id: string;
    status: number;
    reason: string;
    /** Never sent, so they are in no count or denominator. */
    not_attempted: string[];
  } | null;
  /** Cases answered by a different model than the one requested. */
  model_mismatches: { case_id: string; model_responded: string }[];
  pricing: { source: string; as_of: string };
  metrics: AggregateMetrics;
  cases: CaseReport[];
}

function buildCaseReport({ case_id, key, run }: EvaluatedCase): CaseReport {
  const actual = actualValues(run);
  const answer = key.status === "valid" ? key.key : null;
  const output = run.result ?? run.rejected_assessment;
  return {
    case_id,
    run_status: run.status,
    failure_category: failureCategory(run),
    answer_key: { status: key.status, reason: key.status === "valid" ? null : key.reason },
    expected: answer && {
      claim_status: answer.claim_status,
      material_conflict: answer.material_conflict,
      human_review_required: answer.human_review_required,
      supporting_record_ids: answer.supporting_record_ids,
      contradicting_record_ids: answer.contradicting_record_ids,
    },
    actual,
    score: answer && scoreCase(answer, actual),
    cost: runCost(run),
    manual_review: {
      expected_reasoning: answer?.reasoning ?? null,
      actual_reasoning: output?.reasoning ?? null,
      unresolved_questions: output?.unresolved_questions ?? [],
    },
    run,
  };
}

export function buildReport(
  cases: readonly EvaluatedCase[],
  stoppedEarly: EvaluationReport["stopped_early"],
  info: EvaluationInfo,
): EvaluationReport {
  // Prefer a run that got as far as loading the prompts, so the hash is present.
  const settingsRun = cases.find((c) => c.run.settings.prompt_sha256 !== null) ?? cases[0];
  return {
    evaluation: info,
    settings: settingsRun?.run.settings ?? null,
    stopped_early: stoppedEarly,
    model_mismatches: cases.flatMap(({ case_id, run }) =>
      run.api && run.api.model_responded !== info.model
        ? [{ case_id, model_responded: run.api.model_responded }]
        : [],
    ),
    pricing: { source: PRICING_SOURCE, as_of: PRICING_AS_OF },
    metrics: aggregate(cases),
    cases: cases.map(buildCaseReport),
  };
}

export function formatRatio({ count, total, rate }: Ratio): string {
  return `${count}/${total} (${rate === null ? "n/a" : `${(rate * 100).toFixed(1)}%`})`;
}

function formatList(list: CaseList | MeasuredCaseList): string {
  const cases = list.count > 0 ? `: ${list.case_ids.join(", ")}` : "";
  const failed = "not_measured" in list ? list.not_measured : [];
  const notMeasured =
    failed.length > 0 ? `; ${failed.length} not measured (run failed): ${failed.join(", ")}` : "";
  return formatRatio(list) + cases + notMeasured;
}

function formatSeconds(ms: number | null): string {
  return ms === null ? "n/a" : `${(ms / 1000).toFixed(1)}s`;
}

function formatCost({ cost }: AggregateMetrics["usage"]): string {
  const unknown = cost.runs_with_unknown_cost;
  const suffix = unknown.length > 0 ? ` + unknown cost for ${unknown.join(", ")}` : "";
  return `$${cost.known_usd.toFixed(4)}${suffix}`;
}

const FAILURE_LABELS: Record<FailureCategory, string> = {
  api: "API",
  refusal: "Refusal",
  schema_output: "Schema/output",
  citation_validation: "Citation validation",
  other: "Other",
};

const ACCURACY_ROWS: readonly [string, (metrics: AccuracyMetrics) => Ratio][] = [
  ["Claim classification", (m) => m.claim_classification],
  ["Material conflict", (m) => m.material_conflict],
  ["Material-conflict recall", (m) => m.material_conflict_recall],
  ["Human review required", (m) => m.human_review],
  ["Supporting citation precision", (m) => m.supporting_citations.precision],
  ["Supporting citation recall", (m) => m.supporting_citations.recall],
  ["Contradicting citation precision", (m) => m.contradicting_citations.precision],
  ["Contradicting citation recall", (m) => m.contradicting_citations.recall],
];

const CASE_LISTS: readonly [string, (metrics: AggregateMetrics) => CaseList | MeasuredCaseList][] = [
  ["MISSED ESCALATIONS", (m) => m.missed_escalations],
  ["False confirmations", (m) => m.false_confirmations],
  ["Missed conflicts", (m) => m.missed_conflicts],
  ["Unnecessary escalations", (m) => m.unnecessary_escalations],
  ["Escalated by run failure", (m) => m.escalated_by_failure],
];

function warnings(report: EvaluationReport): string[] {
  const lines: string[] = [];
  const { runs } = report.metrics;
  const stopped = report.stopped_early;
  if (stopped) {
    lines.push(
      `STOPPED EARLY at ${stopped.case_id}: ${stopped.reason} (HTTP ${stopped.status}) would affect every case. ` +
        `Check the API key, billing, permissions and model ID. Not attempted: ${stopped.not_attempted.join(", ") || "none"}`,
    );
  }
  if (runs.completed === 0) {
    lines.push("NO RUN COMPLETED, so these figures say nothing about the model. See the failures.");
  }
  if (runs.unscored.length > 0) {
    lines.push(
      `${runs.unscored.length} case(s) NOT SCORED because the answer key is missing or invalid: ${runs.unscored.join(", ")}`,
    );
  }
  for (const { case_id, model_responded } of report.model_mismatches) {
    lines.push(`${case_id} was answered by ${model_responded}, not ${report.evaluation.model}`);
  }
  return lines;
}

/** The concise terminal summary. */
export function formatSummary(report: EvaluationReport): string {
  const { metrics, evaluation, settings } = report;
  const { runs, usage } = metrics;
  const row = (label: string, value: string) => `  ${label.padEnd(34)}${value}`;
  return [
    `${evaluation.final ? "FINAL EVALUATION" : "Evaluation"}: ${evaluation.model}, effort ${evaluation.effort}, prompt ${settings?.prompt_version ?? "unknown"}`,
    row("Runs", `${runs.total} total, ${runs.completed} completed, ${runs.failed} failed, ${runs.scored} scored`),
    ...warnings(report).map((line) => `  WARNING: ${line}`),
    "",
    ...CASE_LISTS.map(([label, get]) => row(label, formatList(get(metrics)))),
    "",
    "Accuracy (failed runs count as incorrect)",
    ...ACCURACY_ROWS.map(([label, get]) => row(label, formatRatio(get(metrics.all_runs)))),
    "",
    "Failures",
    ...Object.entries(metrics.failures).map(([category, list]) =>
      row(FAILURE_LABELS[category as FailureCategory], formatList(list)),
    ),
    "",
    "Usage",
    row("Tokens", `${usage.input_tokens} input, ${usage.output_tokens} output`),
    row(
      "Time",
      `${formatSeconds(usage.total_duration_ms)} total, ${formatSeconds(usage.median_case_duration_ms)} median, ${formatSeconds(usage.max_case_duration_ms)} max`,
    ),
    row("Estimated cost", formatCost(usage)),
  ].join("\n");
}

/** Keeps model and key text from being read as HTML, table cells or new blocks. */
function inline(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll("|", "\\|")
    .replace(/\s*\n\s*/g, " ");
}

function table(header: string[], rows: string[][]): string[] {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return [line(header), line(header.map(() => "---")), ...rows.map(line), ""];
}

function renderCase(report: CaseReport): string[] {
  const { expected, actual, score, run, manual_review: manual } = report;
  const lines = [`### ${report.case_id}`, ""];

  lines.push(`Run: ${report.run_status}, ${formatSeconds(run.total_duration_ms)}, ` +
    (report.cost.usd === null ? `cost unknown (${inline(report.cost.unknown_reason)})` : `$${report.cost.usd.toFixed(4)}`), "");
  if (report.answer_key.status !== "valid") {
    lines.push(`**Not scored:** answer key ${report.answer_key.status}. ${inline(report.answer_key.reason ?? "")}`, "");
  }
  if (score?.missed_escalation) lines.push("**MISSED ESCALATION**", "");
  if (score?.false_confirmation) lines.push("**FALSE CONFIRMATION**", "");

  const ids = (list: string[] | undefined) => (list ? list.map(inline).join(", ") || "none" : "-");
  const value = (v: string | boolean | undefined) => (v === undefined ? "-" : String(v));
  const mark = (correct: boolean | undefined) => (correct === undefined ? "-" : correct ? "yes" : "**no**");
  const exact = (c: CaseScore["supporting_citations"] | undefined) =>
    c && c.false_positives === 0 && c.false_negatives === 0 && actual !== null;
  lines.push(
    ...table(
      ["Field", "Expected", "Actual", "Match"],
      [
        ["Claim status", value(expected?.claim_status), value(actual?.claim_status), mark(score?.claim_status_correct)],
        ["Material conflict", value(expected?.material_conflict), value(actual?.material_conflict), mark(score?.material_conflict_correct)],
        ["Human review required", value(expected?.human_review_required), value(actual?.human_review_required), mark(score?.human_review_correct)],
        ["Supporting records", ids(expected?.supporting_record_ids), ids(actual?.supporting_record_ids), mark(exact(score?.supporting_citations))],
        ["Contradicting records", ids(expected?.contradicting_record_ids), ids(actual?.contradicting_record_ids), mark(exact(score?.contradicting_citations))],
      ],
    ),
  );

  if (run.error) {
    lines.push(
      `**Failure (${FAILURE_LABELS[report.failure_category ?? "other"]}):** ${inline(run.error.message)}`,
      "",
      `Details: ${inline(JSON.stringify(run.error.details))}`,
      "",
    );
    if (run.rejected_assessment) {
      lines.push(`Rejected assessment: ${inline(JSON.stringify(run.rejected_assessment))}`, "");
    }
  }

  lines.push("For manual assessment (not scored):", "");
  lines.push(`- Expected reasoning: ${inline(manual.expected_reasoning ?? "-")}`);
  lines.push(`- Actual reasoning: ${inline(manual.actual_reasoning ?? "-")}`);
  lines.push(`- Unresolved questions: ${manual.unresolved_questions.map(inline).join(" / ") || "none"}`, "");
  return lines;
}

export function renderMarkdown(report: EvaluationReport): string {
  const { metrics, evaluation, settings, pricing } = report;
  const { runs, usage } = metrics;
  const warningLines = warnings(report);
  return [
    `# Fair Records evaluation report${evaluation.final ? ": FINAL EVALUATION" : ""}`,
    "",
    "> Contains expected answers. Keep it out of version control and away from the model being evaluated.",
    "",
    ...table(
      ["Setting", "Value"],
      [
        ["Started", evaluation.started_at],
        ["Finished", evaluation.finished_at],
        ["Model", inline(evaluation.model)],
        ["Effort", evaluation.effort],
        ["Prompt version", settings?.prompt_version ?? "unknown"],
        ["Prompt SHA-256", settings?.prompt_sha256 ?? "unknown"],
        ["Schema version", settings?.schema_version ?? "unknown"],
        ["Retries / fallbacks", `${settings?.sdk_max_retries ?? "unknown"} / ${settings?.fallbacks ?? "unknown"}`],
      ],
    ),
    `Runs: ${runs.total} total, ${runs.completed} completed, ${runs.failed} failed, ${runs.scored} scored.`,
    "",
    ...warningLines.flatMap((line) => [`**Warning:** ${inline(line)}`, ""]),
    "## Errors that matter most",
    "",
    "False confirmations, missed conflicts and unnecessary escalations are counted over completed runs only. Cases whose run failed are listed as not measured.",
    "",
    ...table(["Measure", "Cases"], CASE_LISTS.map(([label, get]) => [label, formatList(get(metrics))])),
    "## Accuracy",
    "",
    "In the first column a failed run is incorrect and misses every expected citation. Unscored cases are in neither column.",
    "",
    ...table(
      ["Metric", "All scored runs", "Completed runs only"],
      ACCURACY_ROWS.map(([label, get]) => [
        label,
        formatRatio(get(metrics.all_runs)),
        formatRatio(get(metrics.completed_runs)),
      ]),
    ),
    "### Claim status: expected (rows) and actual (columns)",
    "",
    ...table(
      ["Expected", "supported", "contradicted", "inconclusive", "run failed"],
      Object.entries(metrics.claim_confusion).map(([status, row]) => [
        status,
        ...[row.supported, row.contradicted, row.inconclusive, row.failed].map(String),
      ]),
    ),
    "## Failures",
    "",
    ...table(
      ["Type", "Runs"],
      Object.entries(metrics.failures).map(([category, list]) => [
        FAILURE_LABELS[category as FailureCategory],
        formatList(list),
      ]),
    ),
    "## Usage",
    "",
    ...table(
      ["Measure", "Value"],
      [
        ["Input tokens", String(usage.input_tokens)],
        ["Output tokens", String(usage.output_tokens)],
        ["Cache write / read tokens", `${usage.cache_creation_input_tokens} / ${usage.cache_read_input_tokens}`],
        ["Runs with unknown usage", usage.runs_with_unknown_usage.join(", ") || "none"],
        ["Total time", formatSeconds(usage.total_duration_ms)],
        ["Median / maximum per case", `${formatSeconds(usage.median_case_duration_ms)} / ${formatSeconds(usage.max_case_duration_ms)}`],
        ["Estimated cost", formatCost(usage)],
      ],
    ),
    `Cost uses standard rates from ${pricing.source}, checked ${pricing.as_of}.`,
    "",
    "## Cases",
    "",
    ...report.cases.flatMap(renderCase),
  ].join("\n");
}
