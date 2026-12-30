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
type Wrapper = ReturnType<typeof render>;

const buttonNamed = (wrapper: Wrapper, label: string) =>
  wrapper.findAll("button").find((b) => b.text().startsWith(label))!;

async function applyFilter(wrapper: Wrapper, label: string) {
  await buttonNamed(wrapper, "Filters").trigger("click");
  await wrapper.findAll("label").find((l) => l.text() === label)!.get("input").setValue(true);
  await wrapper.get("form").trigger("submit");
}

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
  await wrapper.get("[aria-label='Case']").setValue("S08-V04");
  await wrapper.get("[aria-label='Evaluation run']").setValue(2);
  expect((wrapper.get("[aria-label='Case']").element as HTMLSelectElement).value).toBe("S08-V04");
  expect(wrapper.get("footer").text()).toContain("prompt v1");
});

it("highlights, focuses and scrolls to a cited record", async () => {
  const wrapper = render();
  const citation = wrapper.findAll(".assessment li button").find((b) => b.text().includes("R-8594"))!;
  await citation.trigger("click");
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
  expect(wrapper.get(".highlighted").attributes("id")).toBe("record-R-8594");
  expect(document.activeElement?.id).toBe("record-R-8594");

  await wrapper.get("[aria-label='Evaluation run']").setValue(4);
  expect(wrapper.find(".highlighted").exists()).toBe(false);
});

it("clears the filter to reach a record it hides, then resets it for the next case", async () => {
  const wrapper = render();
  expect(wrapper.find("#record-R-d080").exists()).toBe(false);
  await buttonNamed(wrapper, "Read full reasoning").trigger("click");
  await wrapper.get("[aria-label='Go to record R-d080']").trigger("click");
  await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
  expect(document.activeElement?.id).toBe("record-R-d080");
  expect(wrapper.findAll("article")).toHaveLength(7);

  await wrapper.get("[aria-label='Case']").setValue("S03-V02");
  expect((wrapper.get("[aria-label='Filter records']").element as HTMLSelectElement).value).toBe("cited");
});

const selectedCase = (wrapper: Wrapper) =>
  (wrapper.get("[aria-label='Case']").element as HTMLSelectElement).value;

it("filters the cases and moves to the first match", async () => {
  const wrapper = render();
  expect(wrapper.get("[data-test=position]").text()).toBe("8 of 21");
  await applyFilter(wrapper, "Supported");
  expect(wrapper.get("[data-test=position]").text()).toBe("1 of 7");
  expect(wrapper.get("[data-test=status]").text()).toContain("Supported");

  await applyFilter(wrapper, "Not required");
  expect(wrapper.get("[data-test=position]").text()).toMatch(/of 6$/);
  expect(wrapper.get("[data-test=review]").text()).toBe("Human review not required");
});

it("keeps the case and clears the filter when the new run has no matching result", async () => {
  const wrapper = render();
  await applyFilter(wrapper, "Supported");
  await wrapper.get("[aria-label='Case']").setValue("S03-V04");
  await wrapper.get("[aria-label='Evaluation run']").setValue(1);
  expect(selectedCase(wrapper)).toBe("S03-V04");
  expect(buttonNamed(wrapper, "Filters").text()).toBe("Filters");
});

it("explains a missing result and offers a run that has one", async () => {
  const wrapper = render();
  await wrapper.get("[aria-label='Evaluation run']").setValue(1);
  await wrapper.get("[aria-label='Case']").setValue("S03-V04");
  expect(wrapper.get("[data-test=no-result]").text()).toContain("Run 1 did not include this case, which was added later.");
  await wrapper.get("[data-test=no-result] button").trigger("click");
  expect(wrapper.find("[data-test=status]").exists()).toBe(true);
});
