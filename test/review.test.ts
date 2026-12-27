import { describe, expect, it } from "vitest";
import { decideHumanReview } from "../src/review.js";
import { assessment } from "./helpers.js";

describe("decideHumanReview", () => {
  it("does not require review for a clean supported assessment", () => {
    expect(decideHumanReview(assessment())).toEqual({ required: false, triggers: [] });
  });

  it("fails closed: an unrecognized status requires review", () => {
    // Not reachable through the API (schema enforcement + Zod), but the rules
    // must not treat an unknown status as clean.
    const unknown = assessment({ claim_status: "partially_supported" as never });
    expect(decideHumanReview(unknown)).toEqual({ required: true, triggers: ["unrecognized_status"] });
  });

  it("requires review when the assessment is inconclusive", () => {
    const decision = decideHumanReview(
      assessment({ claim_status: "inconclusive", supporting_record_ids: [] }),
    );
    expect(decision).toEqual({ required: true, triggers: ["inconclusive"] });
  });

  it("requires review when the statement is contradicted", () => {
    const decision = decideHumanReview(
      assessment({
        claim_status: "contradicted",
        supporting_record_ids: [],
        contradicting_record_ids: ["R-2"],
      }),
    );
    expect(decision).toEqual({ required: true, triggers: ["contradicted"] });
  });

  it("requires review when records materially conflict, even if supported", () => {
    expect(decideHumanReview(assessment({ material_conflict: true }))).toEqual({
      required: true,
      triggers: ["material_conflict"],
    });
  });

  it("requires review when material questions remain, even if supported", () => {
    expect(
      decideHumanReview(assessment({ unresolved_questions: ["Was the text message delivered?"] })),
    ).toEqual({ required: true, triggers: ["unresolved_questions"] });
  });

  it("requires review when a supported assessment also cites contradicting records", () => {
    const decision = decideHumanReview(
      assessment({ supporting_record_ids: ["R-1"], contradicting_record_ids: ["R-2"] }),
    );
    expect(decision).toEqual({ required: true, triggers: ["mixed_evidence"] });
  });

  it("flags mixed evidence on a contradicted assessment that also cites supporting records", () => {
    const decision = decideHumanReview(
      assessment({
        claim_status: "contradicted",
        supporting_record_ids: ["R-1"],
        contradicting_record_ids: ["R-2"],
      }),
    );
    expect(decision.triggers).toEqual(["contradicted", "mixed_evidence"]);
  });

  it("does not add mixed_evidence to an inconclusive assessment", () => {
    const decision = decideHumanReview(
      assessment({
        claim_status: "inconclusive",
        supporting_record_ids: ["R-1"],
        contradicting_record_ids: ["R-2"],
      }),
    );
    expect(decision.triggers).toEqual(["inconclusive"]);
  });

  it("reports every rule that applies", () => {
    const decision = decideHumanReview(
      assessment({
        claim_status: "inconclusive",
        material_conflict: true,
        unresolved_questions: ["Which log is correct?"],
      }),
    );
    expect(decision.triggers).toEqual(["inconclusive", "material_conflict", "unresolved_questions"]);
  });

  it("does not escalate a clean supported missed-visit statement automatically", () => {
    const decision = decideHumanReview(
      assessment({ reasoning: "Records show the parent missed the visit and did not call." }),
    );
    expect(decision.required).toBe(false);
  });
});
