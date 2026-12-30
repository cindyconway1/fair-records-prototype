import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import FilterButtons from "./FilterButtons.vue";

const options = [
  { value: "a", label: "First", count: 2, activeClass: "tint" },
  { value: "b", label: "Second", count: 0, activeClass: "tint" },
];
const render = (modelValue: string | null) =>
  mount(FilterButtons, { props: { label: "Outcome", options, modelValue } });

it("shows each option with its count, and disables an empty one", () => {
  const buttons = render(null).findAll("button");
  expect(buttons.map((b) => b.text())).toEqual(["First (2)", "Second (0)"]);
  expect(buttons.map((b) => b.attributes("disabled") !== undefined)).toEqual([false, true]);
});

it("turns a filter on, and off when clicked again", async () => {
  const off = render(null);
  await off.get("button").trigger("click");
  expect(off.emitted("update:modelValue")).toEqual([["a"]]);

  const on = render("a");
  expect(on.get("button").attributes("aria-pressed")).toBe("true");
  expect(on.get("button").classes()).toContain("tint");
  await on.get("button").trigger("click");
  expect(on.emitted("update:modelValue")).toEqual([[null]]);
});
