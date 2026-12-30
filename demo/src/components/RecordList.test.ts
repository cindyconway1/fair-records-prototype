import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import { makeRecord } from "../lib/testing";
import type { RecordFilter } from "../lib/types";
import RecordList from "./RecordList.vue";

const records = ["R-1a", "R-2b", "R-3c", "R-4d"].map((id) => makeRecord(id));

// R-1a supports, R-2b is cited on both sides, R-3c contradicts, and R-4d is background.
const render = (filter: RecordFilter, supportingIds = ["R-1a", "R-2b"], contradictingIds = ["R-2b", "R-3c"]) =>
  mount(RecordList, { props: { records, supportingIds, contradictingIds, highlightedId: null, filter } });

type Wrapper = ReturnType<typeof render>;
const shown = (wrapper: Wrapper) => wrapper.findAll("article").map((a) => a.attributes("id")!.replace("record-", ""));

it.each<[RecordFilter, string[]]>([
  ["cited", ["R-1a", "R-2b", "R-3c"]],
  ["supports", ["R-1a", "R-2b"]],
  ["contradicts", ["R-2b", "R-3c"]],
  ["background", ["R-4d"]],
  ["all", ["R-1a", "R-2b", "R-3c", "R-4d"]],
])("filters by %s", (filter, expected) => {
  expect(shown(render(filter))).toEqual(expected);
});

const button = (wrapper: Wrapper, label: string) =>
  wrapper.findAll("[aria-pressed]").find((b) => b.text().startsWith(label))!;

it("shows how many records are in each group", () => {
  expect(render("cited").findAll("[aria-pressed]").map((b) => b.text())).toEqual([
    "Cited (3)",
    "Supports (2)",
    "Contradicts (2)",
    "Background (1)",
    "All (4)",
  ]);
});

it("reports the chosen filter", async () => {
  const wrapper = render("cited");
  expect(button(wrapper, "Cited").attributes("aria-pressed")).toBe("true");
  await button(wrapper, "Background").trigger("click");
  expect(wrapper.emitted("update:filter")).toEqual([["background"]]);
});

it("disables an empty group, and shows every record if it was selected", () => {
  const wrapper = render("supports", [], ["R-3c"]);
  expect(button(wrapper, "Supports").attributes("disabled")).toBeDefined();
  expect(button(wrapper, "All").attributes("aria-pressed")).toBe("true");
  expect(shown(wrapper)).toHaveLength(4);
});
