import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { buildRequestParams, type ModelRequest, requestAssessment } from "../src/model.js";
import { assessment, fakeClient, message } from "./helpers.js";

const request: ModelRequest = {
  model: "claude-sonnet-5-6",
  effort: "medium",
  maxTokens: 16000,
  system: "system prompt",
  userMessage: "case data",
};

describe("buildRequestParams", () => {
  it("sends the selected model, effort and response schema, with no fallbacks", () => {
    const params = buildRequestParams(request) as unknown as Record<string, unknown>;
    expect(params).toMatchObject({
      model: "claude-sonnet-5-6",
      max_tokens: 16000,
      system: "system prompt",
      messages: [{ role: "user", content: "case data" }],
      output_config: { effort: "medium", format: { type: "json_schema" } },
    });
    expect(params).not.toHaveProperty("fallbacks");
    expect(params).not.toHaveProperty("thinking");
  });
});

describe("requestAssessment", () => {
  it("returns the validated assessment and the API metadata", async () => {
    const { client } = fakeClient(message({ model: "claude-sonnet-5-6", request_id: "req_1" }));
    const outcome = await requestAssessment(client, request);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(outcome.assessment).toEqual(assessment());
    expect(outcome.api).toMatchObject({
      model_responded: "claude-sonnet-5-6",
      request_id: "req_1",
      stop_reason: "end_turn",
      usage: { input_tokens: 1200, output_tokens: 340 },
    });
  });

  it("records a refusal as a failure, keeping the usage", async () => {
    const { client } = fakeClient(
      message({
        stop_reason: "refusal",
        text: null,
        stop_details: { type: "refusal", category: "cyber", explanation: null },
      }),
    );
    const outcome = await requestAssessment(client, request);
    expect(outcome).toMatchObject({
      ok: false,
      api: { stop_reason: "refusal", usage: { output_tokens: 340 } },
      error: { kind: "refusal", details: { refusal_category: "cyber" } },
    });
  });

  it.each(["schema_enforcement_failed", "max_tokens", "model_context_window_exceeded", "pause_turn"])(
    "fails immediately on stop_reason %s",
    async (stopReason) => {
      const { client, requests } = fakeClient(message({ stop_reason: stopReason }));
      const outcome = await requestAssessment(client, request);
      expect(outcome).toMatchObject({ ok: false, error: { kind: "model_output" } });
      expect(requests).toHaveLength(1); // no retry
    },
  );

  it("fails when the reply is not JSON", async () => {
    const { client } = fakeClient(message({ text: "{ truncated" }));
    await expect(requestAssessment(client, request)).resolves.toMatchObject({
      ok: false,
      error: { kind: "model_output" },
    });
  });

  it("fails when the JSON does not match the schema", async () => {
    const { client } = fakeClient(message({ text: JSON.stringify({ ...assessment(), claim_status: "maybe" }) }));
    await expect(requestAssessment(client, request)).resolves.toMatchObject({
      ok: false,
      error: { kind: "model_output", details: { issues: [{ path: "claim_status" }] } },
    });
  });

  it("fails when there is no text block", async () => {
    const { client } = fakeClient(message({ text: null }));
    await expect(requestAssessment(client, request)).resolves.toMatchObject({
      ok: false,
      error: { kind: "model_output" },
    });
  });

  it("turns an API error into an api failure with safe details", async () => {
    const apiError = Anthropic.APIError.generate(
      429,
      { type: "error", error: { type: "rate_limit_error", message: "Rate limited" } },
      undefined,
      new Headers({ "request-id": "req_err" }),
    );
    const { client } = fakeClient(apiError);
    const failure = requestAssessment(client, request);
    await expect(failure).rejects.toMatchObject({
      kind: "api",
      details: { error_class: "RateLimitError", status: 429, request_id: "req_err" },
    });
  });

  it("turns a connection error into an api failure", async () => {
    const { client } = fakeClient(new Anthropic.APIConnectionError({ message: "offline" }));
    await expect(requestAssessment(client, request)).rejects.toMatchObject({
      kind: "api",
      details: { error_class: "APIConnectionError", status: null },
    });
  });

  it("treats any other thrown error as internal", async () => {
    const { client } = fakeClient(new TypeError("bug"));
    await expect(requestAssessment(client, request)).rejects.toMatchObject({ kind: "internal" });
  });
});
