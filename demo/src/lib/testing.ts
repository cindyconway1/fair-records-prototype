import type { SavedResult, SourceRecord } from "./types";

/** Builders for unit tests. */
export function makeSaved(
  result: Partial<SavedResult["result"]> = {},
  rest: Partial<Omit<SavedResult, "result">> = {},
): SavedResult {
  return {
    started_at: "2026-12-29T16:51:30.126Z",
    input: { case_id: "S01-V01" },
    settings: { model: "claude-sonnet-5-6", effort: "medium", prompt_version: "v2" },
    result: {
      claim_status: "supported",
      material_conflict: false,
      supporting_record_ids: [],
      contradicting_record_ids: [],
      reasoning: "",
      unresolved_questions: [],
      ...result,
    },
    human_review_triggers: [],
    human_action_required: false,
    ...rest,
  };
}

export function makeRecord(record_id: string, rest: Partial<SourceRecord> = {}): SourceRecord {
  return { record_id, type: `Type ${record_id}`, datetime: "", source: "", text: "", ...rest };
}
