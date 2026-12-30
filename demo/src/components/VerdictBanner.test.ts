import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeSaved } from "../lib/testing";
import VerdictBanner from "./VerdictBanner.vue";

it.each([
  ["supported", "Supported by the records"],
  ["contradicted", "Contradicted by the records"],
  ["inconclusive", "Inconclusive from the records"],
] as const)("shows the %s classification", (claim_status, label) => {
  const wrapper = mount(VerdictBanner, { props: { saved: makeSaved({ claim_status }) } });
  expect(wrapper.get("[data-test=status]").text()).toBe(label);
});

it.each([
  [true, "Required"],
  [false, "Not required"],
])("shows whether a person must review (%s)", (human_action_required, label) => {
  const wrapper = mount(VerdictBanner, { props: { saved: makeSaved({}, { human_action_required }) } });
  expect(wrapper.get("[data-test=review]").text()).toBe(label);
});
