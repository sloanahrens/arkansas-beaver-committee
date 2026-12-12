import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// The smoke tier: one read-only pass over a running service, rather than the
// integration tier's checks against a deployment of a known commit. It is a
// project of its own for the same reason integration is -- it needs a URL to
// point at, and `vitest.config.ts` runs the gate's tests with no network at
// all. Run it with `make smoke PROD_URL=...` or `npm run test:smoke`, either of
// which fails when PROD_URL is unset.
export default defineConfig({
  resolve: {
    alias: {
      // Mirrors the "@/*" -> "./src/*" path alias in tsconfig.json.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/smoke/**/*.test.ts"],
    setupFiles: [fileURLToPath(new URL("./tests/support/network-setup.ts", import.meta.url))],
    // One check waits up to 10 s for its answer, twice vitest's 5 s default,
    // and a file that asks eight paths past that again.
    testTimeout: 30_000,
  },
});
