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
    // The integration tier lives under tests/integration/ and has its own
    // config (vitest.integration.config.ts): it needs a deployed URL to point
    // at, and this project has to run with no network at all.
    exclude: [...configDefaults.exclude, "tests/integration/**"],
  },
});
