<script setup lang="ts">
import { computed } from "vue";
import type { CitationSide, RecordFilter, SourceRecord as SourceRecordData } from "../lib/types";
import SourceRecord from "./SourceRecord.vue";

const props = defineProps<{
  records: SourceRecordData[];
  supportingIds: string[];
  contradictingIds: string[];
  highlightedId: string | null;
}>();
const filter = defineModel<RecordFilter>("filter", { required: true });

function citedAs(id: string): CitationSide[] {
  const sides: CitationSide[] = [];
  if (props.supportingIds.includes(id)) sides.push("supporting");
  if (props.contradictingIds.includes(id)) sides.push("contradicting");
  return sides;
}

const groups = computed<Record<RecordFilter, SourceRecordData[]>>(() => {
  const matching = (test: (sides: CitationSide[]) => boolean) =>
    props.records.filter((r) => test(citedAs(r.record_id)));
  return {
    cited: matching((sides) => sides.length > 0),
    supports: matching((sides) => sides.includes("supporting")),
    contradicts: matching((sides) => sides.includes("contradicting")),
    background: matching((sides) => sides.length === 0),
    all: props.records,
  };
});

const OPTIONS: { value: RecordFilter; label: string }[] = [
  { value: "cited", label: "Cited" },
  { value: "supports", label: "Supports" },
  { value: "contradicts", label: "Contradicts" },
  { value: "background", label: "Background" },
  { value: "all", label: "All" },
];

// Another run may cite nothing in the chosen group. Showing everything is better than an empty list.
const active = computed<RecordFilter>(() => (groups.value[filter.value].length > 0 ? filter.value : "all"));
const visible = computed(() => groups.value[active.value]);
</script>

<template>
  <section aria-labelledby="records-title">
    <h2 id="records-title" class="section-title">Source records</h2>
    <div class="filters" role="group" aria-label="Filter records">
      <button
        v-for="option in OPTIONS"
        :key="option.value"
        type="button"
        class="button filter"
        :class="{ 'button-primary': active === option.value }"
        :aria-pressed="active === option.value"
        :disabled="groups[option.value].length === 0"
        @click="filter = option.value"
      >
        {{ option.label }} ({{ groups[option.value].length }})
      </button>
    </div>
    <SourceRecord
      v-for="record in visible"
      :key="record.record_id"
      :record="record"
      :cited-as="citedAs(record.record_id)"
      :highlighted="record.record_id === highlightedId"
    />
  </section>
</template>

<style scoped>
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border);
}

.filter {
  min-height: 36px;
  padding: 4px 10px;
  font-size: 14px;
}
</style>
