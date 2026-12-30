import { onScopeDispose, ref, watch } from "vue";
import { cases, defaultRun, runs } from "./data";

const DEFAULT_CASE = "S03-V03";

function readHash() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const caseId = params.get("case");
  const run = Number(params.get("run"));
  return {
    caseId: cases.some((c) => c.case_id === caseId) ? caseId! : DEFAULT_CASE,
    runNumber: runs.some((r) => r.number === run) ? run : defaultRun.number,
  };
}

/** The selected case and run. Both are kept in the URL, so a view can be bookmarked or shared. */
export function useSelection() {
  const initial = readHash();
  const caseId = ref(initial.caseId);
  const runNumber = ref(initial.runNumber);

  watch([caseId, runNumber], () => {
    window.history.replaceState(null, "", `#case=${caseId.value}&run=${runNumber.value}`);
  });

  const onHashChange = () => {
    const next = readHash();
    caseId.value = next.caseId;
    runNumber.value = next.runNumber;
  };
  window.addEventListener("hashchange", onHashChange);
  onScopeDispose(() => window.removeEventListener("hashchange", onHashChange));

  return { caseId, runNumber };
}
