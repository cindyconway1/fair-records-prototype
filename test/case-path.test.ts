import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadCase, resolveCasePath } from "../src/case.js";
import { ReviewError } from "../src/errors.js";

let base: string;
let casesDir: string;

const validCase = JSON.stringify({
  case_id: "T-1",
  draft_statement: "Statement.",
  records: [{ record_id: "R-1", type: "Note", datetime: "2026-01-01T00:00:00", source: "Staff", text: "x" }],
});

beforeAll(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), "fair-records-test-"));
  casesDir = path.join(base, "synthetic-cases");
  await mkdir(path.join(casesDir, "nested"), { recursive: true });
  await mkdir(path.join(base, "outside"));
  await writeFile(path.join(casesDir, "ok.json"), validCase);
  await writeFile(path.join(casesDir, "nested", "deep.json"), validCase);
  await writeFile(path.join(casesDir, "notes.txt"), "not a case");
  await writeFile(path.join(casesDir, "bad.json"), "{ not json");
  await writeFile(path.join(casesDir, "wrong-shape.json"), JSON.stringify({ case_id: "x" }));
  await writeFile(path.join(base, "outside", "secret.json"), validCase);
  await symlink(path.join(base, "outside", "secret.json"), path.join(casesDir, "link-out.json"));
  await symlink(path.join(base, "outside"), path.join(casesDir, "dir-link"));
  await symlink(path.join(casesDir, "ok.json"), path.join(casesDir, "link-in.json"));
  // A sibling whose name starts with the allowed directory's name.
  await mkdir(path.join(base, "synthetic-cases-evil"));
  await writeFile(path.join(base, "synthetic-cases-evil", "x.json"), validCase);
});

afterAll(async () => {
  await rm(base, { recursive: true, force: true });
});

async function expectInputError(promise: Promise<unknown>) {
  await expect(promise).rejects.toBeInstanceOf(ReviewError);
  await expect(promise).rejects.toMatchObject({ kind: "input" });
}

describe("resolveCasePath", () => {
  it("accepts a JSON file inside the allowed directory, including subfolders", async () => {
    await expect(resolveCasePath(path.join(casesDir, "ok.json"), casesDir)).resolves.toMatch(/ok\.json$/);
    await expect(resolveCasePath(path.join(casesDir, "nested", "deep.json"), casesDir)).resolves.toMatch(
      /deep\.json$/,
    );
  });

  it("accepts a symlink that stays inside the allowed directory", async () => {
    await expect(resolveCasePath(path.join(casesDir, "link-in.json"), casesDir)).resolves.toMatch(
      /ok\.json$/,
    );
  });

  it("rejects ../ traversal out of the allowed directory", async () => {
    await expectInputError(resolveCasePath(path.join(casesDir, "..", "outside", "secret.json"), casesDir));
  });

  it("rejects a symlinked file that points outside", async () => {
    await expectInputError(resolveCasePath(path.join(casesDir, "link-out.json"), casesDir));
  });

  it("rejects a file reached through a symlinked directory that points outside", async () => {
    await expectInputError(resolveCasePath(path.join(casesDir, "dir-link", "secret.json"), casesDir));
  });

  it("rejects a sibling directory whose name merely starts with the allowed name", async () => {
    await expectInputError(
      resolveCasePath(path.join(base, "synthetic-cases-evil", "x.json"), casesDir),
    );
  });

  it("rejects the allowed directory itself, a missing file, and non-JSON files", async () => {
    await expectInputError(resolveCasePath(casesDir, casesDir));
    await expectInputError(resolveCasePath(path.join(casesDir, "missing.json"), casesDir));
    await expectInputError(resolveCasePath(path.join(casesDir, "notes.txt"), casesDir));
  });
});

describe("loadCase", () => {
  it("loads a valid case", async () => {
    await expect(loadCase(path.join(casesDir, "ok.json"))).resolves.toMatchObject({ case_id: "T-1" });
  });

  it("rejects invalid JSON and the wrong structure", async () => {
    await expectInputError(loadCase(path.join(casesDir, "bad.json")));
    await expectInputError(loadCase(path.join(casesDir, "wrong-shape.json")));
  });
});
