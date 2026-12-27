import type { ClaimAssessment } from "./schema.js";

export type CitationCheck =
  | { valid: true }
  | { valid: false; invalid_record_ids: string[]; problems: string[] };

/**
 * Checks the model's citations against the case.
 *
 * Fails when a cited record ID does not exist in the case, when a supported
 * assessment cites no supporting record, or when a contradicted assessment
 * cites no contradicting record. A record may appear in both lists, because
 * different facts in one record can point in different directions.
 */
export function checkCitations(
  assessment: ClaimAssessment,
  caseRecordIds: ReadonlySet<string>,
): CitationCheck {
  const cited = [...assessment.supporting_record_ids, ...assessment.contradicting_record_ids];
  const invalid = [...new Set(cited.filter((id) => !caseRecordIds.has(id)))];
  const problems: string[] = [];

  if (invalid.length > 0) {
    problems.push(`Cited record IDs not found in the case: ${invalid.join(", ")}`);
  }
  if (assessment.claim_status === "supported" && assessment.supporting_record_ids.length === 0) {
    problems.push("A supported assessment must cite at least one supporting record.");
  }
  if (
    assessment.claim_status === "contradicted" &&
    assessment.contradicting_record_ids.length === 0
  ) {
    problems.push("A contradicted assessment must cite at least one contradicting record.");
  }

  return problems.length === 0
    ? { valid: true }
    : { valid: false, invalid_record_ids: invalid, problems };
}
