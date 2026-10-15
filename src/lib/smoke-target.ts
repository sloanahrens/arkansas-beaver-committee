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
