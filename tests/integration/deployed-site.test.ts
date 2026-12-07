import { describe, expect, it } from "vitest";

import {
  describeRequestFailure,
  readIntegrationTarget,
  REQUEST_TIMEOUT_MS,
  staticPageProblems,
  staticVersionProblems,
  targetUrl,
} from "@/lib/integration-target";

import { headingText, titleText } from "../support/html";

// Read as this file is collected, not inside a test: a run that names no
// deployment has nothing to test, and a tier that tested nothing must not
// report success. Throwing here fails the run with the message
// readIntegrationTarget wrote, which names the variable and the fix.
const target = readIntegrationTarget();

// What the pages are expected to say, taken from the same source the gate's
// tests read (tests/pages.test.tsx, src/app/layout.tsx and the pages).
const HOME_HEADING = "Restoring Arkansas Waterways with Nature's Engineers";
const HOME_TITLE = "Arkansas Beaver Committee | Restoring Arkansas Ecosystems";
const CONTACT_HEADING = "Contact Us";

/**
 * GET one path on the deployment. The tier reads and never writes: every check
 * below is a GET, and nothing here carries a credential.
 */
async function get(path: string): Promise<Response> {
  const url = targetUrl(target.baseUrl, path);
  const startedAt = performance.now();
  try {
    return await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (error) {
    // A bare fetch failure says "fetch failed" and names neither the URL, the
    // time it was given nor the real reason in its cause. This is the line a
    // red CI job has to carry.
    const elapsedMs = Math.round(performance.now() - startedAt);
    throw new Error(describeRequestFailure(url, elapsedMs, error));
  }
}

describe(`the deployment at ${target.baseUrl}`, () => {
  it("reports the commit this deployment was built from in version.json", async () => {
    expect(await staticVersionProblems(get, target.expectedSha)).toEqual([]);
  });

  it("serves every public page with a 2xx", async () => {
    expect(await staticPageProblems(target.baseUrl, get)).toEqual([]);
  });

  it("serves the home page at /", async () => {
    const response = await get("/");

    expect(response.status).toBe(200);

    const html = await response.text();
    expect(headingText(html, 1)).toContain(HOME_HEADING);
    expect(titleText(html)).toBe(HOME_TITLE);
  });

  it("serves the contact page at /contact", async () => {
    const response = await get("/contact");

    expect(response.status).toBe(200);
    expect(headingText(await response.text(), 1)).toContain(CONTACT_HEADING);
  });
});
