import { fileURLToPath } from "node:url";

import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the "@/*" -> "./src/*" path alias in tsconfig.json.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  // Use the automatic JSX runtime so components marked 'use client' render
  // without importing React in every test file.
  esbuild: {
    jsx: "automatic",
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    // The tiers that talk to a running service live under tests/integration/
    // and tests/smoke/, each with a config of its own
    // (vitest.integration.config.ts, vitest.smoke.config.ts): they need a URL
    // to point at, and this project has to run with no network at all.
    exclude: [
      ...configDefaults.exclude,
      "tests/integration/**",
      "tests/smoke/**",
    ],
  },
});
