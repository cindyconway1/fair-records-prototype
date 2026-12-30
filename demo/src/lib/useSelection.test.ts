import { afterEach, beforeEach, expect, it } from "vitest";
import { type EffectScope, effectScope, nextTick } from "vue";
import { useSelection } from "./useSelection";

let scope: EffectScope;
const start = () => scope.run(useSelection)!;

beforeEach(() => {
  scope = effectScope();
  window.history.replaceState(null, "", "#");
});
afterEach(() => scope.stop());

it("starts with the first case and the default run", () => {
  const { caseId, runNumber } = start();
  expect([caseId.value, runNumber.value]).toEqual(["S01-V01", 5]);
});

it("restores a shared link", () => {
  window.history.replaceState(null, "", "#case=S01-V02&run=2");
  const { caseId, runNumber } = start();
  expect([caseId.value, runNumber.value]).toEqual(["S01-V02", 2]);
});

it("ignores unknown values in the link", () => {
  window.history.replaceState(null, "", "#case=S99-V99&run=42");
  const { caseId, runNumber } = start();
  expect([caseId.value, runNumber.value]).toEqual(["S01-V01", 5]);
});

it("updates the URL when the selection changes", async () => {
  const { caseId } = start();
  caseId.value = "S08-V04";
  await nextTick();
  expect(window.location.hash).toBe("#case=S08-V04&run=5");
});

it("follows a link opened in the same tab", () => {
  const { caseId, runNumber } = start();
  window.history.replaceState(null, "", "#case=S02-V01&run=1");
  window.dispatchEvent(new Event("hashchange"));
  expect([caseId.value, runNumber.value]).toEqual(["S02-V01", 1]);
});
