import { describe, expect, it } from "vitest";

import {
  isSameCommit,
  readIntegrationTarget,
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

/** How long one request may take before its check calls it a failure. */
const REQUEST_TIMEOUT_MS = 15_000;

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
  try {
    return await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (cause) {
    // A bare fetch failure says "fetch failed" and names neither the URL nor
    // the time it was given. This is the line a red CI job has to carry.
    const reason = cause instanceof Error ? cause.message : String(cause);
    throw new Error(
      `GET ${url} got no answer within ${REQUEST_TIMEOUT_MS / 1000} s: ${reason}`
    );
  }
}

// SITE_KIND picks the routes: the container kind (the default) asks the health
// and version API routes, the static kind asks version.json and every page.
const isStatic = target.siteKind === "static";

describe(`the deployment at ${target.baseUrl}`, () => {
  it.runIf(isStatic)(
    "reports the commit this deployment was built from in version.json",
    async () => {
      expect(await staticVersionProblems(get, target.expectedSha)).toEqual([]);
    }
  );

  it.runIf(isStatic)("serves every public page with a 2xx", async () => {
    expect(await staticPageProblems(target.baseUrl, get)).toEqual([]);
  });

  it.skipIf(isStatic)("answers /api/health with 200 and a healthy status", async () => {
    const response = await get("/api/health");

    expect(response.status).toBe(200);
    expect(((await response.json()) as { status?: unknown }).status).toBe(
      "healthy"
    );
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

  it.skipIf(isStatic)("reports the commit this deployment was built from", async () => {
    const response = await get("/api/version");

    expect(response.status).toBe(200);

    const body = (await response.json()) as { commit?: unknown };
    if (target.expectedSha === null) {
      // The run named no commit, so there is none to hold the deployment to;
      // that the endpoint answered is all this check can say.
      return;
    }

    expect(typeof body.commit).toBe("string");
    expect(
      isSameCommit(String(body.commit), target.expectedSha),
      `the deployment reports ${String(body.commit)}, this run deployed ${target.expectedSha}`
    ).toBe(true);
  });
});
