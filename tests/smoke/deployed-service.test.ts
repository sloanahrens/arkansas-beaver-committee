import { describe, expect, it } from "vitest";

import { targetUrl } from "@/lib/integration-target";
import {
  healthVerdict,
  noAnswerReason,
  readRequestTimeoutMs,
  readSmokeTarget,
} from "@/lib/smoke-target";

// Read as this file is collected, not inside a test: a run that names no
// service has nothing to smoke, and a tier that smoked nothing must not report
// success. Throwing here fails the run with the message readSmokeTarget wrote,
// which names the variable and the fix.
const target = readSmokeTarget();

/**
 * How long one request waits for its answer before the check gives up on it.
 * Read from SMOKE_REQUEST_TIMEOUT_MS, which a test of the tier sets low; a real
 * run sets nothing and waits the 10 s default.
 */
const REQUEST_TIMEOUT_MS = readRequestTimeoutMs();

/**
 * How many attempts the first request of a run gets. A service scaled to zero
 * starts an instance when a request arrives and answers only once it is up, so
 * the first request can outlast REQUEST_TIMEOUT_MS; the second attempt finds
 * the instance started. Every later request gets one attempt inside the bound.
 */
const FIRST_REQUEST_ATTEMPTS = 2;

/** How many requests this run has made, which is how the first one is known. */
let requestsMade = 0;

/**
 * The public pages a smoke run asks for, one path each. It is the shallowest
 * thing that says the service is still serving the site it was built from:
 * every page the app routes answers. tests/pages.test.tsx holds the same seven
 * against the page functions, and this list goes with the app's routes.
 */
const PAGES = [
  "/",
  "/about",
  "/about-beavers",
  "/contact",
  "/donate",
  "/get-help",
  "/resources",
];

/**
 * The failure a check ends on. The line is printed as well as thrown: a red
 * smoke run is read from a log, so the reason has to be on stdout by itself,
 * naming what was asked and what came back instead.
 */
function reason(line: string): Error {
  console.log(line);
  return new Error(line);
}

/**
 * GET one path on the service, and fail the check unless the answer arrived
 * and was not an error. The tier reads and never writes: every check here is a
 * GET, and nothing in this file carries a credential.
 */
async function get(path: string): Promise<Response> {
  const url = targetUrl(target.baseUrl, path);
  const attempts = requestsMade === 0 ? FIRST_REQUEST_ATTEMPTS : 1;
  requestsMade += 1;

  let why = "";
  for (let attempt = 0; attempt < attempts; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (cause) {
      // A bare fetch failure says "fetch failed" and names neither the URL nor
      // the time it was given. The last one is the line a red run carries.
      why = cause instanceof Error ? cause.message : String(cause);
      continue;
    }

    // 2xx is an answer, and so is a 3xx that sends the caller somewhere; a 4xx
    // or a 5xx is a page that did not serve, which is what this tier is for.
    // Only a request that got no answer is retried: an error page is not a cold
    // start, and it fails at once.
    if (response.status < 200 || response.status >= 400) {
      throw reason(`smoke=fail url=${url} status=${response.status}`);
    }

    return response;
  }

  throw reason(
    `smoke=fail url=${url} reason=${noAnswerReason(REQUEST_TIMEOUT_MS, attempts)}: ${why}`,
  );
}

/**
 * One path, answered or not: a status of any kind is an answer, and a request
 * that gets none is null. The health signal can come from either of two paths,
 * so a 404 on the first must not end the check the way a page's 404 does.
 */
async function probe(path: string): Promise<Response | null> {
  try {
    return await fetch(targetUrl(target.baseUrl, path), {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
}

describe(`the service at ${target.baseUrl}`, () => {
  it.each(PAGES)("answers %s", async (path) => {
    const response = await get(path);

    // get() above fails the check on anything outside 2xx/3xx; these say the
    // same thing again, so that a later change to get() cannot quietly let a
    // 500 through as a passing page.
    expect(response.status).toBeGreaterThanOrEqual(200);
    expect(response.status).toBeLessThan(400);
  });

  it("reports a healthy service", async () => {
    // The health signal is the one answer whose content is a contract as well
    // as its status -- it is what the deploy watches. A container answers
    // /api/health, and only that is the signal; a static deployment has no such
    // route and serves /version.json (healthVerdict says how each kind is held).
    const verdict = await healthVerdict(probe, target.siteKind);
    if (!verdict.ok) console.log(`smoke=fail url=${target.baseUrl} reason=${verdict.reason}`);
    expect(verdict.ok, `${target.baseUrl}: ${verdict.reason}`).toBe(true);
  });
});
