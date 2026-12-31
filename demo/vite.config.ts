import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [vue()],
  // GitHub Pages serves the site from a folder named after the repository.
  base: "/fair-records-prototype/",
  server: {
    fs: {
      // The dev server may read this folder and the shared data, not the rest of the repository.
      allow: [".", "../synthetic-cases", "../development-cases-results", "../Visitation Situations.csv"],
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
