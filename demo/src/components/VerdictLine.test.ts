import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeSaved } from "../lib/testing";
import VerdictLine from "./VerdictLine.vue";

it.each([
  ["supported", "Supported"],
  ["contradicted", "Contradicted"],
  ["inconclusive", "Inconclusive"],
] as const)("shows the %s classification", (claim_status, label) => {
  const wrapper = mount(VerdictLine, { props: { saved: makeSaved({ claim_status }) } });
  expect(wrapper.get("[data-test=status]").text()).toContain(label);
});

it.each([
  [true, "Human review required"],
  [false, "Human review not required"],
])("shows whether a person must review (%s)", (human_action_required, label) => {
  const wrapper = mount(VerdictLine, { props: { saved: makeSaved({}, { human_action_required }) } });
  expect(wrapper.get("[data-test=review]").text()).toBe(label);
});
