<script setup lang="ts">
import { STATUS_LABELS } from "../lib/format";
import type { SavedResult } from "../lib/types";

defineProps<{ saved: SavedResult }>();

const MARKS = {
  supported: "M8 12.5l3 3 5.5-6",
  contradicted: "M9 9l6 6M15 9l-6 6",
  inconclusive: "M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5v.01",
};
const WORDING = {
  supported: "Supported by the records",
  contradicted: "Contradicted by the records",
  inconclusive: `${STATUS_LABELS.inconclusive} from the records`,
};
</script>

<template>
  <dl class="banner">
    <div class="half" :class="saved.result.claim_status">
      <svg class="icon" viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path :d="MARKS[saved.result.claim_status]" />
      </svg>
      <div>
        <dt>AI assessment</dt>
        <dd data-test="status">{{ WORDING[saved.result.claim_status] }}</dd>
      </div>
    </div>
    <div class="half" :class="saved.human_action_required ? 'review' : 'supported'">
      <svg class="icon" viewBox="0 0 24 24" width="44" height="44" aria-hidden="true">
        <circle cx="12" cy="7" r="4" />
        <path d="M4 21v-1a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v1" />
      </svg>
      <div>
        <dt>Human review</dt>
        <dd data-test="review">{{ saved.human_action_required ? "Required" : "Not required" }}</dd>
      </div>
    </div>
  </dl>
</template>

<style scoped>
.banner {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  overflow: hidden;
  border-radius: 10px;
}

.half {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 16px 28px;
}

.half .icon {
  stroke-width: 1.25;
}

dt {
  color: var(--text);
  font-size: 15px;
}

dd {
  font-size: 21px;
  font-weight: 700;
  line-height: 1.3;
}

.supported {
  background: var(--supported-bg);
  color: var(--supported);
}

.contradicted {
  background: var(--contradicted-bg);
  color: var(--contradicted);
}

.inconclusive {
  background: var(--inconclusive-bg);
  color: var(--inconclusive);
}

.review {
  background: var(--review-bg);
  color: var(--review);
}

@media (max-width: 860px) {
  .banner {
    grid-template-columns: 1fr;
  }

  .half {
    padding: 12px 16px;
  }

  dd {
    font-size: 18px;
  }
}
</style>
