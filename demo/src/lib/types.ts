export interface SourceRecord {
  record_id: string;
  type: string;
  /** Local time without a zone, such as 2026-10-12T10:24:00. Empty when unknown. */
  datetime: string;
  source: string;
  text: string;
}

export interface SyntheticCase {
  case_id: string;
  draft_statement: string;
  records: SourceRecord[];
}

export type ClaimStatus = "supported" | "contradicted" | "inconclusive";

/** The parts of a sanitized result file that the demo shows. */
export interface SavedResult {
  started_at: string;
  input: { case_id: string };
  settings: { model: string; effort: string; prompt_version: string };
  result: {
    claim_status: ClaimStatus;
    material_conflict: boolean;
    supporting_record_ids: string[];
    contradicting_record_ids: string[];
    reasoning: string;
    unresolved_questions: string[];
  };
  human_review_triggers: string[];
  human_action_required: boolean;
}

export interface EvaluationRun {
  /** 1 for the earliest run, matching the numbering in docs/evaluation-log.md. */
  number: number;
  startedAt: string;
  promptVersion: string;
  resultsByCase: ReadonlyMap<string, SavedResult>;
}

export type CitationSide = "supporting" | "contradicting";

/** Which source records to list. "background" means the AI did not cite the record. */
export type RecordFilter = "cited" | "supports" | "contradicts" | "background" | "all";

export type ReviewFilter = "required" | "not-required";

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  /** How many cases the option would show. */
  count: number;
  /** Class that tints the button while it is selected. */
  activeClass: string;
}
