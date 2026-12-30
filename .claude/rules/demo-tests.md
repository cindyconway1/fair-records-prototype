---
paths:
  - "demo/src/**"
---

# Demo: tests

- Each component, composable and helper file has a test beside it: `Name.vue` and `Name.test.ts`.
- `App.test.ts` covers how the parts work together. Test details in the component's own file.
- Test what a user can observe: text, labels, what is listed, what is selected, focus and the URL.
  Avoid CSS classes, except when a class is the only sign of a state.
- Find elements by label or visible text first, then `data-test`.
- Build test data with `makeSaved` and `makeRecord` from `lib/testing.ts`. Don't write another version.
- A filter test needs data the filter should hide as well as data it should keep.
- `data.test.ts` checks the real files, including that no answer keys, local paths or request IDs are
  present. Never loosen that check.
- Don't change or delete a test just to make it pass. If the test is wrong or the behavior changed on
  purpose, say which tests you changed and why.
