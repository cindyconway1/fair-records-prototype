# Anti-patterns to avoid

## Comments

- Describing the change (`// Changed from X to Y`) or restating what the code already says
- JSDoc that only repeats the function signature
- A TODO for something that should be done now

## Code

- Wrapper functions that add nothing
- Null checks on values the types guarantee are present
- Props the component never uses
- Using `any`, `!` or `as` to silence a type error. For uncertain data, use `unknown` and check it.
  `!` and `as` are fine when the code guarantees the type but TypeScript can't see it.
- Catching an error and ignoring it. Handle it, or let it surface.
- Copying nearby code without understanding why it is written that way
- Abstractions "for future flexibility," or a pattern where a simple `if` would do
- Renaming things in a way that breaks consistency with the rest of the code

## Structure

- A new file when editing an existing one would do
- Logic that already exists elsewhere in the project
- New patterns that don't match the project's conventions
