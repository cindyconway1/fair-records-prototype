<script setup lang="ts">
import { computed } from "vue";

const props = defineProps<{ options: { id: string; label: string }[] }>();
const caseId = defineModel<string>({ required: true });

const index = computed(() => props.options.findIndex((option) => option.id === caseId.value));

function step(offset: number) {
  const next = props.options[index.value + offset];
  if (next) caseId.value = next.id;
}
</script>

<template>
  <div class="picker">
    <select v-model="caseId" class="select" aria-label="Case">
      <option v-for="option in options" :key="option.id" :value="option.id">{{ option.label }}</option>
    </select>
    <button type="button" class="button arrow" :disabled="index <= 0" aria-label="Previous case" @click="step(-1)">
      <svg class="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3L5 8l5 5" /></svg>
    </button>
    <span class="position" data-test="position">{{ index + 1 }} of {{ options.length }}</span>
    <button
      type="button"
      class="button arrow"
      :disabled="index >= options.length - 1"
      aria-label="Next case"
      @click="step(1)"
    >
      <svg class="icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3l5 5-5 5" /></svg>
    </button>
  </div>
</template>

<style scoped>
.picker {
  display: flex;
  align-items: center;
  gap: 12px;
}

.select {
  flex: 1;
  min-width: 0;
}

.arrow {
  width: 40px;
  padding-inline: 0;
}

.position {
  white-space: nowrap;
}
</style>
