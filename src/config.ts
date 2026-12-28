import path from "node:path";
import { fileURLToPath } from "node:url";

export const EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"] as const;
export type Effort = (typeof EFFORT_LEVELS)[number];

export const DEFAULT_MODEL = "claude-sonnet-5-6";
export const DEFAULT_EFFORT: Effort = "medium";

/** Non-streaming request; leaves room for adaptive thinking plus the JSON reply. */
export const MAX_TOKENS = 16_000;

/** Default version of the prompt files in prompts/ (system-prompt.<v>.txt, user-message.<v>.txt); --prompt overrides it. */
export const DEFAULT_PROMPT_VERSION = "v2";

/** Version of the structured response schema in src/schema.ts. Bump when it changes. */
export const SCHEMA_VERSION = "v1";

/** Baseline evaluation: no automatic SDK retries and no server-side model fallbacks. */
export const SDK_MAX_RETRIES = 0;

/** Requests go only to Anthropic's API, never to a base URL taken from the environment. */
export const API_BASE_URL = "https://api.anthropic.com";

export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const CASES_DIR = path.join(PROJECT_ROOT, "synthetic-cases");
export const RESULTS_DIR = path.join(PROJECT_ROOT, "evaluation-results");
export const PROMPTS_DIR = path.join(PROJECT_ROOT, "prompts");
