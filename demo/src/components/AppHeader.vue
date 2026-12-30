<template>
  <header class="header">
    <div class="container brand">
      <svg class="icon" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
        <path d="M8 16H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v3" />
        <rect x="9" y="7" width="12" height="14" rx="1" />
      </svg>
      <h1>Fair Records</h1>
    </div>
  </header>
</template>

<style scoped>
.header {
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-block: 14px;
}

.icon {
  color: var(--accent);
}

h1 {
  font-size: 24px;
  font-weight: 700;
}
</style>
