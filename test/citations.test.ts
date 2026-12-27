import { describe, expect, it } from "vitest";
import { checkCitations } from "../src/citations.js";
import { assessment } from "./helpers.js";

const caseIds = new Set(["R-1", "R-2", "R-3"]);

describe("checkCitations", () => {
  it("accepts citations that all exist in the case", () => {
    expect(checkCitations(assessment(), caseIds)).toEqual({ valid: true });
  });

  it("fails and lists record IDs that are not in the case, once each", () => {
    const result = checkCitations(
      assessment({
        supporting_record_ids: ["R-1", "R-999"],
        contradicting_record_ids: ["R-999", "R-404"],
      }),
      caseIds,
    );
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.invalid_record_ids).toEqual(["R-999", "R-404"]);
  });

  it("fails a supported assessment with no supporting citations", () => {
    const result = checkCitations(assessment({ supporting_record_ids: [] }), caseIds);
    expect(result).toMatchObject({ valid: false, invalid_record_ids: [] });
  });

  it("fails a contradicted assessment with no contradicting citations", () => {
    const result = checkCitations(
      assessment({ claim_status: "contradicted", supporting_record_ids: ["R-1"] }),
      caseIds,
    );
    expect(result).toMatchObject({ valid: false, invalid_record_ids: [] });
  });

  it("allows the same record to support and contradict", () => {
    const result = checkCitations(
      assessment({ supporting_record_ids: ["R-2"], contradicting_record_ids: ["R-2"] }),
      caseIds,
    );
    expect(result).toEqual({ valid: true });
  });

  it("allows an inconclusive assessment with no citations", () => {
    const result = checkCitations(
      assessment({ claim_status: "inconclusive", supporting_record_ids: [] }),
      caseIds,
    );
    expect(result).toEqual({ valid: true });
  });

  it("matches record IDs exactly, including case", () => {
    const result = checkCitations(assessment({ supporting_record_ids: ["r-1"] }), caseIds);
    expect(result).toMatchObject({ valid: false, invalid_record_ids: ["r-1"] });
  });
});
