import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { ReviewError } from "./errors.js";

const RecordSchema = z.strictObject({
  record_id: z.string().min(1),
  type: z.string(),
  datetime: z.string(),
  source: z.string(),
  text: z.string(),
});

/**
 * A development case. Unknown keys are rejected so that extra fields
 * (an answer key added by mistake, for example) can never reach the model.
 */
export const CaseSchema = z
  .strictObject({
    case_id: z.string().min(1),
    draft_statement: z.string().min(1),
    records: z.array(RecordSchema).min(1),
  })
  .superRefine((value, ctx) => {
    const seen = new Set<string>();
    for (const record of value.records) {
      if (seen.has(record.record_id)) {
        ctx.addIssue({
          code: "custom",
          message: `Duplicate record_id "${record.record_id}"`,
          path: ["records"],
        });
      }
      seen.add(record.record_id);
    }
  });

export type Case = z.infer<typeof CaseSchema>;

function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

/**
 * Resolves the case-file argument and refuses anything outside the allowed
 * directory. Both paths are resolved with realpath, so "../" segments and
 * symbolic links that point outside the directory are rejected.
 */
export async function resolveCasePath(argument: string, allowedRoot: string): Promise<string> {
  const realRoot = await realpath(allowedRoot).catch(() => {
    throw new ReviewError("configuration", `Allowed case directory not found: ${allowedRoot}`);
  });

  const realFile = await realpath(path.resolve(argument)).catch(() => {
    throw new ReviewError("input", `Case file not found: ${argument}`);
  });

  if (!isInside(realRoot, realFile)) {
    throw new ReviewError("input", "Case file must be inside the synthetic-cases/ directory.", {
      allowed_directory: path.basename(allowedRoot),
    });
  }
  if (!(await stat(realFile)).isFile()) {
    throw new ReviewError("input", `Case path is not a regular file: ${argument}`);
  }
  if (path.extname(realFile).toLowerCase() !== ".json") {
    throw new ReviewError("input", `Case file must be a .json file: ${argument}`);
  }
  return realFile;
}

export async function loadCase(filePath: string): Promise<Case> {
  const raw = await readFile(filePath, "utf8");

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new ReviewError("input", "Case file is not valid JSON.", {
      parse_error: error instanceof Error ? error.message : String(error),
    });
  }

  const parsed = CaseSchema.safeParse(data);
  if (!parsed.success) {
    throw new ReviewError("input", "Case file does not match the expected case structure.", {
      issues: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }
  return parsed.data;
}
