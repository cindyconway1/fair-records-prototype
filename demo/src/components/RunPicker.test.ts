import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { runs } from "../lib/data";
import RunPicker from "./RunPicker.vue";

const render = (caseId: string) => mount(RunPicker, { props: { runs, caseId, modelValue: 5 } });

it("lists all six runs, newest first", () => {
  const options = render("S03-V03").findAll("option").map((o) => o.text());
  expect(options).toHaveLength(6);
  expect(options[0]).toBe("Run 6 — Prompt v1");
  expect(options[5]).toBe("Run 1 — Prompt v1");
});

it("emits the run as a number", async () => {
  const wrapper = render("S03-V03");
  await wrapper.get("select").setValue(2);
  expect(wrapper.emitted("update:modelValue")).toEqual([[2]]);
});

it("disables a run that did not include the case", () => {
  const run1 = render("S03-V04").findAll("option")[5]!;
  expect(run1.attributes("disabled")).toBeDefined();
  expect(run1.text()).toContain("(case not included)");
});
