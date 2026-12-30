<script setup lang="ts">
import { STATUS } from "../lib/format";
import type { SavedResult } from "../lib/types";

defineProps<{ saved: SavedResult }>();
</script>

<template>
  <p class="verdict">
    <span class="pill" :class="`status-${saved.result.claim_status}`" data-test="status">
      <span aria-hidden="true">{{ STATUS[saved.result.claim_status].icon }}</span>
      {{ STATUS[saved.result.claim_status].label }}
    </span>
    <span v-if="saved.human_action_required" class="pill review-required" data-test="review">Human review required</span>
    <span v-else class="muted small" data-test="review">Human review not required</span>
  </p>
</template>

<style scoped>
.verdict {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pill {
  padding: 1px 8px;
  border-width: 1px;
  border-style: solid;
  border-radius: 2em;
  font-size: 12px;
  font-weight: 500;
}

.small {
  font-size: 12px;
}
</style>
