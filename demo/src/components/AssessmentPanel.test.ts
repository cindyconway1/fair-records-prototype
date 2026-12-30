import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeRecord, makeSaved } from "../lib/testing";
import AssessmentPanel from "./AssessmentPanel.vue";

const records = [makeRecord("R-1a"), makeRecord("R-2b")];
const render = (...args: Parameters<typeof makeSaved>) =>
  mount(AssessmentPanel, { props: { saved: makeSaved(...args), records } });
const fact = (wrapper: ReturnType<typeof render>, label: string) =>
  wrapper.findAll("dl > div").find((row) => row.get("dt").text() === label)?.get("dd").text();

it("shows three sentences of reasoning until asked for the rest", async () => {
  const wrapper = render({ reasoning: "First. Second. Third. Fourth." });
  const more = wrapper.get("[aria-expanded]");
  expect(more.text()).toBe("Read full reasoning");
  expect(wrapper.text()).toContain("Third.");
  expect(wrapper.text()).not.toContain("Fourth.");

  await more.trigger("click");
  expect(wrapper.text()).toContain("Fourth.");
  expect(more.text()).toBe("Show less");
});

it("offers no button when all the reasoning is showing", () => {
  expect(render({ reasoning: "First. Second. Third." }).find("[aria-expanded]").exists()).toBe(false);
});

it("lists evidence for and against the claim", () => {
  const wrapper = render({ supporting_record_ids: ["R-2b"] });
  expect(fact(wrapper, "Supporting evidence")).toBe("Type R-2b R-2b");
  expect(fact(wrapper, "Contradicting evidence")).toBe("None");
});

it("shows whether there is a material conflict", () => {
  expect(fact(render({ material_conflict: true }), "Material conflict")).toBe("Yes");
  expect(fact(render(), "Material conflict")).toBe("No");
});

it("shows unresolved questions, or none", () => {
  expect(fact(render({ unresolved_questions: ["Who called?"] }), "Unresolved questions")).toBe("Who called?");
  expect(fact(render(), "Unresolved questions")).toBe("None");
});

it("gives the reasons for human review only when there are some", () => {
  const wrapper = render({}, { human_review_triggers: ["contradicted", "mixed_evidence"] });
  expect(fact(wrapper, "Reason for review")).toBe("contradicted claim, mixed evidence");
  expect(fact(render(), "Reason for review")).toBeUndefined();
});

it("passes on clicks from the reasoning and the evidence", async () => {
  const wrapper = render({ reasoning: "Because of R-2b.", supporting_record_ids: ["R-1a"] });
  for (const button of wrapper.findAll("button")) await button.trigger("click");
  expect(wrapper.emitted("select")).toEqual([["R-2b"], ["R-1a"]]);
});
