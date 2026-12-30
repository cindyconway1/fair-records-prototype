import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeRecord, makeSaved } from "../lib/testing";
import AssessmentPanel from "./AssessmentPanel.vue";

const records = [makeRecord("R-1a"), makeRecord("R-2b")];
const render = (...args: Parameters<typeof makeSaved>) =>
  mount(AssessmentPanel, { props: { saved: makeSaved(...args), records } });

it("collapses long reasoning until asked", async () => {
  const reasoning = `${"word ".repeat(100)}the end.`;
  const wrapper = render({ reasoning });
  expect(wrapper.text()).not.toContain("the end.");
  const more = wrapper.get(".more");
  expect(more.text()).toBe("Read full reasoning");
  await more.trigger("click");
  expect(wrapper.text()).toContain("the end.");
  expect(more.text()).toBe("Show less");
});

it("shows short reasoning in full, without a button", () => {
  const wrapper = render({ reasoning: "Short." });
  expect(wrapper.text()).toContain("Short.");
  expect(wrapper.find(".more").exists()).toBe(false);
});

it("shows whether there is a material conflict", () => {
  expect(render({ material_conflict: true }).get("[data-test=conflict]").text()).toBe("Material conflict: Yes");
  expect(render().get("[data-test=conflict]").text()).toBe("Material conflict: No");
});

it("lists unresolved questions, or uses one line when there are none", () => {
  expect(render({ unresolved_questions: ["Who called?"] }).get("[data-test=questions] li").text()).toBe("Who called?");
  expect(render().get("[data-test=questions]").text()).toBe("Unresolved questions: None");
});

it("gives the reasons for human review only when there are some", () => {
  const wrapper = render({}, { human_review_triggers: ["contradicted", "mixed_evidence"] });
  expect(wrapper.get("[data-test=reasons]").text()).toBe(
    "Reason for human review: contradicted claim, mixed evidence",
  );
  expect(render().find("[data-test=reasons]").exists()).toBe(false);
});

it("passes on clicks from the reasoning and the evidence list", async () => {
  const wrapper = render({ reasoning: "Because of R-2b.", supporting_record_ids: ["R-1a"] });
  for (const button of wrapper.findAll("button")) await button.trigger("click");
  expect(wrapper.emitted("select")).toEqual([["R-2b"], ["R-1a"]]);
});
