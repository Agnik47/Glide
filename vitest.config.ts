import { defineConfig } from "vitest/config";

// Kept separate from vite.config.ts, which runs the CEP build plugin on load.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
