---
paths:
  - "demo/src/**/*.vue"
  - "demo/src/**/*.css"
---

# Demo: styles

- Colors come from the variables in `style.css`. The demo has a light theme only. Never write a color
  directly in a component.
- A style used by one component goes in its `<style scoped>`. A style used by several goes in
  `style.css`. Don't define it in both.
- Scoped rules override global rules, and a class overrides an element name. Setting `padding` or
  `border` in one rule can silently cancel part of another, so set only the sides or properties you
  need, such as `padding-inline`.
- The layout must work at phone width (one column) and on a desktop.
