/**
 * The development cases, listed explicitly. The harness reads only these case
 * files and their answer keys, so a reserved case copied into
 * synthetic-cases/ by mistake stops the evaluation instead of being run.
 */
export const DEVELOPMENT_CASE_IDS: readonly string[] = [
  "S01-V01",
  "S01-V02",
  "S01-V03",
  "S02-V01",
  "S02-V03",
  "S03-V01",
  "S03-V02",
  "S03-V03",
  "S03-V04",
  "S04-V02",
  "S04-V03",
  "S05-V01",
  "S05-V03",
  "S06-V01",
  "S06-V02",
  "S06-V04",
  "S07-V02",
  "S07-V03",
  "S08-V02",
  "S08-V03",
  "S08-V04",
];

/**
 * The cases reserved for the final evaluation. Only their IDs are kept here:
 * the case files and answer keys stay outside this repository, and only
 * --final runs them.
 */
export const FINAL_CASE_IDS: readonly string[] = [
  "S02-V02",
  "S04-V01",
  "S05-V02",
  "S06-V03",
  "S07-V01",
  "S08-V01",
];
