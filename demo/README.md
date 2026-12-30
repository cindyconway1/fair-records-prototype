# Fair Records demo

A read-only website for exploring the 21 synthetic development cases and the assessments saved from six evaluation runs. It makes no API calls and needs no API key.

## Run it

Requires Node.js 22.22.2 or later in version 22, 24.15 or later in version 24, or 26 and later.

```sh
cd demo
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local site that updates as you edit |
| `npm test` | Runs the unit tests |
| `npm run build` | Checks types, then builds the static site in `demo/dist/` |
| `npm run preview` | Serves the built site locally |

## Where the data comes from

The build reads these files directly from the repository, so there is no second copy to maintain:

- `synthetic-cases/`: draft statements and source records
- `development-cases-results/*/sanitized results/`: saved assessments
- `Visitation Situations.csv`: situation names

Runs are numbered by date to match the [evaluation log](../docs/evaluation-log.md). The demo opens on Run 5, the latest run of prompt v2. Three cases have no Run 1 result because they were added later.
