<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import AssessmentPanel from "./components/AssessmentPanel.vue";
import CasePicker from "./components/CasePicker.vue";
import FilterButtons from "./components/FilterButtons.vue";
import RecordList from "./components/RecordList.vue";
import RunPicker from "./components/RunPicker.vue";
import VerdictLine from "./components/VerdictLine.vue";
import { cases, defaultRun, runs } from "./lib/data";
import { formatRunTime, sortByTime } from "./lib/format";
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
  <header class="top">
    <div class="container intro">
      <h1>Fair Records</h1>
      <p>
        Fair Records checks a claim from a draft supervised visitation report against the source records and flags
        cases that a person must review.
      </p>
      <p><strong>These are saved AI results, not live responses,</strong> and all people and records are fictional.</p>
    </div>
  </header>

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
      <div>
        <RunPicker v-model="runNumber" :runs="runs" :case-id="caseId" />
        <p v-if="saved" class="muted details" data-test="details">
          {{ saved.settings.model }} · prompt {{ saved.settings.prompt_version }} ·
          {{ formatRunTime(saved.started_at) }}
        </p>
      </div>
    </div>

    <section class="claim" aria-labelledby="claim-title">
      <h2 id="claim-title" class="muted">Claim being checked</h2>
      <p class="claim-text">{{ currentCase.draft_statement }}</p>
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
</template>

<style scoped>
.container {
  max-width: 1120px;
  margin-inline: auto;
  padding-inline: 24px;
}

/* The shaded band holds what is the same for every case. Everything below it changes with the case. */
.top {
  border-bottom: 1px solid var(--border);
  background: var(--bg-muted);
}

.intro {
  display: grid;
  gap: 4px;
  padding-block: var(--band-space);
}

h1 {
  font-size: 20px;
  font-weight: 600;
}

main {
  display: grid;
  gap: 32px;
  padding-block: var(--band-space) 48px;
}

.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 24px 40px;
}

.details {
  margin-top: 6px;
  font-size: 12px;
}

.claim h2 {
  font-size: 14px;
  font-weight: 400;
}

.claim-text {
  margin-bottom: 12px;
  font-size: 26px;
  font-weight: 600;
  line-height: 1.3;
  text-wrap: balance;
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

@media (max-width: 860px) {
  .container {
    padding-inline: 16px;
  }

  .columns {
    grid-template-columns: minmax(0, 1fr);
  }

  .assessment {
    position: static;
    max-height: none;
    overflow: visible;
  }

  .claim-text {
    font-size: 22px;
  }
}
</style>
