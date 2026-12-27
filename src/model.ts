import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Effort } from "./config.js";
import { ReviewError } from "./errors.js";
import { type ClaimAssessment, ClaimAssessmentSchema } from "./schema.js";

/** JSON schema the API enforces, generated from the Zod schema (the single source of truth). */
const RESPONSE_FORMAT = {
  type: "json_schema" as const,
  schema: zodOutputFormat(ClaimAssessmentSchema).schema,
};

type MessageWithRequestId = Anthropic.Message & { _request_id?: string | null };

/** The part of the SDK client this module uses; tests pass a mock. */
export interface MessagesClient {
  messages: {
    create(params: Anthropic.MessageCreateParamsNonStreaming): PromiseLike<MessageWithRequestId>;
  };
}

export interface ModelRequest {
  model: string;
  effort: Effort;
  maxTokens: number;
  system: string;
  userMessage: string;
}

/** What the API reported about a completed request, recorded for every run that got a response. */
export interface ApiCallRecord {
  model_responded: string;
  request_id: string | null;
  stop_reason: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens: number | null;
    cache_read_input_tokens: number | null;
  };
  duration_ms: number;
}

export type ModelOutcome =
  | { ok: true; api: ApiCallRecord; assessment: ClaimAssessment }
  | { ok: false; api: ApiCallRecord; error: ReviewError };

export function buildRequestParams(request: ModelRequest): Anthropic.MessageCreateParamsNonStreaming {
  // No `fallbacks` parameter: a refusal is recorded as a failure of the selected model.
  // No `thinking` parameter: the model's default (adaptive) applies.
  return {
    model: request.model,
    max_tokens: request.maxTokens,
    system: request.system,
    messages: [{ role: "user", content: request.userMessage }],
    output_config: { effort: request.effort, format: RESPONSE_FORMAT },
  };
}

/**
 * Sends one request and checks the reply. API errors throw a ReviewError of
 * kind "api". Any response that came back is returned with its metadata, even
 * when it can't be used, so failed runs still record usage and timing.
 */
export async function requestAssessment(
  client: MessagesClient,
  request: ModelRequest,
  clock: () => number = () => performance.now(),
): Promise<ModelOutcome> {
  const params = buildRequestParams(request);
  const started = clock();

  let response: MessageWithRequestId;
  try {
    response = await client.messages.create(params);
  } catch (error) {
    throw toApiError(error, Math.round(clock() - started));
  }

  const api: ApiCallRecord = {
    model_responded: response.model,
    request_id: response._request_id ?? null,
    stop_reason: response.stop_reason,
    usage: {
      input_tokens: response.usage.input_tokens,
      output_tokens: response.usage.output_tokens,
      cache_creation_input_tokens: response.usage.cache_creation_input_tokens ?? null,
      cache_read_input_tokens: response.usage.cache_read_input_tokens ?? null,
    },
    duration_ms: Math.round(clock() - started),
  };

  const fail = (kind: "refusal" | "model_output", message: string, details = {}) =>
    ({ ok: false, api, error: new ReviewError(kind, message, details) }) as const;

  switch (response.stop_reason) {
    case "end_turn":
      break;
    case "refusal":
      return fail("refusal", "The model declined to answer.", {
        refusal_category: response.stop_details?.category ?? null,
      });
    case "schema_enforcement_failed":
      return fail("model_output", "The model's output never matched the response schema.");
    case "max_tokens":
    case "model_context_window_exceeded":
      return fail("model_output", `The response was cut off (stop_reason: ${response.stop_reason}).`);
    default:
      return fail("model_output", `Unexpected stop_reason: ${String(response.stop_reason)}`);
  }

  // Structured output arrives as JSON text; read the last text block.
  const text = response.content.filter((block) => block.type === "text").at(-1)?.text;
  if (text === undefined || text.trim() === "") {
    return fail("model_output", "The response contained no structured output.");
  }

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    return fail("model_output", "The structured output was not valid JSON.", {
      parse_error: error instanceof Error ? error.message : String(error),
    });
  }

  const parsed = ClaimAssessmentSchema.safeParse(data);
  if (!parsed.success) {
    return fail("model_output", "The structured output did not match the response schema.", {
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  return { ok: true, api, assessment: parsed.data };
}

/** Converts an SDK error into a ReviewError, keeping only fields safe to record. */
function toApiError(error: unknown, durationMs: number): ReviewError {
  if (error instanceof Anthropic.APIError) {
    return new ReviewError("api", `API request failed: ${error.constructor.name}`, {
      error_class: error.constructor.name,
      status: error.status ?? null,
      error_type: error.type ?? null,
      request_id: error.requestID ?? null,
      api_message: error.apiMessage ?? null,
      duration_ms: durationMs,
    });
  }
  if (error instanceof Anthropic.AnthropicError) {
    return new ReviewError("api", `Anthropic SDK error: ${error.constructor.name}`, {
      error_class: error.constructor.name,
      duration_ms: durationMs,
    });
  }
  return new ReviewError("internal", "Unexpected error during the API request.", {
    error_class: error instanceof Error ? error.constructor.name : typeof error,
    duration_ms: durationMs,
  });
}
