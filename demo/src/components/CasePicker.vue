<script setup lang="ts">
import { computed } from "vue";
import { situationName } from "../lib/data";
import type { SyntheticCase } from "../lib/types";

const props = defineProps<{ cases: SyntheticCase[] }>();
const caseId = defineModel<string>({ required: true });

const index = computed(() => props.cases.findIndex((c) => c.case_id === caseId.value));

function step(offset: number) {
  const next = props.cases[index.value + offset];
  if (next) caseId.value = next.case_id;
}
</script>

<template>
  <div>
    <label class="field-label" for="case-select">Synthetic case</label>
    <div class="row">
      <select id="case-select" v-model="caseId" class="select">
        <option v-for="c in cases" :key="c.case_id" :value="c.case_id">
          {{ c.case_id }} — {{ situationName(c.case_id) }}
        </option>
      </select>
      <button type="button" class="button" :disabled="index <= 0" aria-label="Previous case" @click="step(-1)">
        Previous
      </button>
      <button
        type="button"
        class="button"
        :disabled="index >= cases.length - 1"
        aria-label="Next case"
        @click="step(1)"
      >
        Next
      </button>
    </div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  gap: 8px;
}

.select {
  flex: 1;
  min-width: 0;
}
</style>
