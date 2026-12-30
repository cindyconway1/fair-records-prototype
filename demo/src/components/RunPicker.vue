<script setup lang="ts">
import type { EvaluationRun } from "../lib/types";

defineProps<{ runs: EvaluationRun[]; caseId: string }>();
const runNumber = defineModel<number>({ required: true });
</script>

<template>
  <div>
    <label class="field-label" for="run-select">Evaluation run</label>
    <select id="run-select" v-model="runNumber" class="select">
      <option
        v-for="run in [...runs].reverse()"
        :key="run.number"
        :value="run.number"
        :disabled="!run.resultsByCase.has(caseId)"
      >
        Run {{ run.number }} — Prompt {{ run.promptVersion }}{{ run.resultsByCase.has(caseId) ? "" : " (case not included)" }}
      </option>
    </select>
  </div>
</template>
