import Anthropic from "@anthropic-ai/sdk";
import { API_BASE_URL, SDK_MAX_RETRIES } from "./config.js";

/** The only place a real API client is created, so every command uses the same settings. */
export function createAnthropicClient(apiKey: string): Anthropic {
  return new Anthropic({
    apiKey,
    authToken: null, // use ANTHROPIC_API_KEY only, never ANTHROPIC_AUTH_TOKEN
    baseURL: API_BASE_URL, // ignore ANTHROPIC_BASE_URL so the key is sent only to Anthropic
    maxRetries: SDK_MAX_RETRIES,
  });
}
