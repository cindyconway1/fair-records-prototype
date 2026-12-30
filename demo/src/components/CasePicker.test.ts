import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import CasePicker from "./CasePicker.vue";

const cases = ["S01-V01", "S03-V03", "S08-V04"].map((case_id) => ({ case_id, draft_statement: "", records: [] }));
const render = (modelValue: string) => mount(CasePicker, { props: { cases, modelValue } });

it("lists every case with its situation", () => {
  const options = render("S01-V01").findAll("option").map((o) => o.text());
  expect(options).toHaveLength(3);
  expect(options[1]).toBe("S03-V03 — Late arrival");
});

it("selects a case from the list", async () => {
  const wrapper = render("S01-V01");
  await wrapper.get("select").setValue("S08-V04");
  expect(wrapper.emitted("update:modelValue")).toEqual([["S08-V04"]]);
});

it("steps to the neighboring cases", async () => {
  const wrapper = render("S03-V03");
  await wrapper.get("[aria-label='Next case']").trigger("click");
  expect(wrapper.emitted("update:modelValue")).toEqual([["S08-V04"]]);
});

it("disables the buttons at each end of the list", () => {
  expect(render("S01-V01").get("[aria-label='Previous case']").attributes("disabled")).toBeDefined();
  expect(render("S08-V04").get("[aria-label='Next case']").attributes("disabled")).toBeDefined();
});
