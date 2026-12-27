import Anthropic from "@anthropic-ai/sdk";
import {
  API_BASE_URL,
  CASES_DIR,
  PROJECT_ROOT,
  PROMPTS_DIR,
  RESULTS_DIR,
  SDK_MAX_RETRIES,
} from "./config.js";
import { EXIT_CODES } from "./errors.js";
import { runReview, USAGE } from "./run.js";

const outcome = await runReview(process.argv.slice(2), {
  env: process.env,
  createClient: (apiKey) =>
    new Anthropic({
      apiKey,
      authToken: null, // use ANTHROPIC_API_KEY only, never ANTHROPIC_AUTH_TOKEN
      baseURL: API_BASE_URL, // ignore ANTHROPIC_BASE_URL so the key is sent only to Anthropic
      maxRetries: SDK_MAX_RETRIES,
    }),
  projectRoot: PROJECT_ROOT,
  casesDir: CASES_DIR,
  resultsDir: RESULTS_DIR,
  promptsDir: PROMPTS_DIR,
});

process.stdout.write(`${JSON.stringify(outcome.record, null, 2)}\n`);

const { error } = outcome.record;
if (error) {
  process.stderr.write(`Run failed (${error.kind}): ${error.message}\n`);
  if (error.kind === "usage") process.stderr.write(`\n${USAGE}\n`);
}
if (outcome.recordPath) {
  process.stderr.write(`Run record saved: ${outcome.recordPath}\n`);
} else {
  process.stderr.write(`Could not save the run record: ${outcome.recordWriteError}\n`);
}

process.exitCode = outcome.recordPath ? outcome.exitCode : outcome.exitCode || EXIT_CODES.internal;
