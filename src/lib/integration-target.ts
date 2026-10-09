/**
 * What the integration tier needs before it talks to a deployment: the URL to
 * call, and the commit it expects that deployment to be. A run supplies both
 * in its environment — the workflow that deploys staging then calls the tier
 * with the URL it deployed to and the commit it built — and they are read here
 * rather than in the test file so that `make gate` covers the reading.
 */

/** A deployment to test, as a run names it. */
export interface IntegrationTarget {
  /** The deployment's base URL, with no trailing slash. */
  baseUrl: string;
  /** The commit the deployment must report, or null when the run names none. */
  expectedSha: string | null;
}

/**
 * Raised when a run does not say where to point. That is not a failed check
 * but a run with nothing to check, and the message has to carry the whole fix:
 * whoever reads it is looking at a red CI job, not at this file.
 */
export class IntegrationTargetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IntegrationTargetError";
  }
}

/** Both ways of running the tier, as the messages offer them. */
const USAGE = [
  "  make integration STAGING_URL=https://... [EXPECT_SHA=<commit>]",
  "  STAGING_URL=https://... npm run test:integration",
].join("\n");

/**
 * Read the deployment to test from a run's environment.
 *
 * @param env - The environment to read; the process's own by default.
 * @returns The base URL without its trailing slash, and the commit the
 *   deployment must report when the run named one.
 * @throws IntegrationTargetError - When the run names no URL, or one that is
 *   not an http(s) URL. Either way there is nothing to test, and a green tick
 *   from a tier that tested nothing is worse than a red one.
 */
export function readIntegrationTarget(
  env: Record<string, string | undefined> = process.env,
): IntegrationTarget {
  const raw = env.STAGING_URL?.trim();
  if (!raw) {
    throw new IntegrationTargetError(
      "STAGING_URL is not set, so there is no deployment to test.\n" +
        "Set it to the URL the deploy just published, for example:\n" +
        `  ${USAGE}`,
    );
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new IntegrationTargetError(
      `STAGING_URL is not a URL: ${raw}\n  ${USAGE}`,
    );
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new IntegrationTargetError(
      `STAGING_URL must be http or https, not ${url.protocol} (${raw})\n` +
        `  ${USAGE}`,
    );
  }

  // A base URL ends where the checks hang their paths, so its trailing slash
  // comes off. It comes off the serialised URL rather than the path, because
  // there is no http URL with an empty path: WHATWG prints a bare host as
  // "host/", and that slash would double every path hung on it. A URL that
  // carries a query or fragment is left as it was given, since a slash at its
  // end would then be the query's rather than the path's.
  let baseUrl = url.href;
  if (!url.search && !url.hash) {
    baseUrl = baseUrl.replace(/\/+$/, "");
  }

  return {
    baseUrl,
    expectedSha: env.EXPECT_SHA?.trim() || null,
  };
}

/**
 * The URL of one path on a deployment, with exactly one slash between the base
 * URL and the path whichever of the two carries one already.
 */
export function targetUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** A commit id, as a git short sha or the full 40-character object name. */
const SHORTEST_COMMIT = 7;

/**
 * Whether a deployment's reported commit is the one a run expected.
 *
 * The build decides how much of the object name it bakes into GIT_SHA — the
 * version route accepts anything from 7 to 40 hex characters — while the run
 * supplies the commit it deployed. So the two are compared on the shorter of
 * them: a short sha that prefixes the expected commit is that commit, and any
 * other commit is not. Both sides are lowercased because hex case is not a
 * difference, and the floor of 7 characters keeps a stray fragment from
 * matching the front of a real commit.
 */
export function isSameCommit(reported: string, expected: string): boolean {
  const a = reported.trim().toLowerCase();
  const b = expected.trim().toLowerCase();
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  return shorter.length >= SHORTEST_COMMIT && longer.startsWith(shorter);
}
