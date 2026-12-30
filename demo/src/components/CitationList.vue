<script setup lang="ts">
import type { CitationSide, SourceRecord } from "../lib/types";

defineProps<{ side: CitationSide; records: SourceRecord[] }>();
defineEmits<{ select: [recordId: string] }>();
</script>

<template>
  <section>
    <h3>
      {{ side === "supporting" ? "Supporting" : "Contradicting" }} evidence<span v-if="records.length === 0" class="value"
        >: None</span
      >
    </h3>
    <ul v-if="records.length > 0">
      <li v-for="record in records" :key="record.record_id">
        <button type="button" class="link" @click="$emit('select', record.record_id)">
          {{ record.type }} <span class="record-id">{{ record.record_id }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
ul {
  padding: 0;
  list-style: none;
}

.link {
  padding: 3px 0;
}
</style>
