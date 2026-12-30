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

it("shows the message, then its type and source, then its ID and time", () => {
  const lines = render().findAll("p").map((p) => p.text());
  expect(lines.slice(0, 2)).toEqual(["Bus stalled.", "Text message · Parent to visit desk"]);
  expect(lines[2]).toMatch(/^R-8594 ·\s10\/12\/2026, 9:53\sAM$/);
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
