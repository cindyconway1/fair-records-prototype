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
    <div class="line">
      <h3>{{ record.type }}</h3>
      <time class="muted" :datetime="record.datetime || undefined">{{ formatRecordTime(record.datetime) }}</time>
    </div>
    <p class="text">“{{ record.text }}”</p>
    <div class="line muted meta">
      <p>
        {{ record.source }} · <span class="record-id">{{ record.record_id }}</span>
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
  background: var(--highlight);
}

.line {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

h3 {
  font-size: 17px;
  font-weight: 600;
}

time {
  flex: none;
  font-size: 14px;
}

.text {
  margin-block: 4px 8px;
  white-space: pre-line;
  overflow-wrap: anywhere;
}

.meta {
  font-size: 13px;
}

.side {
  flex: none;
}
</style>
