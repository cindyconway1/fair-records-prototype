---
paths:
  - "demo/src/**/*.vue"
  - "demo/src/**/*.ts"
---

# Demo: Vue and TypeScript

## Structure

- `App.vue` holds the page layout and connects the parts. Logic that can stand alone goes in `lib/`.
- `components/` receive data through props and report back through events or `defineModel`. They don't
  import the case or run data.
- `lib/data.ts` is the only file that loads cases and results. It reads them from the repository when
  the site builds. Never copy that data into `demo/`.
- `lib/data.ts` must match only the `sanitized results` folders.
- `lib/use*.ts` files are composables: functions that hold reactive state. Everything else in `lib/` is
  plain functions and types.

## Code

- Use `<script setup lang="ts">`. Use `computed` for anything derived from other state, and `watch`
  only for side effects.
- Declare props and events with types: `defineProps<{...}>()` and `defineEmits<{...}>()`. Use
  `defineModel` for two-way values.
- Never change a prop or anything inside it. To sort or filter a list, copy it first: `[...records]`.
- Don't copy a prop into a `ref`: the copy won't update when the prop does. Use `computed`.
- Give `watch` a ref or a getter (`() => props.saved`), not a plain value, or it will never run again.
- In `v-for`, use a stable ID as the `:key`, not the position in the list, unless the items have no ID
  and hold no state. Keep template expressions simple, and move logic into a `computed`.
- Look for an existing component or helper before adding one. Split one out when it is reused or when
  a file does two jobs, not in advance.
- Show model text as text, never with `v-html`.
- Comment only on why, not what.

## Behavior to preserve

- The page always says that results are saved, not live.
- Changing the run keeps the selected case.
- Some cases have no Run 1 result. Handle a missing result everywhere.
- The selected case and run stay in the URL, so links can be shared.

## Accessibility

- Use real buttons, labels and headings. Everything works by keyboard with visible focus.
- Never use color as the only signal. Pair it with text.
