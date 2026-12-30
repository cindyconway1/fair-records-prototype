import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, expect, it } from "vitest";
import { nextTick } from "vue";
import { type CaseFilters, NO_FILTERS } from "../lib/types";
import FilterMenu from "./FilterMenu.vue";

enableAutoUnmount(afterEach);

/** Stands in for the real data: 21 cases, 7 supported, and none both supported and in need of review. */
function countCases({ outcome, review }: CaseFilters): number {
  if (outcome === "supported") return review === "required" ? 0 : 7;
  return 21;
}

async function openMenu(filters: CaseFilters = NO_FILTERS) {
  const wrapper = mount(FilterMenu, { props: { filters, countCases }, attachTo: document.body });
  await wrapper.get("[aria-expanded]").trigger("click");
  return wrapper;
}
type Wrapper = Awaited<ReturnType<typeof openMenu>>;
const choose = (wrapper: Wrapper, label: string) =>
  wrapper.findAll("label").find((l) => l.text() === label)!.get("input").setValue(true);
const isOpen = (wrapper: Wrapper) => wrapper.find("[role=dialog]").exists();

it("previews the number of cases, and applies the choices only when asked", async () => {
  const wrapper = await openMenu();
  await choose(wrapper, "Supported");
  expect(wrapper.get("[type=submit]").text()).toBe("Show 7 cases");
  expect(wrapper.emitted("apply")).toBeUndefined();

  await wrapper.get("form").trigger("submit");
  expect(wrapper.emitted("apply")).toEqual([[{ outcome: "supported", review: null }]]);
  expect(isOpen(wrapper)).toBe(false);
});

it("cannot apply choices that match nothing", async () => {
  const wrapper = await openMenu();
  await choose(wrapper, "Supported");
  await choose(wrapper, "Required");
  expect(wrapper.get("[type=submit]").text()).toBe("No matching cases");
  expect(wrapper.get("[type=submit]").attributes("disabled")).toBeDefined();
});

it("resets the choices", async () => {
  const wrapper = await openMenu({ outcome: "supported", review: "not-required" });
  await wrapper.findAll("button").find((b) => b.text() === "Reset filters")!.trigger("click");
  expect(wrapper.get("[type=submit]").text()).toBe("Show 21 cases");
  await wrapper.get("form").trigger("submit");
  expect(wrapper.emitted("apply")).toEqual([[NO_FILTERS]]);
});

it("discards the choices on Escape and returns focus to the button", async () => {
  const wrapper = await openMenu();
  await choose(wrapper, "Supported");
  await wrapper.get("form").trigger("keydown", { key: "Escape" });
  expect(isOpen(wrapper)).toBe(false);
  expect(document.activeElement).toBe(wrapper.get("[aria-expanded]").element);

  await wrapper.get("[aria-expanded]").trigger("click");
  expect(wrapper.get("[type=submit]").text()).toBe("Show 21 cases");
  expect(wrapper.emitted("apply")).toBeUndefined();
});

it("closes when the page outside it is clicked", async () => {
  const wrapper = await openMenu();
  document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  await nextTick();
  expect(isOpen(wrapper)).toBe(false);
});

it("shows how many filters are on", () => {
  const text = (filters: CaseFilters) => mount(FilterMenu, { props: { filters, countCases } }).text();
  expect(text(NO_FILTERS)).toBe("Filters");
  expect(text({ outcome: "supported", review: "not-required" })).toBe("Filters (2)");
});
