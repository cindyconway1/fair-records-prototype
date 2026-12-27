import type Anthropic from "@anthropic-ai/sdk";
import type { MessagesClient } from "../src/model.js";
import type { ClaimAssessment } from "../src/schema.js";

export function assessment(overrides: Partial<ClaimAssessment> = {}): ClaimAssessment {
  return {
    claim_status: "supported",
    material_conflict: false,
    supporting_record_ids: ["R-1"],
    contradicting_record_ids: [],
    reasoning: "Record R-1 shows the confirmation was not received by the deadline.",
    unresolved_questions: [],
    ...overrides,
  };
}

interface MessageOptions {
  text?: string | null;
  stop_reason?: string;
  stop_details?: { type: "refusal"; category: string | null; explanation: string | null } | null;
  model?: string;
  request_id?: string | null;
}

/** A mock API response. Only the fields the application reads are filled in. */
export function message(options: MessageOptions = {}) {
  const text = options.text === undefined ? JSON.stringify(assessment()) : options.text;
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: options.model ?? "claude-sonnet-5-6",
    content: text === null ? [] : [{ type: "text", text, citations: null }],
    stop_reason: options.stop_reason ?? "end_turn",
    stop_sequence: null,
    stop_details: options.stop_details ?? null,
    usage: {
      input_tokens: 1200,
      output_tokens: 340,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
    },
    _request_id: options.request_id === undefined ? "req_test" : options.request_id,
  } as unknown as Anthropic.Message & { _request_id?: string | null };
}

/** A mock client that returns (or throws) the given value and records each request. */
export function fakeClient(reply: ReturnType<typeof message> | Error) {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: MessagesClient = {
    messages: {
      async create(params) {
        requests.push(params);
        if (reply instanceof Error) throw reply;
        return reply;
      },
    },
  };
  return { client, requests };
}
