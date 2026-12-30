<script setup lang="ts" generic="T extends string">
import { useId } from "vue";
import type { FilterOption } from "../lib/types";

defineProps<{ label: string; options: FilterOption<T>[] }>();
/** null means the filter is off. */
const selected = defineModel<T | null>({ required: true });
const labelId = useId();
</script>

<template>
  <div role="group" :aria-labelledby="labelId">
    <span :id="labelId" class="field-label">{{ label }}</span>
    <div class="buttons">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        class="button"
        :class="selected === option.value && option.activeClass"
        :aria-pressed="selected === option.value"
        :disabled="option.count === 0"
        @click="selected = selected === option.value ? null : option.value"
      >
        {{ option.label }} ({{ option.count }})
      </button>
    </div>
  </div>
</template>

<style scoped>
.buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.button[aria-pressed="true"] {
  border-color: currentColor;
}
</style>
