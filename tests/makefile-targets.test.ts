import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { readIntegrationTarget } from "@/lib/integration-target";
import { readSmokeTarget } from "@/lib/smoke-target";

/**
 * What the Makefile promises its callers. The staging workflow's integration
 * job runs `make integration` in a checkout it has installed nothing in, so
 * what that target expands to is the contract, and `make -n` reads it without
 * installing anything.
 */

/** The repository root, where the workflow's Makefile lives. */
const ROOT = fileURLToPath(new URL("..", import.meta.url));

/**
 * The variables the tiers read from the environment, which no test here takes
 * from outside: a run under test is handed its own, and the assertions below
 * about what an unnamed run gets do not depend on the developer's shell.
 */
const TIER_VARS = ["STAGING_URL", "EXPECT_SHA", "PROD_URL", "SITE_KIND"];

/** The deployment the integration plans below are made for. */
const TIER_URL = "https://x.example";

/** The service the smoke plans below are made for. */
const SMOKE_URL = "https://smoke.example";

/**
 * This process's environment, minus the tier's variables: a run under test
 * gets what it is handed, and not what the developer's shell happened to hold.
 */
function makeEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  for (const name of TIER_VARS) delete env[name];
  return env;
}

/** Run make, and give back its exit status with everything it printed. */
function make(
  args: string[],
  cwd: string = ROOT
): { status: number | null; output: string } {
  const result = spawnSync("make", args, { cwd, env: makeEnv(), encoding: "utf8" });
  if (result.error) throw result.error;
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

/**
 * The recipes `make -n` plans for a target, one entry per printed line and in
 * the order make would run them: the order is the part worth reading.
 */
function plan(target: string, ...assignments: string[]): string[] {
  const { status, output } = make(["-n", target, ...assignments]);
  expect(status).toBe(0);
  return output.split("\n").map((line) => line.trim());
}

/** The index of the first planned line the predicate accepts, or -1. */
function where(lines: string[], accepts: (line: string) => boolean): number {
  return lines.findIndex(accepts);
}

/** The tier's message for a run that names no deployment, read from the tier. */
function missingUrlMessage(): string {
  try {
    readIntegrationTarget({});
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("readIntegrationTarget accepted a run with no STAGING_URL");
}

/** The smoke tier's message for a run that names no service, read from it. */
function missingSmokeUrlMessage(): string {
  try {
    readSmokeTarget({});
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("readSmokeTarget accepted a run with no URL");
}

describe("the integration target", () => {
  it("names ci-install, so it installs for the checkout it is run in", () => {
    const makefile = readFileSync(join(ROOT, "Makefile"), "utf8");

    expect(makefile).toMatch(/^integration:[^\n]*\bci-install\b/m);
  });

  it("checks the URL, then installs, then runs the tests", () => {
    const lines = plan("integration", `STAGING_URL=${TIER_URL}`);
    const check = where(lines, (line) => line.startsWith("if [ -z"));
    const install = lines.indexOf("npm ci");
    const tests = where(lines, (line) => line.startsWith(`STAGING_URL="${TIER_URL}"`));

    // A mistyped command has to fail on the URL in a second, rather than after
    // npm ci; and the install has to come before the tests, because the
    // checkout the workflow runs this in has no node_modules at all.
    expect(check).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(-1);
    expect(tests).toBeGreaterThan(-1);
    expect(check).toBeLessThan(install);
    expect(install).toBeLessThan(tests);
  });

  it("hands the tests SITE_KIND, empty unless the run names one", () => {
    const named = plan("integration", `STAGING_URL=${TIER_URL}`, "SITE_KIND=static");
    const unnamed = plan("integration", `STAGING_URL=${TIER_URL}`);

    expect(named.join("\n")).toContain('SITE_KIND="static" npm run test:integration');
    expect(unnamed.join("\n")).toContain('SITE_KIND="" npm run test:integration');
  });

  it("fails with the tier's own message, and does not install first", () => {
    // In a directory holding the Makefile and nothing else, so that the check
    // answering is the target's own: were the install to run instead, it would
    // fail on the missing package.json, which is not what a red job's reader
    // needs to be told.
    const dir = mkdtempSync(join(tmpdir(), "makefile-targets-"));
    try {
      writeFileSync(join(dir, "Makefile"), readFileSync(join(ROOT, "Makefile")));

      const { status, output } = make(["integration"], dir);

      expect(status).not.toBe(0);
      expect(output).toContain(missingUrlMessage());
      expect(output).not.toContain("npm ci");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the smoke target", () => {
  it("names ci-install, so it installs for the checkout it is run in", () => {
    const makefile = readFileSync(join(ROOT, "Makefile"), "utf8");

    expect(makefile).toMatch(/^smoke:[^\n]*\bci-install\b/m);
  });

  it("checks the URL, then installs, then runs the tier against it", () => {
    const lines = plan("smoke", `PROD_URL=${SMOKE_URL}`);
    const check = where(lines, (line) => line.startsWith("if [ -z"));
    const install = lines.indexOf("npm ci");
    const tests = where(lines, (line) =>
      line.startsWith(`PROD_URL="${SMOKE_URL}"`)
    );

    // The same two promises the integration target keeps, for the same two
    // callers: a mistyped command has to fail on the URL in a second rather
    // than after npm ci, and the install has to come before the tier, because
    // the caller that arrives without node_modules is the one that runs this.
    expect(check).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(-1);
    expect(tests).toBeGreaterThan(-1);
    expect(check).toBeLessThan(install);
    expect(install).toBeLessThan(tests);
  });

  it("hands the tier PROD_URL, the name the smoke contract gives it", () => {
    // The URL arrives under the name the deploy system's smoke contract gives
    // it -- for the environment it points at, as STAGING_URL above does -- and
    // the hourly prod check runs `make smoke PROD_URL="$GT_PROD_URL"`. A
    // target that reads a bare URL is handed an empty one there and fails its
    // prod check every hour, which is what this holds: the name, end to end,
    // from the make variable to the run's environment.
    const lines = plan("smoke", `PROD_URL=${SMOKE_URL}`);

    expect(lines).toContain(`PROD_URL="${SMOKE_URL}" SITE_KIND="" npm run test:smoke`);
  });

  it("hands the tier SITE_KIND, empty unless the run names one", () => {
    const named = plan("smoke", `PROD_URL=${SMOKE_URL}`, "SITE_KIND=static");

    expect(named.join("\n")).toContain('SITE_KIND="static" npm run test:smoke');
  });

  it("runs the smoke tier, and not the integration one", () => {
    const lines = plan("smoke", `PROD_URL=${SMOKE_URL}`).join("\n");

    expect(lines).toContain("test:smoke");
    expect(lines).not.toContain("test:integration");
  });

  it("fails with the tier's own message, and does not install first", () => {
    // In a directory holding the Makefile and nothing else, as the same test
    // for the integration target does: the check that answers has to be the
    // target's own, rather than the install failing on the missing
    // package.json, which is not what a red run's reader needs to be told.
    const dir = mkdtempSync(join(tmpdir(), "makefile-targets-"));
    try {
      writeFileSync(join(dir, "Makefile"), readFileSync(join(ROOT, "Makefile")));

      const { status, output } = make(["smoke"], dir);

      expect(status).not.toBe(0);
      expect(output).toContain(missingSmokeUrlMessage());
      expect(output).not.toContain("npm ci");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a run handed the URL under any other name", () => {
    // The variable is named for the environment the URL points at, and that
    // name is what the hourly prod check hands it: a run that names the
    // service some other way is a run with nothing named, and it has to fail
    // saying which name to use rather than smoke nothing and pass.
    const { status, output } = make(["smoke", `URL=${SMOKE_URL}`]);

    expect(status).not.toBe(0);
    expect(output).toContain("PROD_URL is not set");
  });
});

describe("the integration-prod target", () => {
  it("names ci-install, so it installs for the checkout it is run in", () => {
    const makefile = readFileSync(join(ROOT, "Makefile"), "utf8");

    expect(makefile).toMatch(/^integration-prod:[^\n]*\bci-install\b/m);
  });

  it("checks the URL, then installs, then runs the integration tier", () => {
    const lines = plan("integration-prod", `PROD_URL=${TIER_URL}`);
    const check = where(lines, (line) => line.startsWith("if [ -z"));
    const install = lines.indexOf("npm ci");
    const tests = where(lines, (line) =>
      line.startsWith(`STAGING_URL="${TIER_URL}"`)
    );

    // The same two promises the integration and smoke targets keep, for the
    // same caller: a run that names no URL has to fail on it in a second
    // rather than after npm ci, and the install has to come before the tier
    // because the release workflow arrives without node_modules.
    expect(check).toBeGreaterThan(-1);
    expect(install).toBeGreaterThan(-1);
    expect(tests).toBeGreaterThan(-1);
    expect(check).toBeLessThan(install);
    expect(install).toBeLessThan(tests);
  });

  it("hands the tier PROD_URL as the deployment to test, and the rest through", () => {
    // The tier reads STAGING_URL, so the prod URL the release workflow names
    // has to reach it under that name; EXPECT_SHA and SITE_KIND are handed on
    // as the run set them, the latter for the static kind.
    const lines = plan(
      "integration-prod",
      `PROD_URL=${TIER_URL}`,
      "EXPECT_SHA=abc1234",
      "SITE_KIND=static"
    );

    expect(lines).toContain(
      `STAGING_URL="${TIER_URL}" EXPECT_SHA="abc1234" SITE_KIND="static" npm run test:integration`
    );
  });

  it("hands EXPECT_SHA and SITE_KIND through empty when the run names none", () => {
    const lines = plan("integration-prod", `PROD_URL=${TIER_URL}`);

    expect(lines).toContain(
      `STAGING_URL="${TIER_URL}" EXPECT_SHA="" SITE_KIND="" npm run test:integration`
    );
  });

  it("fails with a message naming PROD_URL, and does not install first", () => {
    // In a directory holding the Makefile and nothing else, as the same tests
    // for the other two tiers do: the check that answers has to be this
    // target's own, rather than the install failing on the missing
    // package.json, which is not what a red release job's reader needs.
    const dir = mkdtempSync(join(tmpdir(), "makefile-targets-"));
    try {
      writeFileSync(join(dir, "Makefile"), readFileSync(join(ROOT, "Makefile")));

      const { status, output } = make(["integration-prod"], dir);

      expect(status).not.toBe(0);
      expect(output).toContain("PROD_URL is not set");
      expect(output).not.toContain("npm ci");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses a run handed the URL under the tier's own name", () => {
    // The release workflow hands the URL as PROD_URL. A run that names only
    // STAGING_URL is a run with nothing named for this target, and it has to
    // fail saying which name to use rather than test nothing and pass.
    const { status, output } = make([
      "integration-prod",
      `STAGING_URL=${TIER_URL}`,
    ]);

    expect(status).not.toBe(0);
    expect(output).toContain("PROD_URL is not set");
  });
});

describe("the gate", () => {
  it("does not run the integration tier", () => {
    // The tier needs a deployment to point at and the gate runs with no
    // network, so the two must not meet.
    const lines = plan("gate");

    expect(lines.join("\n")).not.toContain("test:integration");
    expect(lines.join("\n")).not.toContain("integration-url-check");
  });

  it("does not run the smoke tier either", () => {
    // The same reason: a smoke run needs a service to point at, and the gate
    // has none.
    const lines = plan("gate").join("\n");

    expect(lines).not.toContain("test:smoke");
    expect(lines).not.toContain("smoke-url-check");
  });

  it("does not run the prod check", () => {
    // The same reason again: the prod check needs a release to test, and the
    // gate has no deployment to point at.
    const lines = plan("gate").join("\n");

    expect(lines).not.toContain("integration-prod");
  });
});

describe("the deploy-check target", () => {
  it("runs the deploy module's own two commands", () => {
    // The deploy program is a Go module of its own, and this target is the
    // command a bead gated on it is verified with: what it plans has to be
    // the module's own `go test` and `go vet`, in the module's own directory.
    const lines = plan("deploy-check");

    expect(lines).toContain("cd deploy && go test ./... && go vet ./...");
  });

  it("is not run by the gate", () => {
    // `make gate` is Node-only and has to keep working where no Go toolchain
    // is installed, so the module's checks stay out of it.
    const lines = plan("gate").join("\n");

    expect(lines).not.toContain("go test");
    expect(lines).not.toContain("go vet");
    expect(lines).not.toContain("deploy-check");
  });
});
