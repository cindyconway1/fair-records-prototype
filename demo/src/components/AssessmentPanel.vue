<script setup lang="ts">
import { computed, ref } from "vue";
import { previewText, reviewReason } from "../lib/format";
import type { SavedResult, SourceRecord } from "../lib/types";
import CitationList from "./CitationList.vue";
import CitedText from "./CitedText.vue";

const props = defineProps<{ saved: SavedResult; records: SourceRecord[] }>();
defineEmits<{ select: [recordId: string] }>();

const expanded = ref(false);

const result = computed(() => props.saved.result);
const recordIds = computed(() => new Set(props.records.map((r) => r.record_id)));
const preview = computed(() => previewText(result.value.reasoning));
const isLong = computed(() => preview.value !== result.value.reasoning);
const cited = (ids: string[]) => props.records.filter((r) => ids.includes(r.record_id));
</script>

<template>
  <div class="panel">
    <section>
      <h3>AI reasoning</h3>
      <p>
        <CitedText
          :text="expanded ? result.reasoning : preview"
          :record-ids="recordIds"
          @select="$emit('select', $event)"
        />
      </p>
      <button v-if="isLong" type="button" class="link more" :aria-expanded="expanded" @click="expanded = !expanded">
        {{ expanded ? "Show less" : "Read full reasoning" }}
      </button>
    </section>

    <CitationList
      side="supporting"
      :records="cited(result.supporting_record_ids)"
      @select="$emit('select', $event)"
    />
    <CitationList
      side="contradicting"
      :records="cited(result.contradicting_record_ids)"
      @select="$emit('select', $event)"
    />

    <h3 data-test="conflict">
      Material conflict<span class="value">: {{ result.material_conflict ? "Yes" : "No" }}</span>
    </h3>

    <section data-test="questions">
      <h3>
        Unresolved questions<span v-if="result.unresolved_questions.length === 0" class="value">: None</span>
      </h3>
      <ul v-if="result.unresolved_questions.length > 0">
        <li v-for="question in result.unresolved_questions" :key="question">
          <CitedText :text="question" :record-ids="recordIds" @select="$emit('select', $event)" />
        </li>
      </ul>
    </section>

    <h3 v-if="saved.human_review_triggers.length > 0" data-test="reasons">
      Reason for human review<span class="value"
        >: {{ saved.human_review_triggers.map(reviewReason).join(", ") }}</span
      >
    </h3>
  </div>
</template>

<style scoped>
.panel {
  display: grid;
  gap: 16px;
}

.more {
  margin-top: 4px;
  font-weight: 500;
}

ul {
  padding-left: 20px;
}

li + li {
  margin-top: 6px;
}
</style>
