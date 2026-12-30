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
  { value: "cited", label: "All cited" },
  { value: "supports", label: "Supports" },
  { value: "contradicts", label: "Contradicts" },
  { value: "background", label: "Background" },
  { value: "all", label: "All records" },
];

// Another run may cite nothing in the chosen group. Showing everything is better than an empty list.
const active = computed<RecordFilter>(() => (groups.value[filter.value].length > 0 ? filter.value : "all"));
const visible = computed(() => groups.value[active.value]);
</script>

<template>
  <section aria-labelledby="records-title">
    <div class="heading">
      <h2 id="records-title">
        Source records <span class="muted">{{ visible.length }} of {{ records.length }}, oldest first</span>
      </h2>
      <select
        class="select filter"
        aria-label="Filter records"
        :value="active"
        @change="filter = ($event.target as HTMLSelectElement).value as RecordFilter"
      >
        <option
          v-for="option in OPTIONS"
          :key="option.value"
          :value="option.value"
          :disabled="groups[option.value].length === 0"
        >
          {{ option.label }} ({{ groups[option.value].length }})
        </option>
      </select>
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
.heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 41px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--border);
}

h2 {
  font-size: 16px;
  font-weight: 600;
}

h2 span {
  margin-left: 4px;
  font-size: 12px;
  font-weight: 400;
}

.filter {
  width: auto;
  min-height: 32px;
  padding-block: 3px;
  font-size: 12px;
}
</style>
