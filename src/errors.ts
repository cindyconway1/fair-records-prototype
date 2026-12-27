/**
 * Every failure the CLI can report. Each kind has its own exit code so a
 * caller (or a later evaluation harness) can tell failures apart without
 * parsing messages.
 */
export type FailureKind =
  | "usage" // bad command-line arguments
  | "input" // case file missing, outside synthetic-cases/, or invalid
  | "configuration" // missing credentials or prompt files
  | "api" // the API request failed (no SDK retries are made)
  | "refusal" // the model declined to answer
  | "model_output" // truncated, schema-enforcement failure, or invalid structured output
  | "citation" // cited record IDs that are missing from the case, or missing required citations
  | "internal"; // unexpected bug

export const EXIT_CODES: Readonly<Record<FailureKind, number>> = {
  internal: 1,
  usage: 2,
  input: 3,
  configuration: 4,
  api: 5,
  refusal: 6,
  model_output: 7,
  citation: 8,
};

export class ReviewError extends Error {
  constructor(
    readonly kind: FailureKind,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ReviewError";
  }
}
