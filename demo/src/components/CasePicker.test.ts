import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import CasePicker from "./CasePicker.vue";

const options = ["S01-V01", "S03-V03", "S08-V04"].map((id) => ({ id, label: `${id} · Name` }));
const render = (modelValue: string) => mount(CasePicker, { props: { options, modelValue } });

it("lists the cases and shows the position of the selected one", () => {
  const wrapper = render("S03-V03");
  expect(wrapper.findAll("option").map((o) => o.text())).toEqual(options.map((o) => o.label));
  expect(wrapper.get("[data-test=position]").text()).toBe("2 of 3");
});

it("selects a case from the list", async () => {
  const wrapper = render("S01-V01");
  await wrapper.get("select").setValue("S08-V04");
  expect(wrapper.emitted("update:modelValue")).toEqual([["S08-V04"]]);
});

it.each([
  ["Next case", "S08-V04"],
  ["Previous case", "S01-V01"],
])("steps with the %s button", async (label, expected) => {
  const wrapper = render("S03-V03");
  await wrapper.get(`[aria-label='${label}']`).trigger("click");
  expect(wrapper.emitted("update:modelValue")).toEqual([[expected]]);
});

it("disables the buttons at each end of the list", () => {
  expect(render("S01-V01").get("[aria-label='Previous case']").attributes("disabled")).toBeDefined();
  expect(render("S08-V04").get("[aria-label='Next case']").attributes("disabled")).toBeDefined();
});
