import situationsCsv from "../../../Visitation Situations.csv?raw";
import type { EvaluationRun, SavedResult, SyntheticCase } from "./types";

// Vite reads these files from the repository when it builds, so nothing is copied into demo/.
const caseFiles = import.meta.glob<SyntheticCase>("../../../synthetic-cases/*.json", {
  eager: true,
  import: "default",
});

// Only the "sanitized results" folders are matched. A full evaluation report contains
// expected answers, so one left beside those folders must never reach the public site.
const resultFiles = import.meta.glob<SavedResult>(
  "../../../development-cases-results/*/sanitized results/*.json",
  { eager: true, import: "default" },
);

/** Groups result files by their evaluation folder. Folder names start with the run time, so they sort by date. */
export function buildRuns(files: Record<string, SavedResult>): EvaluationRun[] {
  const folders = new Map<string, SavedResult[]>();
  for (const [path, result] of Object.entries(files)) {
    const folder = path.split("/").at(-3) ?? "";
    folders.set(folder, [...(folders.get(folder) ?? []), result]);
  }
  return [...folders]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, results], index) => {
      const first = results.reduce((a, b) => (a.started_at < b.started_at ? a : b));
      return {
        number: index + 1,
        startedAt: first.started_at,
        promptVersion: first.settings.prompt_version,
        resultsByCase: new Map(results.map((result) => [result.input.case_id, result])),
      };
    });
}

/** Maps situation IDs to names, such as S03 to "Late arrival". Only the first two columns are used. */
export function parseSituations(csv: string): Map<string, string> {
  const rows = csv.trim().split(/\r?\n/).slice(1);
  return new Map(
    rows.map((row) => {
      const [id = "", name = ""] = row.split(",");
      return [id.trim(), name.trim()];
    }),
  );
}

/** The most recent run of the newest prompt version. */
export function pickDefaultRun(runs: readonly EvaluationRun[]): EvaluationRun {
  const version = (run: EvaluationRun) => Number(run.promptVersion.replace(/\D/g, ""));
  return runs.reduce((best, run) => (version(run) >= version(best) ? run : best));
}

export const cases: SyntheticCase[] = Object.values(caseFiles).sort((a, b) =>
  a.case_id.localeCompare(b.case_id),
);
export const runs: EvaluationRun[] = buildRuns(resultFiles);
export const defaultRun: EvaluationRun = pickDefaultRun(runs);

const situations = parseSituations(situationsCsv);

export function situationName(caseId: string): string {
  return situations.get(caseId.split("-")[0] ?? "") ?? "Other";
}
