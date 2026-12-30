<script setup lang="ts">
import { computed, ref } from "vue";
import { reviewReason, splitSentences } from "../lib/format";
import type { SavedResult, SourceRecord } from "../lib/types";
import CitedText from "./CitedText.vue";

const props = defineProps<{ saved: SavedResult; records: SourceRecord[] }>();
defineEmits<{ select: [recordId: string] }>();

const PREVIEW_SENTENCES = 3;
const expanded = ref(false);

const result = computed(() => props.saved.result);
const recordIds = computed(() => new Set(props.records.map((r) => r.record_id)));
const sentences = computed(() => splitSentences(result.value.reasoning));
const visibleSentences = computed(() =>
  expanded.value ? sentences.value : sentences.value.slice(0, PREVIEW_SENTENCES),
);
const evidence = computed(() => {
  const cited = (ids: string[]) => props.records.filter((r) => ids.includes(r.record_id));
  return [
    { label: "Supporting evidence", records: cited(result.value.supporting_record_ids) },
    { label: "Contradicting evidence", records: cited(result.value.contradicting_record_ids) },
  ];
});
</script>

<template>
  <div>
    <div class="reasoning">
      <p v-for="(sentence, index) in visibleSentences" :key="index">
        <CitedText :text="sentence" :record-ids="recordIds" @select="$emit('select', $event)" />
      </p>
      <button
        v-if="sentences.length > PREVIEW_SENTENCES"
        type="button"
        class="link more"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? "Show less" : "Read full reasoning" }}
      </button>
    </div>

    <dl class="facts">
      <div v-for="row in evidence" :key="row.label">
        <dt>{{ row.label }}</dt>
        <dd>
          <template v-if="row.records.length === 0">None</template>
          <ul v-else>
            <li v-for="record in row.records" :key="record.record_id">
              <button type="button" class="link" @click="$emit('select', record.record_id)">
                {{ record.type }} <span class="record-id">{{ record.record_id }}</span>
              </button>
            </li>
          </ul>
        </dd>
      </div>
      <div>
        <dt>Material conflict</dt>
        <dd>{{ result.material_conflict ? "Yes" : "No" }}</dd>
      </div>
      <div>
        <dt>Unresolved questions</dt>
        <dd>
          <template v-if="result.unresolved_questions.length === 0">None</template>
          <ul v-else>
            <li v-for="question in result.unresolved_questions" :key="question">
              <CitedText :text="question" :record-ids="recordIds" @select="$emit('select', $event)" />
            </li>
          </ul>
        </dd>
      </div>
      <div v-if="saved.human_review_triggers.length > 0">
        <dt>Reason for review</dt>
        <dd>{{ saved.human_review_triggers.map(reviewReason).join(", ") }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
.reasoning {
  display: grid;
  justify-items: start;
  gap: 12px;
  font-family: var(--serif);
  font-size: 18px;
}

.more {
  font-family: system-ui, sans-serif;
  font-size: 15px;
  font-weight: 600;
}

.facts {
  margin-top: 28px;
  border-top: 1px solid var(--border);
}

.facts > div {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  gap: 4px 16px;
  padding-block: 14px;
}

.facts > div + div {
  border-top: 1px solid var(--border);
}

dt {
  font-weight: 600;
}

ul {
  display: grid;
  gap: 6px;
  padding: 0;
  list-style: none;
}

@media (max-width: 480px) {
  .facts > div {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
