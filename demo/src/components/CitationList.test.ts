import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeRecord } from "../lib/testing";
import CitationList from "./CitationList.vue";

it("lists cited records and reports which one was clicked", async () => {
  const records = [makeRecord("R-119e", { type: "Visit agreement" })];
  const wrapper = mount(CitationList, { props: { side: "supporting", records } });
  expect(wrapper.get("h3").text()).toBe("Supporting evidence");
  expect(wrapper.get("button").text()).toBe("Visit agreement R-119e");
  await wrapper.get("button").trigger("click");
  expect(wrapper.emitted("select")).toEqual([["R-119e"]]);
});

it("uses one line when nothing was cited", () => {
  const wrapper = mount(CitationList, { props: { side: "contradicting", records: [] } });
  expect(wrapper.text()).toBe("Contradicting evidence: None");
});
