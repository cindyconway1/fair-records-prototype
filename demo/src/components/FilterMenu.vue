<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { STATUS_LABELS } from "../lib/format";
import { type CaseFilters, NO_FILTERS } from "../lib/types";

const props = defineProps<{ filters: CaseFilters; countCases: (filters: CaseFilters) => number }>();
const emit = defineEmits<{ apply: [filters: CaseFilters] }>();

const open = ref(false);
// Choices stay here until "Show cases" is clicked, so closing the menu cancels them.
const draft = ref<CaseFilters>(NO_FILTERS);
const root = useTemplateRef("root");
const trigger = useTemplateRef("trigger");

const activeCount = computed(() => Object.values(props.filters).filter((value) => value !== null).length);
const matchCount = computed(() => props.countCases(draft.value));

const OUTCOMES = [
  { value: null, label: "Any outcome" },
  { value: "supported", label: STATUS_LABELS.supported },
  { value: "contradicted", label: STATUS_LABELS.contradicted },
  { value: "inconclusive", label: STATUS_LABELS.inconclusive },
] as const;
const REVIEWS = [
  { value: null, label: "Any review status" },
  { value: "required", label: "Required" },
  { value: "not-required", label: "Not required" },
] as const;

async function show() {
  draft.value = { ...props.filters };
  open.value = true;
  await nextTick();
  root.value?.querySelector<HTMLInputElement>("input:checked")?.focus();
}

function close() {
  open.value = false;
  trigger.value?.focus();
}

function apply() {
  emit("apply", draft.value);
  close();
}

function onOutsideClick(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}
onMounted(() => document.addEventListener("mousedown", onOutsideClick));
onBeforeUnmount(() => document.removeEventListener("mousedown", onOutsideClick));
</script>

<template>
  <div ref="root" class="menu" @keydown.esc="open && close()">
    <button ref="trigger" type="button" class="button" :aria-expanded="open" @click="open ? close() : show()">
      <svg class="icon" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <path d="M2 5h5M11 5h7M2 10h9M15 10h3M2 15h3M9 15h9" />
        <circle cx="9" cy="5" r="2" />
        <circle cx="13" cy="10" r="2" />
        <circle cx="7" cy="15" r="2" />
      </svg>
      Filters{{ activeCount > 0 ? ` (${activeCount})` : "" }}
    </button>

    <form v-if="open" class="panel" role="dialog" aria-label="Filter cases" @submit.prevent="apply">
      <div class="heading">
        <h2>Filter cases</h2>
        <button type="button" class="close" aria-label="Close" @click="close">
          <svg class="icon" viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" /></svg>
        </button>
      </div>
      <fieldset>
        <legend>AI assessment</legend>
        <label v-for="option in OUTCOMES" :key="option.label">
          <input v-model="draft.outcome" type="radio" name="outcome" :value="option.value" /> {{ option.label }}
        </label>
      </fieldset>
      <fieldset>
        <legend>Human review</legend>
        <label v-for="option in REVIEWS" :key="option.label">
          <input v-model="draft.review" type="radio" name="review" :value="option.value" /> {{ option.label }}
        </label>
      </fieldset>
      <div class="actions">
        <button type="button" class="link" @click="draft = { ...NO_FILTERS }">Reset filters</button>
        <button type="submit" class="button button-primary" :disabled="matchCount === 0">
          {{ matchCount === 0 ? "No matching cases" : `Show ${matchCount} ${matchCount === 1 ? "case" : "cases"}` }}
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.menu {
  position: relative;
}

.panel {
  position: absolute;
  z-index: 1;
  top: calc(100% + 8px);
  left: 0;
  width: 320px;
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.16);
}

.heading,
.actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

h2 {
  font-size: 18px;
}

.close {
  display: flex;
  padding: 6px;
  border: 0;
  background: none;
  cursor: pointer;
}

fieldset {
  margin: 0;
  padding: 12px 0;
  border: 0;
  border-bottom: 1px solid var(--border);
}

legend {
  float: left;
  width: 100%;
  margin-bottom: 4px;
  font-weight: 600;
}

label {
  display: flex;
  clear: both;
  align-items: center;
  gap: 10px;
  padding-block: 4px;
  cursor: pointer;
}

input {
  width: 18px;
  height: 18px;
  margin: 0;
  accent-color: var(--accent);
}

.actions {
  padding-top: 14px;
}

/* On a phone, the panel spans the page instead of hanging off its button. */
@media (max-width: 860px) {
  .menu {
    position: static;
  }

  .panel {
    top: auto;
    right: 16px;
    left: 16px;
    width: auto;
    max-width: 400px;
    margin-top: 8px;
  }
}
</style>
