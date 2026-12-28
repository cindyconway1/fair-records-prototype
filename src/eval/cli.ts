import { createAnthropicClient } from "../client.js";
import { CASES_DIR, PROJECT_ROOT, PROMPTS_DIR, RESULTS_DIR } from "../config.js";
import { runEvaluation } from "./evaluate.js";

const outcome = await runEvaluation(process.argv.slice(2), {
  env: process.env,
  createClient: createAnthropicClient,
  projectRoot: PROJECT_ROOT,
  casesDir: CASES_DIR,
  resultsDir: RESULTS_DIR,
  promptsDir: PROMPTS_DIR,
  log: (line) => process.stdout.write(`${line}\n`),
});

process.exitCode = outcome.exitCode;
