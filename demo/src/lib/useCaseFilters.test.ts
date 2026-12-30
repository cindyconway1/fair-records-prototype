import { afterEach, beforeEach, expect, it } from "vitest";
import { type EffectScope, effectScope, nextTick, ref, shallowRef } from "vue";
import { makeSaved } from "./testing";
import type { ClaimStatus, EvaluationRun } from "./types";
import { useCaseFilters } from "./useCaseFilters";

const cases = ["A", "B", "C", "D"].map((case_id) => ({ case_id, draft_statement: "", records: [] }));

function makeRun(results: Record<string, [ClaimStatus, boolean]>): EvaluationRun {
  const saved = Object.entries(results).map(
    ([id, [claim_status, human_action_required]]) =>
      [id, makeSaved({ claim_status }, { human_action_required })] as const,
  );
  return { number: 1, startedAt: "", promptVersion: "v1", resultsByCase: new Map(saved) };
}
const run = makeRun({
  A: ["supported", false],
  B: ["supported", true],
  C: ["contradicted", true],
  D: ["inconclusive", true],
});

let scope: EffectScope;
beforeEach(() => (scope = effectScope()));
afterEach(() => scope.stop());

function start(id = "A") {
  const caseId = ref(id);
  const selectedRun = shallowRef(run);
  const filters = scope.run(() => useCaseFilters(cases, caseId, selectedRun))!;
  return { caseId, selectedRun, ...filters, ids: () => filters.filteredCases.value.map((c) => c.case_id) };
}

it("shows every case when no filter is on", () => {
  expect(start().ids()).toEqual(["A", "B", "C", "D"]);
});

it("combines both filters, and counts cases without applying anything", () => {
  const f = start();
  expect(f.countCases({ outcome: "supported", review: null })).toBe(2);
  expect(f.countCases({ outcome: "contradicted", review: "not-required" })).toBe(0);
  expect(f.ids()).toHaveLength(4);

  f.applyFilters({ outcome: "supported", review: "required" });
  expect(f.ids()).toEqual(["B"]);
});

it("moves to the first match only when the current case does not fit", () => {
  const f = start("C");
  f.applyFilters({ outcome: null, review: "required" });
  expect(f.caseId.value).toBe("C");
  f.applyFilters({ outcome: null, review: "not-required" });
  expect(f.caseId.value).toBe("A");
});

it("keeps the case on a run change, and clears only the filter it no longer fits", async () => {
  const f = start("B");
  f.applyFilters({ outcome: "supported", review: "required" });
  f.selectedRun.value = makeRun({ B: ["supported", false] });
  await nextTick();
  expect(f.caseId.value).toBe("B");
  expect(f.filters.value).toEqual({ outcome: "supported", review: null });
});

it("clears both filters when the new run did not include the case", async () => {
  const f = start("B");
  f.applyFilters({ outcome: "supported", review: "required" });
  f.selectedRun.value = makeRun({ A: ["supported", false] });
  await nextTick();
  expect(f.caseId.value).toBe("B");
  expect(f.filters.value).toEqual({ outcome: null, review: null });
});
