import { describe, expect, it } from "vitest";
import { CaseSchema } from "../src/case.js";
import { ClaimAssessmentSchema } from "../src/schema.js";
import { assessment } from "./helpers.js";

describe("ClaimAssessmentSchema", () => {
  it("accepts a valid assessment", () => {
    expect(ClaimAssessmentSchema.safeParse(assessment()).success).toBe(true);
  });

  it("rejects extra keys, such as a model-supplied review decision", () => {
    const result = ClaimAssessmentSchema.safeParse({
      ...assessment(),
      review_rules_triggered: false,
    });
    expect(result.success).toBe(false);
  });

  it("rejects an unknown claim status", () => {
    expect(ClaimAssessmentSchema.safeParse({ ...assessment(), claim_status: "likely" }).success).toBe(
      false,
    );
  });

  it("rejects a missing field", () => {
    const { reasoning: _omitted, ...withoutReasoning } = assessment();
    expect(ClaimAssessmentSchema.safeParse(withoutReasoning).success).toBe(false);
  });

  it("rejects wrong types", () => {
    expect(
      ClaimAssessmentSchema.safeParse({ ...assessment(), material_conflict: "no" }).success,
    ).toBe(false);
    expect(
      ClaimAssessmentSchema.safeParse({ ...assessment(), supporting_record_ids: "R-1" }).success,
    ).toBe(false);
  });
});

describe("CaseSchema", () => {
  const validCase = {
    case_id: "S01-V01",
    draft_statement: "The parent failed to confirm the visit.",
    records: [
      { record_id: "R-1", type: "Visit agreement", datetime: "2026-09-03T09:00:00", source: "Caseworker", text: "..." },
      { record_id: "R-2", type: "Attendance note", datetime: "2026-09-10T16:10:00", source: "Supervisor", text: "..." },
    ],
  };

  it("accepts a valid case", () => {
    expect(CaseSchema.safeParse(validCase).success).toBe(true);
  });

  it("rejects extra top-level keys, so an answer key can't reach the model", () => {
    expect(CaseSchema.safeParse({ ...validCase, expected_status: "supported" }).success).toBe(false);
  });

  it("rejects extra keys on a record", () => {
    const records = [{ ...validCase.records[0], note: "x" }, validCase.records[1]];
    expect(CaseSchema.safeParse({ ...validCase, records }).success).toBe(false);
  });

  it("rejects duplicate record IDs", () => {
    const records = [validCase.records[0], { ...validCase.records[1], record_id: "R-1" }];
    expect(CaseSchema.safeParse({ ...validCase, records }).success).toBe(false);
  });

  it("rejects a case with no records", () => {
    expect(CaseSchema.safeParse({ ...validCase, records: [] }).success).toBe(false);
  });
});
