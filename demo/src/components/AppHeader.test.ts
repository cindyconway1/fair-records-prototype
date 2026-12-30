import { mount } from "@vue/test-utils";
import { expect, it } from "vitest";
import AppHeader from "./AppHeader.vue";

it("shows only the product name", () => {
  expect(mount(AppHeader).text()).toBe("Fair Records");
});
