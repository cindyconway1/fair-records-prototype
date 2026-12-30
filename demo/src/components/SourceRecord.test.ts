import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeRecord } from "../lib/testing";
import type { CitationSide } from "../lib/types";
import SourceRecord from "./SourceRecord.vue";

const render = (citedAs: CitationSide[] = [], highlighted = false, datetime = "2026-10-12T09:53:00") =>
  mount(SourceRecord, {
    props: {
      record: makeRecord("R-8594", {
        type: "Text message",
        source: "Parent to visit desk",
        text: "Bus stalled.",
        datetime,
      }),
      citedAs,
      highlighted,
    },
  });

it("shows the record's type, time, message, source and ID", () => {
  const wrapper = render();
  expect(wrapper.get("h3").text()).toBe("Text message");
  expect(wrapper.get("time").text()).toMatch(/^Oct 12, 9:53\sAM$/);
  expect(wrapper.findAll("p").map((p) => p.text())).toEqual(["“Bus stalled.”", "Parent to visit desk · R-8594"]);
});

it("says which side cites the record", () => {
  expect(render().find("[data-test=side]").exists()).toBe(false);
  expect(render(["supporting"]).get("[data-test=side]").text()).toBe("Supports");
  expect(render(["supporting", "contradicting"]).get("[data-test=side]").text()).toBe("Supports · Contradicts");
});

it("marks the highlighted record", () => {
  expect(render([], true).classes()).toContain("highlighted");
  expect(render().classes()).not.toContain("highlighted");
});

it("handles a record without a date", () => {
  const wrapper = render([], false, "");
  expect(wrapper.text()).toContain("Date not recorded");
  expect(wrapper.get("time").attributes("datetime")).toBeUndefined();
});
