import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import CitedText from "./CitedText.vue";

const text = "Texted at 09:53 (R-8594), see R-90b.";

it("links known records and leaves the wording unchanged", async () => {
  const wrapper = mount(CitedText, { props: { text, recordIds: new Set(["R-8594"]) } });
  expect(wrapper.text()).toBe(text);
  expect(wrapper.findAll("button")).toHaveLength(1);
  await wrapper.get("button").trigger("click");
  expect(wrapper.emitted("select")).toEqual([["R-8594"]]);
});

it("shows model text as text, never as HTML", () => {
  const wrapper = mount(CitedText, { props: { text: "<b>bold</b>", recordIds: new Set<string>() } });
  expect(wrapper.find("b").exists()).toBe(false);
  expect(wrapper.text()).toBe("<b>bold</b>");
});
