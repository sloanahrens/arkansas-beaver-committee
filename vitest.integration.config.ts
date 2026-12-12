import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// The integration tier: the checks that run against a deployment rather than
// against a page function. It is a project of its own, with its own config,
// because it is the one test project that needs a URL to point at;
// `vitest.config.ts` runs the gate's tests and excludes this directory, so
// `make gate` stays offline. Run it with `make integration` or
// `npm run test:integration`, either of which fails when STAGING_URL is unset.
export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the "@/*" -> "./src/*" path alias in tsconfig.json.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: [fileURLToPath(new URL("./tests/support/network-setup.ts", import.meta.url))],
    // One check waits up to 15 s for a single answer, which is past vitest's
    // 5 s default, and a file that makes several requests past that again.
    testTimeout: 30_000,
  },
});
