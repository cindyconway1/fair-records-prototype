import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Case } from "./case.js";
import { ReviewError } from "./errors.js";

const PLACEHOLDER = "{{CASE_DATA}}";

export interface PromptSet {
  version: string;
  system: string;
  userTemplate: string;
  /** SHA-256 of both prompt files, so runs can be tied to the exact prompt text. */
  sha256: string;
}

export async function loadPrompts(promptsDir: string, version: string): Promise<PromptSet> {
  if (!/^v\d+$/.test(version)) {
    throw new ReviewError("configuration", `Invalid prompt version: ${version}`);
  }

  const read = async (name: string) => {
    try {
      return await readFile(path.join(promptsDir, name), "utf8");
    } catch {
      throw new ReviewError("configuration", `Prompt file not found: prompts/${name}`);
    }
  };

  const system = await read(`system-prompt.${version}.txt`);
  const userTemplate = await read(`user-message.${version}.txt`);

  if (system.trim() === "") {
    throw new ReviewError("configuration", `System prompt ${version} is empty.`);
  }
  if (userTemplate.split(PLACEHOLDER).length !== 2) {
    throw new ReviewError(
      "configuration",
      `User message template ${version} must contain ${PLACEHOLDER} exactly once.`,
    );
  }

  const sha256 = createHash("sha256").update(system).update("\0").update(userTemplate).digest("hex");
  return { version, system, userTemplate, sha256 };
}

/**
 * Replaces < and > with their JSON unicode escapes. The JSON still parses to
 * the same values, but record text can no longer contain a literal tag such as
 * </case_data> that would end the data block early. This removes one way of
 * injecting instructions; it does not stop instruction-like text in a record.
 */
export function escapeAngleBrackets(json: string): string {
  return json.replaceAll("<", "\\u003c").replaceAll(">", "\\u003e");
}

/**
 * Builds the user message. Only the draft statement and the source records
 * are sent; the case ID and any other metadata stay out of the request.
 */
export function buildUserMessage(template: string, reviewCase: Case): string {
  const caseData = escapeAngleBrackets(
    JSON.stringify(
      { draft_statement: reviewCase.draft_statement, records: reviewCase.records },
      null,
      2,
    ),
  );
  // split/join avoids String.replace treating "$" in case text as a pattern.
  return template.split(PLACEHOLDER).join(caseData);
}
