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

/** How long a request may wait, and how far a failure's cause chain is followed. */
export const REQUEST_TIMEOUT_MS = 15_000;
const MAX_CAUSE_DEPTH = 5;

/** One error's code and message, then what caused it and what an AggregateError gathered. */
function describeError(error: unknown, depth: number): string {
  if (!(error instanceof Error)) return String(error);
  const raw = (error as { code?: unknown }).code;
  const code = typeof raw === "string" && raw !== "" ? raw : null;
  const label = code === null ? error.message : `${code}: ${error.message}`;
  const nested: string[] = [];
  if (error instanceof AggregateError) {
    for (const entry of error.errors) nested.push(describeError(entry, depth));
  }
  if (error.cause !== undefined && error.cause !== null && depth < MAX_CAUSE_DEPTH) {
    nested.push(describeError(error.cause, depth + 1));
  }
  if (nested.length === 0) return label;
  if (label === "") return nested.join("; ");
  return `${label} (caused by ${nested.join("; ")})`;
}

/** The line the integration tier throws for a failed request: the URL, how long it took, and the error with its cause chain. */
export function describeRequestFailure(url: string, elapsedMs: number, error: unknown): string {
  const outcome =
    error instanceof Error && error.name === "TimeoutError"
      ? `got no answer within ${REQUEST_TIMEOUT_MS / 1000} s`
      : `failed after ${elapsedMs} ms`;
  return `GET ${url} ${outcome}: ${describeError(error, 0)}`;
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

/** Fetches one path on the deployment; the tier's own request, or a fake. */
export type Getter = (path: string) => Promise<Response>;

/**
 * The public pages of the site, one path each. A static deployment serves them
 * as files, so every one is asked for; tests/pages.test.tsx holds the same
 * seven against the page functions.
 */
export const PUBLIC_PAGES = [
  "/",
  "/about",
  "/about-beavers",
  "/contact",
  "/donate",
  "/get-help",
  "/resources",
];

/**
 * What is wrong with the deployment's version report, as one line each; an
 * empty list is a deployment that reports the commit the run deployed. The
 * report is version.json at the site root, which a missing build answers with
 * a 404.
 */
export async function staticVersionProblems(
  get: Getter,
  expectedSha: string | null,
): Promise<string[]> {
  const path = "/version.json";
  const response = await get(path);
  if (response.status !== 200) {
    return [`GET ${path} answered ${response.status}, want 200`];
  }
  if (expectedSha === null) return [];

  let commit: unknown;
  try {
    commit = ((await response.json()) as { commit?: unknown }).commit;
  } catch {
    return [`${path} is not JSON`];
  }
  if (typeof commit !== "string") {
    return [`${path} carries no commit string`];
  }
  if (!isSameCommit(commit, expectedSha)) {
    return [
      `the deployment reports ${commit}, this run deployed ${expectedSha}`,
    ];
  }
  return [];
}

/**
 * Every public page that did not answer 2xx, named by its URL. The tier's
 * request is a plain fetch, whose redirect option defaults to "follow", so a
 * page that redirects is judged on the page it lands on; a 3xx reaches this
 * check only from a getter that does not follow redirects, and fails there.
 */
export async function staticPageProblems(
  baseUrl: string,
  get: Getter,
): Promise<string[]> {
  const problems: string[] = [];
  for (const path of PUBLIC_PAGES) {
    const response = await get(path);
    if (response.status < 200 || response.status >= 300) {
      problems.push(`GET ${targetUrl(baseUrl, path)} answered ${response.status}`);
    }
  }
  return problems;
}
