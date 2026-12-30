<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AppHeader from "./components/AppHeader.vue";
import AssessmentPanel from "./components/AssessmentPanel.vue";
import CasePicker from "./components/CasePicker.vue";
import FilterButtons from "./components/FilterButtons.vue";
import RecordList from "./components/RecordList.vue";
import RunPicker from "./components/RunPicker.vue";
import VerdictLine from "./components/VerdictLine.vue";
import { cases, defaultRun, runs } from "./lib/data";
import { formatRunDate, sortByTime } from "./lib/format";
import type { RecordFilter } from "./lib/types";
import { useCaseFilters } from "./lib/useCaseFilters";
import { useSelection } from "./lib/useSelection";

const { caseId, runNumber } = useSelection();

const currentCase = computed(() => cases.find((c) => c.case_id === caseId.value)!);
const records = computed(() => sortByTime(currentCase.value.records));
const currentRun = computed(() => runs.find((r) => r.number === runNumber.value)!);
const saved = computed(() => currentRun.value.resultsByCase.get(caseId.value));

const { outcome, review, filteredCases, outcomeOptions, reviewOptions, setOutcome, setReview } = useCaseFilters(
  cases,
  caseId,
  currentRun,
);

const recordFilter = ref<RecordFilter>("cited");
const highlightedId = ref<string | null>(null);
watch(caseId, () => (recordFilter.value = "cited"));
watch([caseId, runNumber], () => (highlightedId.value = null));

async function showRecord(recordId: string) {
  // The filter may be hiding the record.
  if (!document.getElementById(`record-${recordId}`)) recordFilter.value = "all";
  highlightedId.value = recordId;
  await nextTick();
  const element = document.getElementById(`record-${recordId}`);
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // Focus moves too, so keyboard and screen reader users arrive at the record.
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
}
</script>

<template>
  <AppHeader />

  <main class="container">
    <div class="columns">
      <FilterButtons
        :label="`Filter cases by outcome in Run ${runNumber}`"
        :options="outcomeOptions"
        :model-value="outcome"
        @update:model-value="setOutcome"
      />
      <FilterButtons
        :label="`Filter cases by human review in Run ${runNumber}`"
        :options="reviewOptions"
        :model-value="review"
        @update:model-value="setReview"
      />
      <CasePicker v-model="caseId" :cases="filteredCases" />
      <RunPicker v-model="runNumber" :runs="runs" :case-id="caseId" />
    </div>

    <section aria-labelledby="claim-title">
      <h2 id="claim-title" class="claim-title">Claim from draft report</h2>
      <p class="claim">“{{ currentCase.draft_statement }}”</p>
      <VerdictLine v-if="saved" :saved="saved" />
    </section>

    <div class="columns">
      <RecordList
        v-model:filter="recordFilter"
        :records="records"
        :supporting-ids="saved?.result.supporting_record_ids ?? []"
        :contradicting-ids="saved?.result.contradicting_record_ids ?? []"
        :highlighted-id="highlightedId"
      />

      <section class="assessment" aria-labelledby="assessment-title">
        <h2 id="assessment-title">AI assessment</h2>
        <!-- Keyed by case only, so expanded reasoning stays open while comparing runs. -->
        <AssessmentPanel v-if="saved" :key="caseId" :saved="saved" :records="records" @select="showRecord" />
        <div v-else class="empty" data-test="no-result">
          <p>Run {{ runNumber }} did not include this case, which was added later.</p>
          <button type="button" class="button" @click="runNumber = defaultRun.number">
            Show Run {{ defaultRun.number }}
          </button>
        </div>
      </section>
    </div>
  </main>

  <footer class="container footer muted">
    Saved AI results, not live responses<template v-if="saved"
      >: {{ saved.settings.model }}, prompt {{ saved.settings.prompt_version }},
      {{ formatRunDate(saved.started_at) }}</template
    >. All people and records are fictional.
  </footer>
</template>

<style scoped>
main {
  display: grid;
  gap: 28px;
  padding-block: 20px 48px;
}

.claim-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.claim {
  margin-block: 8px 24px;
  font-family: var(--serif);
  font-size: 36px;
  line-height: 1.25;
  text-wrap: balance;
}

.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 24px 40px;
}

/* Stays in view while the records scroll, so a citation and its record can be read together. */
.assessment {
  position: sticky;
  top: 16px;
  max-height: calc(100vh - 32px);
  overflow-y: auto;
}

.assessment h2 {
  display: flex;
  align-items: center;
  min-height: 41px;
  margin-bottom: 16px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
  font-size: 16px;
  font-weight: 600;
}

.empty {
  display: grid;
  justify-items: start;
  gap: 12px;
}

.footer {
  padding-block: 20px 32px;
  font-size: 13px;
}

@media (max-width: 860px) {
  .columns {
    grid-template-columns: minmax(0, 1fr);
  }

  .assessment {
    position: static;
    max-height: none;
    overflow: visible;
  }

  .claim {
    font-size: 26px;
  }
}
</style>
