/**
 * Where a smoke run points: the service a run names in PROD_URL. That is the
 * whole of what the tier needs to be told — it reads pages rather than deploys
 * them, carries no credential and expects no particular commit — so this file
 * is the only place a run's input is read, and the message a missing one is
 * given is the whole fix.
 *
 * The variable is named for the environment its URL points at, as
 * STAGING_URL names the deployment the integration tier tests, because that is
 * the name the deploy system's smoke contract gives it and the one the hourly
 * prod check hands the make target.
 */

/** The service a smoke run checks. */
export interface SmokeTarget {
  /** The service's base URL. */
  baseUrl: string;
  /**
   * How the service serves the site. The container kind (the default) answers
   * the health API route; the static kind has none and serves version.json.
   */
  siteKind: SiteKind;
}

import type { SiteKind } from "@/lib/integration-target";

/**
 * Raised when a run does not say which service to smoke. That is not a failed
 * check but a run with nothing to check, and the message has to carry the
 * whole fix: whoever reads it is looking at a red CI job, not at this file.
 */
export class SmokeTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SmokeTargetError";
  }
}

/** Both ways of running the tier, as the messages offer them. */
const USAGE = [
  "  make smoke PROD_URL=https://...",
  "  PROD_URL=https://... npm run test:smoke",
].join("\n");

/**
 * Read the service to smoke from a run's environment.
 *
 * @param env - The environment to read; the process's own by default.
 * @returns The service's base URL.
 * @throws SmokeTargetError - When the run names no PROD_URL, or one that is not
 *   an http(s) URL. Either way there is nothing to check, and a green tick from
 *   a tier that checked nothing is worse than a red one.
 */
export function readSmokeTarget(
  env: Record<string, string | undefined> = process.env,
): SmokeTarget {
  const baseUrl = env.PROD_URL?.trim();
  if (!baseUrl) {
    throw new SmokeTargetError(
      "PROD_URL is not set, so there is no service to smoke.\n" +
        "Set it to the URL of the service to check, for example:\n" +
        `  ${USAGE}`,
    );
  }

  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new SmokeTargetError(`PROD_URL is not a URL: ${baseUrl}\n  ${USAGE}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new SmokeTargetError(
      `PROD_URL must be http or https, not ${url.protocol} (${baseUrl})\n  ${USAGE}`,
    );
  }

  // The URL is handed on as the run wrote it. The path of each check is hung
  // on it by targetUrl, which is where a trailing slash is dealt with, and a
  // log line should name the service the way whoever ran this named it.
  const kind = (env.SITE_KIND ?? "").trim().toLowerCase();
  if (kind !== "" && kind !== "container" && kind !== "static") {
    throw new SmokeTargetError(
      `SITE_KIND must be container or static, not ${env.SITE_KIND?.trim()}\n  ${USAGE}`,
    );
  }
  return { baseUrl, siteKind: kind === "static" ? "static" : "container" };
}

/**
 * The bound a run waits when SMOKE_REQUEST_TIMEOUT_MS is unset: long enough for
 * a service that was scaled to zero to answer the first request, and the
 * number the hourly prod check and `make smoke` have always waited.
 */
const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;

/**
 * The largest bound a timer can hold, in milliseconds. A node timer keeps its
 * delay in a signed 32-bit field and fires at once for anything above this, so
 * a bound past it would abort the first request instead of waiting it out --
 * the opposite of what a run that raised the bound asked for.
 */
const MAX_REQUEST_TIMEOUT_MS = 2_147_483_647;

/**
 * Read how long one request may wait for its answer.
 *
 * A run leaves this unset and waits the default; a test of the tier sets it
 * low, so that a run which has to wait out the bound costs it a fraction of a
 * second rather than ten. The bound is an input for that reason: the tier's
 * behaviour is the same either way, and the value never reaches a real run.
 *
 * @param env - The environment to read; the process's own by default.
 * @returns The bound in milliseconds.
 * @throws SmokeTargetError - When the value is set to anything but a positive
 *   whole number of milliseconds that a timer can hold. A run that meant to
 *   lower the bound and mistyped it must not quietly wait the default instead,
 *   and one that raised it past what a timer holds must not be handed a bound
 *   that fires at once.
 */
export function readRequestTimeoutMs(
  env: Record<string, string | undefined> = process.env,
): number {
  const value = env.SMOKE_REQUEST_TIMEOUT_MS?.trim();
  if (!value) return DEFAULT_REQUEST_TIMEOUT_MS;

  if (!/^[1-9][0-9]*$/.test(value)) {
    throw new SmokeTargetError(
      `SMOKE_REQUEST_TIMEOUT_MS must be a positive whole number of milliseconds, not ${value}\n` +
        `  Leave it unset to wait the default of ${DEFAULT_REQUEST_TIMEOUT_MS / 1000}s.`,
    );
  }

  const timeoutMs = Number(value);
  // A whole number of digits is not yet a number a timer can hold: 25 digits
  // are a whole number and a 32-bit delay field still cannot take them.
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs > MAX_REQUEST_TIMEOUT_MS) {
    throw new SmokeTargetError(
      `SMOKE_REQUEST_TIMEOUT_MS must be at most ${MAX_REQUEST_TIMEOUT_MS} ms, not ${value}\n` +
        `  A longer bound is not one a timer holds, so it would end the first request at once.\n` +
        `  Leave it unset to wait the default of ${DEFAULT_REQUEST_TIMEOUT_MS / 1000}s.`,
    );
  }
  return timeoutMs;
}

/**
 * The reason a request that got no answer ends a run with: the bound it waited
 * out and how many attempts it made. The bound is named in seconds, as the log
 * has always named it, and is not rounded -- whoever reads a red run learns how
 * long it waited, so a bound below a second reads as a fraction of one.
 */
export function noAnswerReason(timeoutMs: number, attempts: number): string {
  return `no answer within ${timeoutMs / 1000}s, in ${attempts} attempt(s)`;
}

/** Asks one path of the service; null is a request that got no answer. */
export type Probe = (path: string) => Promise<Response | null>;

/** The verdict on a service's health signal, with the reason when it fails. */
export interface HealthVerdict {
  ok: boolean;
  reason: string;
}

/**
 * Whether the service says it is healthy. The container kind answers
 * /api/health, and that route is authoritative: anything but a 200 with a
 * healthy body fails, and /version.json is never consulted, because a
 * container serves both routes and a sick one must not pass on the second. The
 * static kind has no health route and serves /version.json, so there either
 * signal passes: the health route when it answers 200 healthy, else a 2xx
 * /version.json (a health route that answers 200 with another body still fails).
 */
export async function healthVerdict(
  probe: Probe,
  kind: SiteKind = "container",
): Promise<HealthVerdict> {
  const health = await probe("/api/health");
  if (health && health.status === 200) {
    let status: unknown;
    try {
      status = ((await health.json()) as { status?: unknown }).status;
    } catch {
      status = undefined;
    }
    return status === "healthy"
      ? { ok: true, reason: "" }
      : { ok: false, reason: "the health path did not report a healthy status" };
  }

  const answer = (r: Response | null) => (r ? String(r.status) : "no answer");
  if (kind === "container") {
    return {
      ok: false,
      reason: `the health path answered ${answer(health)}, not 200`,
    };
  }

  const version = await probe("/version.json");
  if (version && version.status >= 200 && version.status < 300) {
    return { ok: true, reason: "" };
  }
  return {
    ok: false,
    reason: `neither health signal answered: /api/health ${answer(health)}, /version.json ${answer(version)}`,
  };
}
