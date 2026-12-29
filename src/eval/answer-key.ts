import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ReviewError } from "../errors.js";
import { ClaimAssessmentSchema } from "../schema.js";

/**
 * The scored fields plus the reference reasoning. Every other field,
 * including visit_occurred, is dropped here, so it can't be scored or reported.
 */
const AnswerKeySchema = z.object({
  case_id: z.string().min(1),
  claim_status: ClaimAssessmentSchema.shape.claim_status,
  material_conflict: z.boolean(),
  human_review_required: z.boolean(),
  supporting_record_ids: z.array(z.string()),
  contradicting_record_ids: z.array(z.string()),
  reasoning: z.string(),
});

export type AnswerKey = z.infer<typeof AnswerKeySchema>;

export type KeyResult =
  | { status: "valid"; key: AnswerKey }
  /** `reason` never contains answer values, so it is safe to print. */
  | { status: "missing" | "invalid"; reason: string };

export function answerKeyFileName(caseId: string): string {
  return `${caseId}-answer.json`;
}

export function resolveAnswerKeyDir(argument: string, projectRoot: string): Promise<string> {
  return resolveOutsideDirectory(argument, projectRoot, "--answer-keys", "answer-key");
}

/**
 * Resolves a directory that must be outside this repository, without listing
 * or opening anything in it.
 */
export async function resolveOutsideDirectory(
  argument: string,
  projectRoot: string,
  option: string,
  label: string,
): Promise<string> {
  const directory = await realpath(path.resolve(argument)).catch(() => {
    throw new ReviewError("usage", `The ${label} directory was not found or cannot be read.`);
  });
  if (!(await stat(directory)).isDirectory()) {
    throw new ReviewError("usage", `${option} must be a directory.`);
  }
  const relative = path.relative(await realpath(projectRoot), directory);
  const outside =
    relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative);
  if (!outside) {
    throw new ReviewError("usage", `The ${label} directory must be outside this repository.`);
  }
  return directory;
}

/**
 * Returns the cases whose key file is not there. Uses stat, which does not
 * open the files, so it is safe to call before the API requests.
 */
export async function findMissingKeyFiles(
  directory: string,
  caseIds: Iterable<string>,
): Promise<string[]> {
  const missing: string[] = [];
  for (const id of caseIds) {
    const found = await stat(path.join(directory, answerKeyFileName(id))).catch(() => null);
    if (!found?.isFile()) missing.push(id);
  }
  return missing;
}

/**
 * Opens exactly one file, <case_id>-answer.json, and checks that the case_id
 * inside it matches. The directory is never listed, so other keys stay unread.
 *
 * `caseRecordIds` is null when the case file itself could not be loaded.
 */
export async function loadAnswerKey(
  directory: string,
  caseId: string,
  caseRecordIds: ReadonlySet<string> | null,
): Promise<KeyResult> {
  const invalid = (reason: string): KeyResult => ({ status: "invalid", reason });

  let raw: string;
  try {
    raw = await readFile(path.join(directory, answerKeyFileName(caseId)), "utf8");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === "ENOENT"
      ? { status: "missing", reason: `${answerKeyFileName(caseId)} was not found.` }
      : invalid(`The file could not be read (${code ?? "unknown error"}).`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    // The parser's own message can quote the file, so it is left out.
    return invalid("The file is not valid JSON.");
  }

  const parsed = AnswerKeySchema.safeParse(data);
  if (!parsed.success) {
    const fields = [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? "(root)")))];
    return invalid(`Missing or invalid fields: ${fields.join(", ")}.`);
  }
  const key = parsed.data;
  if (key.case_id !== caseId) {
    return invalid("The case_id inside the file does not match its file name.");
  }
  if (caseRecordIds) {
    const cited = new Set([...key.supporting_record_ids, ...key.contradicting_record_ids]);
    const unknown = [...cited].filter((id) => !caseRecordIds.has(id)).length;
    if (unknown > 0) {
      return invalid(`The key cites ${unknown} record ID(s) that are not in the case.`);
    }
  }
  return { status: "valid", key };
}
