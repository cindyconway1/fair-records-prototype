import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App.vue";

const scrollIntoView = vi.fn();

beforeEach(() => {
  window.history.replaceState(null, "", "#");
  scrollIntoView.mockClear();
  Element.prototype.scrollIntoView = scrollIntoView; // jsdom does not implement scrolling
});
enableAutoUnmount(afterEach);

const render = () => mount(App, { attachTo: document.body });

it("opens on a case with its statement, records and saved assessment", () => {
  const wrapper = render();
  expect(wrapper.text()).toContain("The parent exceeded the agreed lateness limit without notifying staff.");
  expect(wrapper.findAll("article")).toHaveLength(4);
  expect(wrapper.get("footer").text()).toMatch(/claude-sonnet-5-6, prompt v2,\s+Dec 29, 2026/);
  expect(wrapper.get("[data-test=status]").text()).toContain("Contradicted");
});

it("says that the results are saved and the records are fictional", () => {
  const footer = render().get("footer").text();
  expect(footer).toContain("Saved AI results, not live responses");
  expect(footer).toContain("All people and records are fictional.");
});

it("keeps the case when the run changes", async () => {
  const wrapper = render();
  await wrapper.get("#case-select").setValue("S08-V04");
  await wrapper.get("#run-select").setValue(2);
  expect((wrapper.get("#case-select").element as HTMLSelectElement).value).toBe("S08-V04");
  expect(wrapper.get("footer").text()).toContain("prompt v1");
});

it("highlights, focuses and scrolls to a cited record", async () => {
  const wrapper = render();
  const citation = wrapper.findAll(".assessment li button").find((b) => b.text().includes("R-8594"))!;
  await citation.trigger("click");
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
  expect(wrapper.get(".highlighted").attributes("id")).toBe("record-R-8594");
  expect(document.activeElement?.id).toBe("record-R-8594");

  await wrapper.get("#run-select").setValue(4);
  expect(wrapper.find(".highlighted").exists()).toBe(false);
});

it("clears the filter to reach a record it hides, then resets it for the next case", async () => {
  const wrapper = render();
  expect(wrapper.find("#record-R-d080").exists()).toBe(false);
  await wrapper.get(".more").trigger("click");
  await wrapper.get("[aria-label='Go to record R-d080']").trigger("click");
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
  expect(document.activeElement?.id).toBe("record-R-d080");
  expect(wrapper.findAll("article")).toHaveLength(7);

  await wrapper.get("#case-select").setValue("S03-V02");
  expect((wrapper.get("[aria-label='Filter records']").element as HTMLSelectElement).value).toBe("cited");
});

const filterButton = (wrapper: ReturnType<typeof render>, label: string) =>
  wrapper.findAll("[aria-pressed]").find((b) => b.text().startsWith(label))!;
const selectedCase = (wrapper: ReturnType<typeof render>) =>
  (wrapper.get("#case-select").element as HTMLSelectElement).value;

it("filters the cases by outcome and moves to the first match", async () => {
  const wrapper = render();
  await filterButton(wrapper, "Supported").trigger("click");
  const count = wrapper.findAll("#case-select option").length;
  expect(filterButton(wrapper, "Supported").text()).toBe(`Supported (${count})`);
  expect(count).toBeLessThan(21);
  expect(wrapper.get("[data-test=status]").text()).toContain("Supported");
  expect(selectedCase(wrapper)).not.toBe("S03-V03");

  await filterButton(wrapper, "Supported").trigger("click");
  expect(wrapper.findAll("#case-select option")).toHaveLength(21);
});

it("filters the cases by human review", async () => {
  const wrapper = render();
  await filterButton(wrapper, "Not required").trigger("click");
  expect(wrapper.get("[data-test=review]").text()).toBe("Human review not required");
  expect(filterButton(wrapper, "Not required").text()).toBe(
    `Not required (${wrapper.findAll("#case-select option").length})`,
  );
});

it("keeps the case and clears the outcome filter when the new run has no matching result", async () => {
  const wrapper = render();
  await filterButton(wrapper, "Supported").trigger("click");
  await wrapper.get("#case-select").setValue("S03-V04");
  await wrapper.get("#run-select").setValue(1);
  expect(selectedCase(wrapper)).toBe("S03-V04");
  expect(filterButton(wrapper, "Supported").attributes("aria-pressed")).toBe("false");
});

it("explains a missing result and offers a run that has one", async () => {
  const wrapper = render();
  await wrapper.get("#run-select").setValue(1);
  await wrapper.get("#case-select").setValue("S03-V04");
  expect(wrapper.get("[data-test=no-result]").text()).toContain("Run 1 did not include this case, which was added later.");
  await wrapper.get("[data-test=no-result] button").trigger("click");
  expect(wrapper.find("[data-test=status]").exists()).toBe(true);
});
