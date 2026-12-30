import { computed, type Ref, ref, watch } from "vue";
import { type CaseFilters, type EvaluationRun, NO_FILTERS, type SyntheticCase } from "./types";

/** Filters the cases by their results in the selected run. A case must match every filter that is on. */
export function useCaseFilters(cases: SyntheticCase[], caseId: Ref<string>, run: Readonly<Ref<EvaluationRun>>) {
  const filters = ref<CaseFilters>(NO_FILTERS);

  function matches(id: string, { outcome, review }: CaseFilters): boolean {
    if (outcome === null && review === null) return true;
    const saved = run.value.resultsByCase.get(id);
    return (
      saved !== undefined &&
      (outcome === null || saved.result.claim_status === outcome) &&
      (review === null || saved.human_action_required === (review === "required"))
    );
  }
  const casesMatching = (wanted: CaseFilters) => cases.filter((c) => matches(c.case_id, wanted));

  const filteredCases = computed(() => casesMatching(filters.value));
  const countCases = (wanted: CaseFilters) => casesMatching(wanted).length;

  function applyFilters(next: CaseFilters) {
    filters.value = next;
    const first = filteredCases.value[0];
    if (first && !matches(caseId.value, next)) caseId.value = first.case_id;
  }

  // Changing the run keeps the case. A filter that the case no longer fits is cleared instead.
  watch([caseId, run], () => {
    const { outcome, review } = filters.value;
    filters.value = {
      outcome: matches(caseId.value, { outcome, review: null }) ? outcome : null,
      review: matches(caseId.value, { outcome: null, review }) ? review : null,
    };
  });

  return { filters, filteredCases, countCases, applyFilters };
}
