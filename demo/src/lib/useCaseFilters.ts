import { computed, type Ref, ref, watch } from "vue";
import { STATUS } from "./format";
import type { ClaimStatus, EvaluationRun, FilterOption, ReviewFilter, SavedResult, SyntheticCase } from "./types";

const reviewOf = (saved: SavedResult): ReviewFilter => (saved.human_action_required ? "required" : "not-required");

/** Filters the cases by their results in the selected run. A case must match every filter that is on. */
export function useCaseFilters(cases: SyntheticCase[], caseId: Ref<string>, run: Readonly<Ref<EvaluationRun>>) {
  const outcome = ref<ClaimStatus | null>(null);
  const review = ref<ReviewFilter | null>(null);

  function matches(id: string, byOutcome: ClaimStatus | null, byReview: ReviewFilter | null): boolean {
    if (byOutcome === null && byReview === null) return true;
    const saved = run.value.resultsByCase.get(id);
    return (
      saved !== undefined &&
      (byOutcome === null || saved.result.claim_status === byOutcome) &&
      (byReview === null || reviewOf(saved) === byReview)
    );
  }
  const count = (byOutcome: ClaimStatus | null, byReview: ReviewFilter | null) =>
    cases.filter((c) => matches(c.case_id, byOutcome, byReview)).length;

  const filteredCases = computed(() => cases.filter((c) => matches(c.case_id, outcome.value, review.value)));

  // Each count allows for the other filter, so it is what a click would show.
  const outcomeOptions = computed<FilterOption<ClaimStatus>[]>(() =>
    (["supported", "contradicted", "inconclusive"] as const).map((value) => ({
      value,
      label: STATUS[value].label,
      count: count(value, review.value),
      activeClass: `status-${value}`,
    })),
  );
  const reviewOptions = computed<FilterOption<ReviewFilter>[]>(() => [
    { value: "required", label: "Required", count: count(outcome.value, "required"), activeClass: "review-required" },
    {
      value: "not-required",
      label: "Not required",
      count: count(outcome.value, "not-required"),
      activeClass: "status-inconclusive",
    },
  ]);

  function moveToMatch() {
    const first = filteredCases.value[0];
    if (first && !matches(caseId.value, outcome.value, review.value)) caseId.value = first.case_id;
  }
  function setOutcome(next: ClaimStatus | null) {
    outcome.value = next;
    moveToMatch();
  }
  function setReview(next: ReviewFilter | null) {
    review.value = next;
    moveToMatch();
  }

  // Changing the run keeps the case. A filter that the case no longer fits is cleared instead.
  watch([caseId, run], () => {
    if (!matches(caseId.value, outcome.value, null)) outcome.value = null;
    if (!matches(caseId.value, null, review.value)) review.value = null;
  });

  return { outcome, review, filteredCases, outcomeOptions, reviewOptions, setOutcome, setReview };
}
