import type { ApiCallRecord } from "../model.js";

/** US dollars per million tokens. */
interface ModelPrice {
  input: number;
  output: number;
  cache_write_5m: number;
  cache_read: number;
}

export const PRICING_SOURCE = "https://platform.claude.com/docs/en/about-claude/pricing";
/** When the table below was last checked against the source. */
export const PRICING_AS_OF = "2026-12-28";

const PRICES: Readonly<Record<string, ModelPrice>> = {
  "claude-sonnet-5-6": { input: 2, output: 10, cache_write_5m: 2.5, cache_read: 0.1 },
  "claude-sonnet-5-5": { input: 2, output: 10, cache_write_5m: 2.5, cache_read: 0.1 },
  "claude-opus-5-6": { input: 4, output: 20, cache_write_5m: 5, cache_read: 0.2 },
  "claude-opus-5-5": { input: 4, output: 20, cache_write_5m: 5, cache_read: 0.2 },
  "claude-fable-5-2": { input: 8, output: 40, cache_write_5m: 10, cache_read: 0.2 },
};

export type CostEstimate =
  | { usd: number; unknown_reason: null }
  | { usd: null; unknown_reason: string };

/** Standard global rates. A model without a listed price is unknown, never $0. */
export function estimateCost(model: string, usage: ApiCallRecord["usage"]): CostEstimate {
  const price = Object.hasOwn(PRICES, model) ? PRICES[model] : undefined;
  if (!price) return { usd: null, unknown_reason: `No price is listed for model "${model}".` };
  const usd =
    (usage.input_tokens * price.input +
      usage.output_tokens * price.output +
      (usage.cache_creation_input_tokens ?? 0) * price.cache_write_5m +
      (usage.cache_read_input_tokens ?? 0) * price.cache_read) /
    1_000_000;
  return { usd, unknown_reason: null };
}
