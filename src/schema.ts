import { z } from "zod";

/**
 * The structured response the model must return (schema version v1).
 * Field descriptions are sent to the model as part of the JSON schema.
 * Extra keys are rejected.
 */
export const ClaimAssessmentSchema = z.strictObject({
  claim_status: z
    .enum(["supported", "contradicted", "inconclusive"])
    .describe("Whether the source records support, contradict, or cannot settle the draft statement."),
  material_conflict: z
    .boolean()
    .describe("True if source records conflict in a way that matters to the conclusion."),
  supporting_record_ids: z
    .array(z.string())
    .describe("record_id values of records that support the statement."),
  contradicting_record_ids: z
    .array(z.string())
    .describe("record_id values of records that contradict the statement."),
  reasoning: z.string().describe("Concise, evidence-based explanation of the conclusion."),
  unresolved_questions: z
    .array(z.string())
    .describe(
      "Only questions whose answers could materially change the conclusion. Empty if there are none.",
    ),
});

export type ClaimAssessment = z.infer<typeof ClaimAssessmentSchema>;

/** Application-generated result. */
export interface ReviewResult extends ClaimAssessment {
  case_id: string;
  /** True when the deterministic review rules require a person to review this assessment. */
  review_rules_triggered: boolean;
}
