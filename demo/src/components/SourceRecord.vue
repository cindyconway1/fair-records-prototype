<script setup lang="ts">
import { formatRecordTime } from "../lib/format";
import type { CitationSide, SourceRecord } from "../lib/types";

defineProps<{ record: SourceRecord; citedAs: CitationSide[]; highlighted: boolean }>();

const SIDE = { supporting: "Supports", contradicting: "Contradicts" };
</script>

<template>
  <article
    :id="`record-${record.record_id}`"
    class="record"
    :class="{ highlighted }"
    tabindex="-1"
    :aria-label="`${record.type}, ${record.record_id}`"
  >
    <p class="text">{{ record.text }}</p>
    <p class="muted meta">{{ record.type }} · {{ record.source }}</p>
    <div class="muted meta details">
      <p>
        <span class="record-id">{{ record.record_id }}</span> ·
        <time :datetime="record.datetime || undefined">{{ formatRecordTime(record.datetime) }}</time>
      </p>
      <p v-if="citedAs.length > 0" class="side" data-test="side">
        {{ citedAs.map((side) => SIDE[side]).join(" · ") }}
      </p>
    </div>
  </article>
</template>

<style scoped>
.record {
  padding: 16px 12px;
  border-bottom: 1px solid var(--border);
  scroll-margin: 16px;
}

.record.highlighted {
  outline: none;
  background: var(--accent-bg);
  box-shadow: inset 3px 0 var(--accent);
}

.text {
  margin-bottom: 6px;
  font-size: 16px;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.meta {
  font-size: 12px;
}

.details {
  display: flex;
  justify-content: space-between;
  gap: 16px;
}

.side {
  flex-shrink: 0;
  text-align: right;
}
</style>
