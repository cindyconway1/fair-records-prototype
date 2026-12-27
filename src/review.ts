import type { ClaimAssessment } from "./schema.js";

export type ReviewTrigger =
  | "inconclusive"
  | "contradicted"
  | "unrecognized_status"
  | "material_conflict"
  | "unresolved_questions"
  | "mixed_evidence";

export interface ReviewDecision {
  required: boolean;
  triggers: ReviewTrigger[];
}

/**
 * Decides deterministically whether a person must review the assessment.
 * The model never makes this decision. (A failed citation check also
 * requires review, but that run fails before this function is called.)
 *
 * Fails closed: only a "supported" assessment with no other warning sign
 * skips review. A status this code does not recognize requires review.
 */
export function decideHumanReview(assessment: ClaimAssessment): ReviewDecision {
  const triggers: ReviewTrigger[] = [];

  const status = assessment.claim_status;
  switch (status) {
    case "supported":
      break;
    case "inconclusive":
      triggers.push("inconclusive");
      break;
    case "contradicted":
      triggers.push("contradicted");
      break;
    default: {
      // Compile-time check: adding a status to the schema without a rule
      // here is a type error. At run time, an unknown status requires review.
      const unhandled: never = status;
      void unhandled;
      triggers.push("unrecognized_status");
    }
  }

  if (assessment.material_conflict) triggers.push("material_conflict");
  if (assessment.unresolved_questions.length > 0) triggers.push("unresolved_questions");

  // Evidence cited against the conclusion requires review even when the model
  // does not flag it as a material conflict.
  const mixed =
    (status === "supported" && assessment.contradicting_record_ids.length > 0) ||
    (status === "contradicted" && assessment.supporting_record_ids.length > 0);
  if (mixed) triggers.push("mixed_evidence");

  return { required: triggers.length > 0, triggers };
}
