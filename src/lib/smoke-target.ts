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
}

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
  return { baseUrl };
}

/** Asks one path of the service; null is a request that got no answer. */
export type Probe = (path: string) => Promise<Response | null>;

/** The verdict on a service's health signal, with the reason when it fails. */
export interface HealthVerdict {
  ok: boolean;
  reason: string;
}

/**
 * Whether the service says it is healthy. A container answers /api/health; a
 * static deployment has no such route and serves /version.json instead, so
 * either one answering 2xx passes. The health route is authoritative whenever
 * it answers 200: a body that is not healthy fails the check even if
 * /version.json answers, because a container serves both and a sick one must
 * not pass on the second. Only a health route that did not answer 200 hands
 * the decision to /version.json.
 */
export async function healthVerdict(probe: Probe): Promise<HealthVerdict> {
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

  const version = await probe("/version.json");
  if (version && version.status >= 200 && version.status < 300) {
    return { ok: true, reason: "" };
  }
  const answer = (r: Response | null) => (r ? String(r.status) : "no answer");
  return {
    ok: false,
    reason: `neither health signal answered: /api/health ${answer(health)}, /version.json ${answer(version)}`,
  };
}
