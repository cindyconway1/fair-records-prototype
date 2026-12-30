<script setup lang="ts">
import { computed } from "vue";
import { splitCitations } from "../lib/format";

const props = defineProps<{ text: string; recordIds: ReadonlySet<string> }>();
defineEmits<{ select: [recordId: string] }>();

const parts = computed(() => splitCitations(props.text, props.recordIds));
</script>

<template>
  <span class="cited-text"
    ><template v-for="(part, index) in parts" :key="index"
      ><button
        v-if="part.recordId"
        type="button"
        class="link record-id"
        :aria-label="`Go to record ${part.recordId}`"
        @click="$emit('select', part.recordId)"
        >{{ part.text }}</button
      ><template v-else>{{ part.text }}</template></template
    ></span
  >
</template>

<style scoped>
.cited-text {
  white-space: pre-line;
  overflow-wrap: anywhere;
}
</style>
