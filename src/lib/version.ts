/**
 * What the running deployment can say about itself: when it was built, when it
 * was deployed, and which revision is answering. Every field is null when the
 * app has no value for it, or when the value it has is not shaped like what it
 * claims to be — a version line reading "commit: garbage" is worse than one
 * that says nothing at all.
 */
export interface VersionInfo {
  /** When the image was built, baked in by next.config.ts at `next build`. */
  builtAt: string | null;
  /** When this revision went live, from the deploy's DEPLOYED_AT. */
  deployedAt: string | null;
  /** The commit the image was built from, from GIT_SHA. */
  commit: string | null;
  /** The revision serving the request, from Cloud Run's K_REVISION. */
  revision: string | null;
}

/** A commit id, as a git short sha or the full 40-character object name. */
const COMMIT_ID = /^[0-9a-fA-F]{7,40}$/;

/** A Cloud Run revision name, e.g. arkansas-beaver-committee-00007-abc. */
const REVISION_NAME = /^[a-z0-9-]{1,100}$/;

/**
 * A timestamp that parses, re-serialised as UTC ISO so what leaves here has one
 * shape; null for anything else, including a missing value.
 */
function parseTimestamp(value: string | undefined): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Read the four values a deployment can leave behind, one environment variable
 * each. These four are the whole of what this reads, so no other variable in
 * the environment can reach the output.
 *
 * @param env - The environment to read; the process's own by default. A server
 *   caller should pass the values it wants, each read as `process.env.NAME` at
 *   its own call site: that expression is what the build replaces with the
 *   constants it baked in, and a default read here finds only what the running
 *   process was started with.
 * @returns What was found, with a null for every value that was not
 */
export function readVersionInfo(
  env: Record<string, string | undefined> = process.env,
): VersionInfo {
  const sha = env.GIT_SHA;
  const revision = env.K_REVISION;
  return {
    builtAt: parseTimestamp(env.NEXT_PUBLIC_BUILD_TIME),
    deployedAt: parseTimestamp(env.DEPLOYED_AT),
    commit: sha && COMMIT_ID.test(sha) ? sha : null,
    revision: revision && REVISION_NAME.test(revision) ? revision : null,
  };
}
