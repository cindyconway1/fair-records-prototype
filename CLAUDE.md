# Fair Records

Fair Records checks a claim from a draft supervised visitation report against the source records.
The model classifies the claim and cites evidence. Fixed rules in code decide whether a person must
review it. All people and records are fictional.

- `src/`: the command-line checker and evaluation tools (TypeScript, Node). Tests are in `test/`.
- `demo/`: a read-only Vue 3 site for browsing cases and saved results. Tests sit beside each file.
- `synthetic-cases/` and `development-cases-results/`: the data the demo shows.
- `docs/evaluation-log.md`: what was tested, what went wrong and why.

Conventions for code, Vue, styles and demo tests are in `.claude/rules/`. Don't repeat them here.

## Commands

The two folders are separate npm projects.

| Run in | Command | Purpose |
| --- | --- | --- |
| root | `npm test` and `npm run typecheck` | Check `src/` |
| `demo/` | `npm test` and `npm run build` | Check the demo (`build` includes the type check) |

Never run `npm run review` or `npm run evaluate` unless asked. They call the paid API.

## Boundaries

- Never read, search or list the held-out cases, the answer keys or `evaluation-results/`. If a task
  seems to need them, stop and ask.
- Don't edit the cases, the saved results or an existing prompt version unless asked. They are the
  record of what was tested. A prompt change is a new version.

## Working style

- Make the smallest change that fully does the job. Add a dependency only after asking.
- When replacing something, remove what it replaces in the same change: components, styles, tests,
  types and helpers.
- For a redesign or large feature, first give a short plan: which files change, which are removed and
  which behaviors to test. Wait for a yes.
- Put anything that needs a decision under a bold 🛑 heading, so it can't be missed.

## Definition of done

1. The checks for each folder you changed pass, and you gave the result.
2. New behavior has a test. A bug fix has a test that failed before the fix, where a test can show it.
3. Nothing unused is left behind.
4. You said what you could not check. Tests don't cover appearance, so if you haven't seen the page in
   a browser, say so.
